import {
  AccountingCategory,
  AccountingEntry,
  AccountingPeriodSummary,
  AccountingReconciliation,
  AccountingSettings,
  AccountingSupplier,
  CashflowMonthRow,
  CategoryBreakdownRow,
  FiscalPeriodRange,
  SupplierBreakdownRow,
} from '../types/accounting';
import { roundCurrency } from './billingMath';

/**
 * Calcule HT, Taxe et TTC à partir d'un montant HT et d'un taux libre configuré.
 */
export function computeEntryAmountsFromExclTax(
  amountExclTax: number,
  taxRatePct: number
): { amountExclTax: number; taxAmount: number; amountInclTax: number } {
  const cleanExcl = roundCurrency(Number(amountExclTax) || 0);
  const cleanRate = Math.max(0, Number(taxRatePct) || 0);
  const taxAmount = roundCurrency(cleanExcl * (cleanRate / 100));
  const amountInclTax = roundCurrency(cleanExcl + taxAmount);
  return {
    amountExclTax: cleanExcl,
    taxAmount,
    amountInclTax,
  };
}

/**
 * Calcule la ventilation HT / Taxe proportionnelle d'un paiement de facture.
 * Garantit amountExclTax + taxAmount === paymentAmount sans écart d'arrondi.
 */
export function computeProportionalPaymentBreakdown(params: {
  paymentAmountInclTax: number;
  invoiceSubtotalExclTax: number;
  invoiceTotalInclTax: number;
}): { amountExclTax: number; taxAmount: number; effectiveTaxRatePct: number } {
  const paymentIncl = roundCurrency(Math.max(0, Number(params.paymentAmountInclTax) || 0));
  const invTotal = roundCurrency(Math.max(0, Number(params.invoiceTotalInclTax) || 0));
  const invExcl = roundCurrency(Math.max(0, Number(params.invoiceSubtotalExclTax) || 0));

  if (paymentIncl === 0) {
    return { amountExclTax: 0, taxAmount: 0, effectiveTaxRatePct: 0 };
  }
  if (invTotal <= 0 || invExcl <= 0) {
    return { amountExclTax: paymentIncl, taxAmount: 0, effectiveTaxRatePct: 0 };
  }

  const ratio = paymentIncl / invTotal;
  const amountExclTax = roundCurrency(invExcl * ratio);
  const taxAmount = roundCurrency(paymentIncl - amountExclTax);
  const effectiveTaxRatePct =
    amountExclTax > 0 ? roundCurrency((taxAmount / amountExclTax) * 100) : 0;

  return { amountExclTax, taxAmount, effectiveTaxRatePct };
}

/**
 * Détermine les bornes de l'exercice comptable actif pour une date de référence,
 * selon les paramètres libres de l'organisation (aucun pays imposé).
 */
export function resolveFiscalYearRange(
  settings: AccountingSettings,
  referenceDateIso = new Date().toISOString().slice(0, 10)
): FiscalPeriodRange {
  const ref = new Date(`${referenceDateIso}T00:00:00Z`);
  const refYear = Number.isNaN(ref.getTime()) ? 2026 : ref.getUTCFullYear();
  const refMonth = Number.isNaN(ref.getTime()) ? 1 : ref.getUTCMonth() + 1;
  const refDay = Number.isNaN(ref.getTime()) ? 1 : ref.getUTCDate();

  const startMonth = Math.min(12, Math.max(1, Math.round(settings.fiscalYearStartMonth || 1)));
  const startDay = Math.min(28, Math.max(1, Math.round(settings.fiscalYearStartDay || 1)));

  let startYear = refYear;
  if (refMonth < startMonth || (refMonth === startMonth && refDay < startDay)) {
    startYear -= 1;
  }

  const startDateObj = new Date(Date.UTC(startYear, startMonth - 1, startDay));
  const endDateObj = new Date(Date.UTC(startYear + 1, startMonth - 1, startDay - 1));

  const startDate = startDateObj.toISOString().slice(0, 10);
  const endDate = endDateObj.toISOString().slice(0, 10);
  const endYear = endDateObj.getUTCFullYear();

  const label =
    startYear === endYear
      ? `Exercice ${startYear}`
      : `Exercice ${startYear}–${endYear}`;

  return { label, startDate, endDate };
}

function isInPeriod(entryDate: string, periodStart: string, periodEnd: string): boolean {
  if (periodStart && entryDate < periodStart) return false;
  if (periodEnd && entryDate > periodEnd) return false;
  return true;
}

/**
 * Calcule le résumé comptable (résultat, taxes, trésorerie et rapprochement) sur une période.
 * Les brouillons sont exclus des totaux officiels ; les écritures validées + inverses s'additionnent exactement.
 */
