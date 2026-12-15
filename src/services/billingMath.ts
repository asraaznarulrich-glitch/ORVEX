import {
  BillingLineItem,
  BillingOverviewMetrics,
  CatalogItem,
  DocumentTotalsResult,
  Invoice,
  InvoiceFinancialSummary,
  InvoiceStatus,
  LineCalculationResult,
  ManualPayment,
  Quote,
  TaxBreakdownEntry,
} from '../types/billing';

/**
 * Arrondi comptable à 2 décimales pour éviter les dérives virgule flottante IEEE-754.
 */
export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Formate un montant dans la devise configurée de l'organisation.
 */
export function formatBillingMoney(amount: number, currencyCode: string): string {
  const safeCode = (currencyCode || 'EUR').trim().toUpperCase();
  try {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: safeCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(roundCurrency(amount));
  } catch {
    return `${roundCurrency(amount).toFixed(2)} ${safeCode}`;
  }
}

/**
 * Calcule les montants HT, remise, taxe et TTC d'une ligne de devis ou facture.
 */
export function computeLineTotals(line: BillingLineItem): LineCalculationResult {
  const qty = Math.max(0, Number(line.quantity) || 0);
  const unitPrice = Math.max(0, Number(line.unitPriceExclTax) || 0);
  const discountPct = Math.min(100, Math.max(0, Number(line.discountPct) || 0));
  const taxRatePct = Math.max(0, Number(line.taxRatePct) || 0);

  const grossExclTax = roundCurrency(qty * unitPrice);
  const discountAmount = roundCurrency(grossExclTax * (discountPct / 100));
  const subtotalExclTax = roundCurrency(grossExclTax - discountAmount);
  const taxAmount = roundCurrency(subtotalExclTax * (taxRatePct / 100));
  const totalInclTax = roundCurrency(subtotalExclTax + taxAmount);

  return {
    lineId: line.id,
    grossExclTax,
    discountAmount,
    subtotalExclTax,
    taxAmount,
    totalInclTax,
  };
}

/**
 * Calcule les totaux complets d'un document (HT, ventilation des taxes par taux, total taxe, TTC).
 */
export function computeDocumentTotals(lines: BillingLineItem[]): DocumentTotalsResult {
  const lineResults = lines.map(computeLineTotals);

  const subtotalExclTax = roundCurrency(
    lineResults.reduce((acc, item) => acc + item.subtotalExclTax, 0)
  );

  // Regroupement par taux de taxe configuré
  const rateMap = new Map<number, { baseExclTax: number; taxAmount: number }>();
  lines.forEach((line, index) => {
    const rate = Math.max(0, Number(line.taxRatePct) || 0);
    const calc = lineResults[index];
    const current = rateMap.get(rate) ?? { baseExclTax: 0, taxAmount: 0 };
    rateMap.set(rate, {
      baseExclTax: roundCurrency(current.baseExclTax + calc.subtotalExclTax),
      taxAmount: roundCurrency(current.taxAmount + calc.taxAmount),
    });
  });

  const taxBreakdown: TaxBreakdownEntry[] = Array.from(rateMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([ratePct, vals]) => ({
      ratePct,
      baseExclTax: vals.baseExclTax,
      taxAmount: vals.taxAmount,
    }));

  const totalTax = roundCurrency(
    lineResults.reduce((acc, item) => acc + item.taxAmount, 0)
  );
  const totalInclTax = roundCurrency(subtotalExclTax + totalTax);

  return {
    lineResults,
    subtotalExclTax,
    taxBreakdown,
    totalTax,
    totalInclTax,
  };
}

/**
 * Détermine le statut d'une facture à partir des paiements enregistrés et de la date d'échéance.
 */
