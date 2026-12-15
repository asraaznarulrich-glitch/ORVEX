import {
  computeBillingOverviewMetrics,
  computeDocumentTotals,
  computeInvoiceFinancialSummary,
  computeLineTotals,
  resolveInvoiceStatus,
  roundCurrency,
} from '../src/services/billingMath.ts';
import { billingRepository } from '../src/services/billingRepository.ts';
import type { BillingLineItem } from '../src/types/billing.ts';

interface BillingTestResult {
  category: string;
  name: string;
  passed: boolean;
  detail: string;
}

const results: BillingTestResult[] = [];

function record(category: string, name: string, passed: boolean, detail: string) {
  results.push({ category, name, passed, detail });
}

async function runBillingTests() {
  const parisOrg = 'org_orvex_paris';
  const nordOrg = 'org_atelier_nord';

  // =========================================================================
  // 1. CALCULS DE LIGNES, REMISES, MULTI-TAUX DE TAXES ET ARRONDIS
  // =========================================================================
  const discountedLine: BillingLineItem = {
    id: 'test_l1',
    description: 'Audit automatisation (10 jours, remise 5%, taxe 20%)',
    quantity: 10,
    unitPriceExclTax: 1450,
    discountPct: 5,
    taxRatePct: 20,
  };
  const l1 = computeLineTotals(discountedLine);
  record(
    'Calculs lignes & remises',
    '1.1 Ligne avec remise 5% et taxe 20%',
    l1.grossExclTax === 14500 &&
      l1.discountAmount === 725 &&
      l1.subtotalExclTax === 13775 &&
      l1.taxAmount === 2755 &&
      l1.totalInclTax === 16530,
    `Brut=${l1.grossExclTax}, Remise=${l1.discountAmount}, HT=${l1.subtotalExclTax}, Taxe=${l1.taxAmount}, TTC=${l1.totalInclTax}`
  );

  // Arrondi comptable IEEE-754 sur décimales
  const decimalLine: BillingLineItem = {
    id: 'test_l2',
    description: 'Prestation fractionnée 3 × 33.33, remise 12.5%, taxe 7.7%',
    quantity: 3,
    unitPriceExclTax: 33.33,
    discountPct: 12.5,
    taxRatePct: 7.7,
  };
  // 3 * 33.33 = 99.99; remise 12.5% = 12.49875 -> 12.50; HT = 87.49; taxe 7.7% = 6.73673 -> 6.74; TTC = 94.23
  const l2 = computeLineTotals(decimalLine);
  record(
    'Calculs lignes & remises',
    '1.2 Arrondi comptable à 2 décimales (IEEE-754)',
    l2.grossExclTax === 99.99 &&
      l2.discountAmount === 12.5 &&
      l2.subtotalExclTax === 87.49 &&
      l2.taxAmount === 6.74 &&
      l2.totalInclTax === 94.23,
    `Brut=${l2.grossExclTax}, Remise=${l2.discountAmount}, HT=${l2.subtotalExclTax}, Taxe=${l2.taxAmount}, TTC=${l2.totalInclTax}`
  );

  // Multi-taux de taxes sur un même document (10% + 20%)
  const multiRateTotals = computeDocumentTotals([
    {
      id: 'mr_1',
      description: 'Installation domotique (10%)',
      quantity: 1,
      unitPriceExclTax: 4800,
      discountPct: 0,
      taxRatePct: 10,
    },
    {
      id: 'mr_2',
      description: 'Passerelle centrale (20%)',
      quantity: 1,
      unitPriceExclTax: 890,
      discountPct: 0,
      taxRatePct: 20,
    },
  ]);
  const rate10 = multiRateTotals.taxBreakdown.find((b) => b.ratePct === 10);
  const rate20 = multiRateTotals.taxBreakdown.find((b) => b.ratePct === 20);
  record(
    'Ventilation multi-taxes',
    '1.3 Agrégation HT, ventilation par taux (10% et 20%) et TTC',
    multiRateTotals.subtotalExclTax === 5690 &&
      rate10?.baseExclTax === 4800 &&
      rate10?.taxAmount === 480 &&
      rate20?.baseExclTax === 890 &&
      rate20?.taxAmount === 178 &&
      multiRateTotals.totalTax === 658 &&
      multiRateTotals.totalInclTax === 6348,
    `HT=${multiRateTotals.subtotalExclTax}, Taxe10%=${rate10?.taxAmount}, Taxe20%=${rate20?.taxAmount}, TotalTaxe=${multiRateTotals.totalTax}, TTC=${multiRateTotals.totalInclTax}`
  );

  // =========================================================================
  // 2. DEVISE & TAUX DE TAXE CONFIGURABLES PAR ORGANISATION (AUCUN TAUX IMPOSÉ)
  // =========================================================================
  const originalNordSettings = await billingRepository.getBillingSettings(nordOrg);
  const customNordSettings = await billingRepository.updateBillingSettings(nordOrg, {
    ...originalNordSettings,
    currencyCode: 'CAD',
    taxLabel: 'TPS/TVQ',
    defaultTaxRatePct: 0,
  });
  const zeroTaxQuote = await billingRepository.createQuoteFromOpportunity({
    organizationId: nordOrg,
    opportunityId: 'opp_7',
  });
  const zeroTaxTotals = computeDocumentTotals(zeroTaxQuote.lines);
  record(
    'Devise & taxes configurables',
    '2.1 Paramétrage libre par organisation (CAD, TPS/TVQ, 0% sans taux imposé)',
    customNordSettings.currencyCode === 'CAD' &&
      zeroTaxQuote.currencyCode === 'CAD' &&
      zeroTaxQuote.taxLabel === 'TPS/TVQ' &&
      zeroTaxTotals.totalTax === 0 &&
      zeroTaxTotals.totalInclTax === zeroTaxTotals.subtotalExclTax,
    `Devise=${zeroTaxQuote.currencyCode}, Label=${zeroTaxQuote.taxLabel}, HT=${zeroTaxTotals.subtotalExclTax}, Taxe=${zeroTaxTotals.totalTax}, TTC=${zeroTaxTotals.totalInclTax}`
  );
  // Restauration paramètres initiaux Atelier Nord
  await billingRepository.updateBillingSettings(nordOrg, originalNordSettings);

  // =========================================================================
  // 3. RÉUTILISATION DES CLIENTS CRM (B2B / B2C) & OPPORTUNITÉ -> DEVIS
  // =========================================================================
  try {
    await billingRepository.createQuote({
      organizationId: parisOrg,
      title: 'Test B2B contact non lié',
      segment: 'B2B',
      companyId: 'comp_helios_medtech',
      contactId: 'cont_chabert', // lié à Maison Berlioz, pas Hélios
      issueDate: '2026-12-14',
      validUntil: '2027-01-14',
      lines: [
        {
          description: 'Prestation test',
          quantity: 1,
          unitPriceExclTax: 1000,
          discountPct: 0,
          taxRatePct: 20,
        },
      ],
      notes: '',
    });
    record(
      'Règles CRM B2B / B2C',
      '3.1 Rejet devis B2B si le contact n’est pas associé à l’entreprise',
      false,
      'Aurait dû rejeter le contact non lié.'
    );
  } catch (err) {
    record(
      'Règles CRM B2B / B2C',
      '3.1 Rejet devis B2B si le contact n’est pas associé à l’entreprise',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  try {
    await billingRepository.createInvoice({
      organizationId: parisOrg,
      title: 'Test B2C avec entreprise',
      segment: 'B2C',
      individualId: 'ind_delacroix',
      companyId: 'comp_vercors',
      issueDate: '2026-12-14',
      dueDate: '2027-01-13',
      lines: [
        {
          description: 'Prestation test',
          quantity: 1,
          unitPriceExclTax: 500,
          discountPct: 0,
          taxRatePct: 10,
        },
      ],
      notes: '',
    });
    record(
      'Règles CRM B2B / B2C',
      '3.2 Rejet facture B2C avec entreprise B2B',
      false,
      'Aurait dû rejeter une facture B2C rattachée à une entreprise.'
    );
  } catch (err) {
    record(
      'Règles CRM B2B / B2C',
      '3.2 Rejet facture B2C avec entreprise B2B',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  // Devis créé depuis l'opportunité CRM B2B opp_2 (Hélios MedTech, 124 000 € HT)
  const quoteFromOpp = await billingRepository.createQuoteFromOpportunity({
    organizationId: parisOrg,
    opportunityId: 'opp_2',
    issueDate: '2026-12-14',
  });
  const quoteFromOppTotals = computeDocumentTotals(quoteFromOpp.lines);
  record(
    'Opportunité -> Devis -> Facture',
    '3.3 Création d’un devis depuis une opportunité CRM (opp_2 : 124 000 € HT)',
    quoteFromOpp.opportunityId === 'opp_2' &&
      quoteFromOpp.segment === 'B2B' &&
      quoteFromOpp.companyId === 'comp_helios_medtech' &&
      quoteFromOpp.status === 'Brouillon' &&
      quoteFromOppTotals.subtotalExclTax === 124000 &&
      quoteFromOppTotals.totalTax === 24800 &&
      quoteFromOppTotals.totalInclTax === 148800,
    `${quoteFromOpp.number} (${quoteFromOpp.status}) · HT=${quoteFromOppTotals.subtotalExclTax} · TVA20%=${quoteFromOppTotals.totalTax} · TTC=${quoteFromOppTotals.totalInclTax}`
  );

  // =========================================================================
  // 4. TRANSFORMATION DEVIS ACCEPTÉ -> FACTURE
  // =========================================================================
  try {
    await billingRepository.convertQuoteToInvoice({
      organizationId: parisOrg,
      quoteId: quoteFromOpp.id, // encore 'Brouillon'
    });
    record(
      'Opportunité -> Devis -> Facture',
      '4.1 Blocage conversion si devis non Accepté',
      false,
      'Un devis Brouillon ne devrait pas pouvoir être converti.'
    );
  } catch (err) {
    record(
      'Opportunité -> Devis -> Facture',
      '4.1 Blocage conversion si devis non Accepté',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  await billingRepository.updateQuoteStatus(parisOrg, quoteFromOpp.id, 'Accepté');
  const convertedInvoice = await billingRepository.convertQuoteToInvoice({
    organizationId: parisOrg,
    quoteId: quoteFromOpp.id,
    issueDate: '2026-12-14',
    dueDate: '2027-01-13',
  });
  const quotesAfterConvert = await billingRepository.listQuotes(parisOrg);
  const convertedQuote = quotesAfterConvert.find((q) => q.id === quoteFromOpp.id);
  const convertedInvTotals = computeDocumentTotals(convertedInvoice.lines);
  record(
    'Opportunité -> Devis -> Facture',
    '4.2 Transformation devis Accepté -> Facture (statut Converti + totaux identiques)',
    convertedQuote?.status === 'Converti' &&
      convertedQuote?.convertedInvoiceId === convertedInvoice.id &&
      convertedInvoice.sourceQuoteId === quoteFromOpp.id &&
      convertedInvTotals.totalInclTax === 148800,
    `Devis ${convertedQuote?.number} -> ${convertedQuote?.status} | Facture ${convertedInvoice.number} (${convertedInvoice.status}) TTC=${convertedInvTotals.totalInclTax}`
  );

  // =========================================================================
  // 5. PAIEMENTS MANUELS (PARTIEL / TOTAL), SOLDES & 5 STATUTS DE FACTURE
  // =========================================================================
  // Rejet paiement sur Brouillon
  try {
    await billingRepository.recordManualPayment({
      organizationId: parisOrg,
      invoiceId: convertedInvoice.id, // Brouillon
      amount: 10000,
      paidAt: '2026-12-14',
      method: 'Virement bancaire',
      reference: 'VIR-BROUILLON',
      note: '',
    });
    record(
      'Paiements & soldes',
      '5.1 Rejet paiement sur facture Brouillon',
      false,
      'Aurait dû refuser un paiement sur Brouillon.'
    );
  } catch (err) {
    record(
      'Paiements & soldes',
      '5.1 Rejet paiement sur facture Brouillon',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  // Passage à Envoyée puis paiement partiel (50 000 € sur 148 800 €)
  await billingRepository.updateInvoiceStatus(parisOrg, convertedInvoice.id, 'Envoyée');
  const partialRes = await billingRepository.recordManualPayment({
    organizationId: parisOrg,
    invoiceId: convertedInvoice.id,
    amount: 50000,
    paidAt: '2026-12-14',
    method: 'Virement bancaire',
    reference: 'VIR-ACOMPTE-1',
    note: 'Acompte phase 1',
  });
  const allPaymentsAfterPartial = await billingRepository.listPayments(parisOrg);
  const summaryAfterPartial = computeInvoiceFinancialSummary(
    partialRes.invoice,
    allPaymentsAfterPartial,
    '2026-12-14'
  );
  record(
    'Paiements & soldes',
    '5.2 Paiement partiel -> Partiellement payée et calcul du solde dû',
    partialRes.invoice.status === 'Partiellement payée' &&
      summaryAfterPartial.amountPaid === 50000 &&
      summaryAfterPartial.balanceDue === 98800,
    `Statut=${partialRes.invoice.status}, Payé=${summaryAfterPartial.amountPaid}, Solde=${summaryAfterPartial.balanceDue}`
  );

  // Rejet surpaiement (> solde dû 98 800 €)
  try {
    await billingRepository.recordManualPayment({
      organizationId: parisOrg,
      invoiceId: convertedInvoice.id,
      amount: 100000,
      paidAt: '2026-12-14',
      method: 'Virement bancaire',
      reference: 'VIR-TROP-PERCU',
      note: '',
    });
    record(
      'Paiements & soldes',
      '5.3 Rejet surpaiement supérieur au solde restant dû',
      false,
      'Aurait dû rejeter le surpaiement.'
    );
  } catch (err) {
    record(
      'Paiements & soldes',
      '5.3 Rejet surpaiement supérieur au solde restant dû',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  // Paiement du solde exact (98 800 €) -> Payée, solde = 0
  const finalRes = await billingRepository.recordManualPayment({
    organizationId: parisOrg,
    invoiceId: convertedInvoice.id,
    amount: 98800,
    paidAt: '2026-12-15',
    method: 'Virement bancaire',
    reference: 'VIR-SOLDE-2',
    note: 'Solde final',
  });
  const allPaymentsAfterFinal = await billingRepository.listPayments(parisOrg);
  const summaryAfterFinal = computeInvoiceFinancialSummary(
    finalRes.invoice,
    allPaymentsAfterFinal,
    '2026-12-15'
  );
  record(
    'Paiements & soldes',
    '5.4 Paiement total (cumul 50 000 + 98 800 = 148 800) -> Payée, solde 0',
    finalRes.invoice.status === 'Payée' &&
      summaryAfterFinal.amountPaid === 148800 &&
      summaryAfterFinal.balanceDue === 0,
    `Statut=${finalRes.invoice.status}, Payé=${summaryAfterFinal.amountPaid}, Solde=${summaryAfterFinal.balanceDue}`
  );

  // Vérification des 5 statuts de facture via resolveInvoiceStatus & données d'exemple
  const statusesChecked = {
    brouillon: resolveInvoiceStatus({
      storedStatus: 'Brouillon',
      totalInclTax: 1000,
      amountPaid: 0,
      dueDate: '2027-01-15',
      referenceDateIso: '2026-12-14',
    }),
    envoyee: resolveInvoiceStatus({
      storedStatus: 'Envoyée',
      totalInclTax: 1000,
      amountPaid: 0,
      dueDate: '2027-01-15',
      referenceDateIso: '2026-12-14',
    }),
    partiellementPayee: resolveInvoiceStatus({
      storedStatus: 'Envoyée',
      totalInclTax: 1000,
      amountPaid: 400,
      dueDate: '2027-01-15',
      referenceDateIso: '2026-12-14',
    }),
    payee: resolveInvoiceStatus({
      storedStatus: 'Envoyée',
      totalInclTax: 1000,
      amountPaid: 1000,
      dueDate: '2027-01-15',
      referenceDateIso: '2026-12-14',
    }),
    enRetard: resolveInvoiceStatus({
      storedStatus: 'Envoyée',
      totalInclTax: 1000,
      amountPaid: 0,
      dueDate: '2026-12-01',
      referenceDateIso: '2026-12-14',
    }),
  };
  record(
    'Statuts de facture',
    '5.5 Vérification des 5 statuts (Brouillon, Envoyée, Partiellement payée, Payée, En retard)',
    statusesChecked.brouillon === 'Brouillon' &&
      statusesChecked.envoyee === 'Envoyée' &&
      statusesChecked.partiellementPayee === 'Partiellement payée' &&
      statusesChecked.payee === 'Payée' &&
      statusesChecked.enRetard === 'En retard',
    JSON.stringify(statusesChecked)
  );

  // Vérification des indicateurs consolidés sur org_orvex_paris (données d'exemple initiales + facture créée)
  const parisSettings = await billingRepository.getBillingSettings(parisOrg);
  const parisCatalog = await billingRepository.listCatalogItems(parisOrg);
  const parisQuotes = await billingRepository.listQuotes(parisOrg);
  const parisInvoices = await billingRepository.listInvoices(parisOrg);
  const parisPayments = await billingRepository.listPayments(parisOrg);
  const overview = computeBillingOverviewMetrics({
    currencyCode: parisSettings.currencyCode,
    catalog: parisCatalog,
    quotes: parisQuotes,
    invoices: parisInvoices,
    payments: parisPayments,
    referenceDateIso: '2026-12-14',
  });
  // Factures non brouillon Paris :
  // inv_1: 18 120 TTC, payé 18 120, solde 0 (Payée)
  // inv_2: 6 348 TTC, payé 2 500, solde 3 848 (Partiellement payée)
  // inv_3: 5 220 TTC, payé 0, solde 5 220 (En retard)
  // inv_4: 1 266 TTC, payé 0, solde 1 266 (Envoyée)
  // inv_5: Brouillon (exclu des totaux facturés)
  // convertedInvoice: 148 800 TTC, payé 148 800, solde 0 (Payée)
  // Total facturé = 18120 + 6348 + 5220 + 1266 + 148800 = 179 754
  // Total encaissé = 18120 + 2500 + 148800 = 169 420
  // Solde restant dû = 3848 + 5220 + 1266 = 10 334
  const expectedTotalInvoiced = roundCurrency(18120 + 6348 + 5220 + 1266 + 148800);
  const expectedPaid = roundCurrency(18120 + 2500 + 148800);
  const expectedOutstanding = roundCurrency(3848 + 5220 + 1266);
  record(
    'Consolidation financière',
    '5.6 Totaux consolidés Paris (Brouillon exclu, encaissé et solde exacts)',
    overview.totalInvoicedInclTax === expectedTotalInvoiced &&
      overview.totalPaid === expectedPaid &&
      overview.totalOutstanding === expectedOutstanding &&
      overview.overdueCount === 1 &&
      overview.overdueAmount === 5220,
    `FacturéTTC=${overview.totalInvoicedInclTax} €, Encaissé=${overview.totalPaid} €, SoldeDû=${overview.totalOutstanding} €, EnRetard=${overview.overdueCount} (${overview.overdueAmount} €)`
  );

  // Affichage du rapport
  console.log('\n=== RÉSULTATS DES TESTS VENTES & FACTURATION ===\n');
  let failures = 0;
  for (const r of results) {
    const badge = r.passed ? '[OK]' : '[ÉCHEC]';
    if (!r.passed) failures += 1;
    console.log(`${badge} [${r.category}] ${r.name}\n     -> ${r.detail}`);
  }
  console.log(`\nBilan : ${results.length - failures}/${results.length} tests réussis.\n`);

  if (failures > 0) {
    process.exit(1);
  }
}

runBillingTests();