export function computeAccountingPeriodSummary(params: {
  entries: AccountingEntry[];
  reconciliations: AccountingReconciliation[];
  currencyCode: string;
  periodStart: string;
  periodEnd: string;
}): AccountingPeriodSummary {
  const { entries, reconciliations, currencyCode, periodStart, periodEnd } = params;
  const reconciledIds = new Set(reconciliations.map((r) => r.entryId));

  let validatedCount = 0;
  let draftCount = 0;
  let reversedCount = 0;

  let revenueExclTax = 0;
  let revenueTax = 0;
  let revenueInclTax = 0;
  let expenseExclTax = 0;
  let expenseTax = 0;
  let expenseInclTax = 0;

  let reconciledCount = 0;
  let unreconciledCount = 0;
  let reconciledNetInclTax = 0;
  let unreconciledNetInclTax = 0;

  for (const entry of entries) {
    if (!isInPeriod(entry.entryDate, periodStart, periodEnd)) continue;

    if (entry.status === 'Brouillon') {
      draftCount += 1;
      continue;
    }

    validatedCount += 1;
    if (entry.status === 'Annulée') {
      reversedCount += 1;
    }

    if (entry.entryType === 'Recette') {
      revenueExclTax = roundCurrency(revenueExclTax + entry.amountExclTax);
      revenueTax = roundCurrency(revenueTax + entry.taxAmount);
      revenueInclTax = roundCurrency(revenueInclTax + entry.amountInclTax);
    } else {
      expenseExclTax = roundCurrency(expenseExclTax + entry.amountExclTax);
      expenseTax = roundCurrency(expenseTax + entry.taxAmount);
      expenseInclTax = roundCurrency(expenseInclTax + entry.amountInclTax);
    }

    const signedCash =
      entry.entryType === 'Recette' ? entry.amountInclTax : -entry.amountInclTax;
    if (reconciledIds.has(entry.id)) {
      reconciledCount += 1;
      reconciledNetInclTax = roundCurrency(reconciledNetInclTax + signedCash);
    } else {
      unreconciledCount += 1;
      unreconciledNetInclTax = roundCurrency(unreconciledNetInclTax + signedCash);
    }
  }

  return {
    periodStart,
    periodEnd,
    currencyCode,
    validatedCount,
    draftCount,
    reversedCount,
    revenueExclTax,
    revenueTax,
    revenueInclTax,
    expenseExclTax,
    expenseTax,
    expenseInclTax,
    netResultExclTax: roundCurrency(revenueExclTax - expenseExclTax),
    netTaxBalance: roundCurrency(revenueTax - expenseTax),
    netCashflowInclTax: roundCurrency(revenueInclTax - expenseInclTax),
    reconciledCount,
    unreconciledCount,
    reconciledNetInclTax,
    unreconciledNetInclTax,
  };
}

/**
 * Calcule la trésorerie mensuelle (recettes TTC, dépenses TTC, flux net, solde cumulé).
 */
export function computeCashflowByMonth(params: {
  entries: AccountingEntry[];
  periodStart: string;
  periodEnd: string;
}): CashflowMonthRow[] {
  const monthMap = new Map<string, { rev: number; exp: number }>();

  for (const entry of params.entries) {
    if (entry.status === 'Brouillon') continue;
    if (!isInPeriod(entry.entryDate, params.periodStart, params.periodEnd)) continue;
    const monthKey = entry.entryDate.slice(0, 7);
    const current = monthMap.get(monthKey) ?? { rev: 0, exp: 0 };
    if (entry.entryType === 'Recette') {
      current.rev = roundCurrency(current.rev + entry.amountInclTax);
    } else {
      current.exp = roundCurrency(current.exp + entry.amountInclTax);
    }
    monthMap.set(monthKey, current);
  }

  const sortedKeys = Array.from(monthMap.keys()).sort((a, b) => a.localeCompare(b));
  let cumulative = 0;

  return sortedKeys.map((monthKey) => {
    const bucket = monthMap.get(monthKey)!;
    const netFlow = roundCurrency(bucket.rev - bucket.exp);
    cumulative = roundCurrency(cumulative + netFlow);
    const [y, m] = monthKey.split('-');
    return {
      monthKey,
      monthLabel: `${m}/${y}`,
      revenueInclTax: bucket.rev,
      expenseInclTax: bucket.exp,
      netFlowInclTax: netFlow,
      cumulativeBalanceInclTax: cumulative,
    };
  });
}

/**
 * Répartition des dépenses (ou recettes) par catégorie configurable.
 */
export function computeCategoryBreakdown(params: {
  entries: AccountingEntry[];
  categories: AccountingCategory[];
  kind: 'Dépense' | 'Recette';
  periodStart: string;
  periodEnd: string;
}): CategoryBreakdownRow[] {
  const catMap = new Map(params.categories.map((c) => [c.id, c]));
  const totals = new Map<string, { count: number; excl: number; tax: number; incl: number }>();

  for (const entry of params.entries) {
    if (entry.status === 'Brouillon' || entry.entryType !== params.kind) continue;
    if (!isInPeriod(entry.entryDate, params.periodStart, params.periodEnd)) continue;

    const current = totals.get(entry.categoryId) ?? { count: 0, excl: 0, tax: 0, incl: 0 };
    totals.set(entry.categoryId, {
      count: current.count + 1,
      excl: roundCurrency(current.excl + entry.amountExclTax),
      tax: roundCurrency(current.tax + entry.taxAmount),
      incl: roundCurrency(current.incl + entry.amountInclTax),
    });
  }

  const grandTotalIncl = roundCurrency(
    Array.from(totals.values()).reduce((sum, item) => sum + item.incl, 0)
  );

  return Array.from(totals.entries())
    .map(([categoryId, agg]) => {
      const cat = catMap.get(categoryId);
      const sharePct =
        grandTotalIncl > 0 ? roundCurrency((agg.incl / grandTotalIncl) * 100) : 0;
      return {
        categoryId,
        code: cat?.code ?? 'N/A',
        name: cat?.name ?? 'Catégorie supprimée',
        entryCount: agg.count,
        totalExclTax: agg.excl,
        totalTax: agg.tax,
        totalInclTax: agg.incl,
        sharePct,
      };
    })
    .filter((row) => row.totalInclTax !== 0 || row.entryCount > 0)
    .sort((a, b) => b.totalInclTax - a.totalInclTax);
}