export function resolveInvoiceStatus(params: {
  storedStatus: InvoiceStatus;
  totalInclTax: number;
  amountPaid: number;
  dueDate: string;
  referenceDateIso?: string;
}): InvoiceStatus {
  const {
    storedStatus,
    totalInclTax,
    amountPaid,
    dueDate,
    referenceDateIso = new Date().toISOString().slice(0, 10),
  } = params;

  const paid = roundCurrency(Math.max(0, amountPaid));
  const total = roundCurrency(Math.max(0, totalInclTax));

  if (total > 0 && paid >= total) {
    return 'Payée';
  }
  if (total === 0 && storedStatus === 'Payée') {
    return 'Payée';
  }
  if (paid > 0 && paid < total) {
    return 'Partiellement payée';
  }
  if (storedStatus === 'Brouillon') {
    return 'Brouillon';
  }
  if (storedStatus === 'En retard' || (dueDate && dueDate < referenceDateIso)) {
    return 'En retard';
  }
  return 'Envoyée';
}

/**
 * Calcule le résumé financier complet d'une facture (totaux, encaissé, solde restant dû, statut).
 */
export function computeInvoiceFinancialSummary(
  invoice: Invoice,
  payments: ManualPayment[],
  referenceDateIso?: string
): InvoiceFinancialSummary {
  const totals = computeDocumentTotals(invoice.lines);
  const invoicePayments = payments.filter(
    (p) => p.organizationId === invoice.organizationId && p.invoiceId === invoice.id
  );
  const amountPaid = roundCurrency(
    invoicePayments.reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0)
  );
  const balanceDue = roundCurrency(Math.max(0, totals.totalInclTax - amountPaid));
  const effectiveStatus = resolveInvoiceStatus({
    storedStatus: invoice.status,
    totalInclTax: totals.totalInclTax,
    amountPaid,
    dueDate: invoice.dueDate,
    referenceDateIso,
  });

  return {
    totals,
    amountPaid,
    balanceDue,
    effectiveStatus,
  };
}

/**
 * Calcule les indicateurs consolidés du module Ventes & Facturation pour une organisation.
 */
export function computeBillingOverviewMetrics(params: {
  currencyCode: string;
  catalog: CatalogItem[];
  quotes: Quote[];
  invoices: Invoice[];
  payments: ManualPayment[];
  referenceDateIso?: string;
}): BillingOverviewMetrics {
  const { currencyCode, catalog, quotes, invoices, payments, referenceDateIso } = params;

  const activeCatalogCount = catalog.filter((c) => c.isActive).length;
  const openQuotesTotalInclTax = roundCurrency(
    quotes
      .filter((q) => q.status === 'Brouillon' || q.status === 'Envoyé' || q.status === 'Accepté')
      .reduce((sum, q) => sum + computeDocumentTotals(q.lines).totalInclTax, 0)
  );
  const acceptedQuotesCount = quotes.filter((q) => q.status === 'Accepté').length;

  let totalInvoicedInclTax = 0;
  let totalPaid = 0;
  let totalOutstanding = 0;
  let overdueCount = 0;
  let overdueAmount = 0;

  for (const inv of invoices) {
    const summary = computeInvoiceFinancialSummary(inv, payments, referenceDateIso);
    if (summary.effectiveStatus !== 'Brouillon') {
      totalInvoicedInclTax = roundCurrency(
        totalInvoicedInclTax + summary.totals.totalInclTax
      );
      totalPaid = roundCurrency(totalPaid + summary.amountPaid);
      totalOutstanding = roundCurrency(totalOutstanding + summary.balanceDue);
    }
    if (summary.effectiveStatus === 'En retard') {
      overdueCount += 1;
      overdueAmount = roundCurrency(overdueAmount + summary.balanceDue);
    }
  }

  return {
    currencyCode,
    activeCatalogCount,
    quotesCount: quotes.length,
    openQuotesTotalInclTax,
    acceptedQuotesCount,
    invoicesCount: invoices.length,
    totalInvoicedInclTax,
    totalPaid,
    totalOutstanding,
    overdueCount,
    overdueAmount,
  };
}