/**
 * Répartition des dépenses par fournisseur (reliés au CRM).
 */
export function computeSupplierBreakdown(params: {
  entries: AccountingEntry[];
  suppliers: AccountingSupplier[];
  periodStart: string;
  periodEnd: string;
}): SupplierBreakdownRow[] {
  const supMap = new Map(params.suppliers.map((s) => [s.id, s]));
  const aggMap = new Map<string, { count: number; excl: number; incl: number }>();

  for (const entry of params.entries) {
    if (entry.status === 'Brouillon' || entry.entryType !== 'Dépense') continue;
    if (!isInPeriod(entry.entryDate, params.periodStart, params.periodEnd)) continue;
    const key = entry.supplierId || '__none__';
    const cur = aggMap.get(key) ?? { count: 0, excl: 0, incl: 0 };
    aggMap.set(key, {
      count: cur.count + 1,
      excl: roundCurrency(cur.excl + entry.amountExclTax),
      incl: roundCurrency(cur.incl + entry.amountInclTax),
    });
  }

  return Array.from(aggMap.entries())
    .map(([supplierId, agg]) => {
      const sup = supplierId === '__none__' ? null : supMap.get(supplierId);
      return {
        supplierId,
        name: sup ? sup.name : 'Sans fournisseur associé',
        crmLinked: Boolean(sup?.crmCompanyId),
        entryCount: agg.count,
        totalExclTax: agg.excl,
        totalInclTax: agg.incl,
      };
    })
    .sort((a, b) => b.totalInclTax - a.totalInclTax);
}

/**
 * Échappement CSV sécurisé (protection contre l'injection de formules tableur).
 */
export function escapeCsvCell(raw: string | number | boolean | null | undefined): string {
  if (raw === null || raw === undefined) return '""';
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? `"${raw.toFixed(2)}"` : '""';
  }
  let text = String(raw);
  if (/^[=+\-@\t\r]/.test(text) && !/^-\d+(\.\d+)?$/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildAccountingEntriesCsv(params: {
  entries: AccountingEntry[];
  categories: AccountingCategory[];
  suppliers: AccountingSupplier[];
  reconciliations: AccountingReconciliation[];
}): string {
  const catMap = new Map(params.categories.map((c) => [c.id, c]));
  const supMap = new Map(params.suppliers.map((s) => [s.id, s]));
  const recMap = new Map(params.reconciliations.map((r) => [r.entryId, r]));

  const headers = [
    'Numéro',
    'Date',
    'Type',
    'Statut',
    'Catégorie',
    'Libellé',
    'Fournisseur',
    'Origine',
    'Mode de règlement',
    'Référence',
    'Devise',
    'Montant HT',
    'Taux taxe (%)',
    'Montant taxe',
    'Montant TTC',
    'Rapprochée',
    'Réf. relevé',
    'Écriture inverse de',
  ];

  const rows = params.entries.map((e) => {
    const cat = catMap.get(e.categoryId);
    const sup = e.supplierId ? supMap.get(e.supplierId) : undefined;
    const rec = recMap.get(e.id);
    return [
      escapeCsvCell(e.entryNumber),
      escapeCsvCell(e.entryDate),
      escapeCsvCell(e.entryType),
      escapeCsvCell(e.status),
      escapeCsvCell(cat ? `${cat.code} - ${cat.name}` : 'N/A'),
      escapeCsvCell(e.label),
      escapeCsvCell(sup?.name ?? ''),
      escapeCsvCell(e.sourceModule === 'billing' ? 'Ventes (auto)' : 'Saisie manuelle'),
      escapeCsvCell(e.paymentMethod),
      escapeCsvCell(e.reference),
      escapeCsvCell(e.currencyCode),
      escapeCsvCell(e.amountExclTax),
      escapeCsvCell(e.taxRatePct),
      escapeCsvCell(e.taxAmount),
      escapeCsvCell(e.amountInclTax),
      escapeCsvCell(rec ? 'Oui' : 'Non'),
      escapeCsvCell(rec?.statementReference ?? ''),
      escapeCsvCell(e.reversedEntryId ?? ''),
    ].join(';');
  });

  return `\uFEFF${[headers.map((h) => escapeCsvCell(h)).join(';'), ...rows].join('\n')}`;
}
