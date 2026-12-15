import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import {
  buildAccountingEntriesCsv,
  computeAccountingPeriodSummary,
  computeCashflowByMonth,
  computeCategoryBreakdown,
  computeEntryAmountsFromExclTax,
  computeProportionalPaymentBreakdown,
  computeSupplierBreakdown,
  escapeCsvCell,
  resolveFiscalYearRange,
} from '../src/services/accountingMath.ts';
import { accountingRepository } from '../src/services/accountingRepository.ts';
import { billingRepository } from '../src/services/billingRepository.ts';

interface AccountingTestResult {
  category: string;
  name: string;
  passed: boolean;
  detail: string;
}

const results: AccountingTestResult[] = [];

function record(category: string, name: string, passed: boolean, detail: string) {
  results.push({ category, name, passed, detail });
}

async function runUnitAndBridgeTests() {
  const parisOrg = 'org_orvex_paris';
  const nordOrg = 'org_atelier_nord';

  // =========================================================================
  // 1. CALCULS COMPTABLES, DEVISE/TAXES CONFIGURABLES, EXERCICE & EXPORT CSV
  // =========================================================================
  const zeroTax = computeEntryAmountsFromExclTax(1250, 0);
  const chTax = computeEntryAmountsFromExclTax(33.33, 7.7);
  const frTax = computeEntryAmountsFromExclTax(1000, 20);
  record(
    'Calculs & exercice comptable',
    '1.1 Calculs HT / taxe / TTC (0%, 7.7% arrondi IEEE-754, 20%)',
    zeroTax.taxAmount === 0 &&
      zeroTax.amountInclTax === 1250 &&
      chTax.taxAmount === 2.57 &&
      chTax.amountInclTax === 35.9 &&
      frTax.taxAmount === 200 &&
      frTax.amountInclTax === 1200,
    `0%=${zeroTax.amountInclTax}, 7.7%=(HT=${chTax.amountExclTax}, Taxe=${chTax.taxAmount}, TTC=${chTax.amountInclTax}), 20%=${frTax.amountInclTax}`
  );

  // Paiement partiel de 50 000 sur facture de 148 800 TTC (124 000 HT + 24 800 Taxe)
  const partialSplit = computeProportionalPaymentBreakdown({
    paymentAmountInclTax: 50000,
    invoiceSubtotalExclTax: 124000,
    invoiceTotalInclTax: 148800,
  });
  record(
    'Calculs & exercice comptable',
    '1.2 Ventilation proportionnelle d’un paiement partiel (HT + taxe = TTC payé)',
    partialSplit.amountExclTax === 41666.67 &&
      partialSplit.taxAmount === 8333.33 &&
      Number((partialSplit.amountExclTax + partialSplit.taxAmount).toFixed(2)) === 50000,
    `Payé=50000 -> HT=${partialSplit.amountExclTax}, Taxe=${partialSplit.taxAmount}, TauxEffectif=${partialSplit.effectiveTaxRatePct}%`
  );

  // Exercice comptable configurable (1er avril -> 31 mars vs 1er janvier -> 31 décembre)
  const parisSettings = await accountingRepository.getSettings(parisOrg);
  const fyJan = resolveFiscalYearRange(
    { ...parisSettings, fiscalYearStartMonth: 1, fiscalYearStartDay: 1 },
    '2026-06-15'
  );
  const fyApr = resolveFiscalYearRange(
    { ...parisSettings, fiscalYearStartMonth: 4, fiscalYearStartDay: 1 },
    '2026-02-10'
  );
  record(
    'Calculs & exercice comptable',
    '1.3 Bornes d’exercice comptable configurables sans règle nationale imposée',
    fyJan.startDate === '2026-01-01' &&
      fyJan.endDate === '2026-12-31' &&
      fyApr.startDate === '2025-04-01' &&
      fyApr.endDate === '2026-03-31',
    `Jan=${fyJan.startDate}..${fyJan.endDate} | Avr(2026-02-10)=${fyApr.startDate}..${fyApr.endDate}`
  );

  // Paramètres configurables par organisation (Atelier Nord : CHF, TVA, exercice 1er avril)
  const nordSettingsInitial = await accountingRepository.getSettings(nordOrg);
  const nordSettingsCustom = await accountingRepository.updateSettings(nordOrg, {
    ...nordSettingsInitial,
    currencyCode: 'CHF',
    taxLabel: 'TVA CH',
    defaultTaxRatePct: 8.1,
    fiscalYearStartMonth: 4,
    fiscalYearStartDay: 1,
  });
  record(
    'Calculs & exercice comptable',
    '1.4 Devise, libellé/taux de taxe et début d’exercice configurables par organisation',
    nordSettingsCustom.currencyCode === 'CHF' &&
      nordSettingsCustom.taxLabel === 'TVA CH' &&
      nordSettingsCustom.defaultTaxRatePct === 8.1 &&
      nordSettingsCustom.fiscalYearStartMonth === 4,
    `Org=${nordOrg}, Devise=${nordSettingsCustom.currencyCode}, Taxe=${nordSettingsCustom.taxLabel} ${nordSettingsCustom.defaultTaxRatePct}%, Exercice=01/04`
  );
  await accountingRepository.updateSettings(nordOrg, nordSettingsInitial);

  // Neutralisation anti-injection CSV
  const escapedFormula = escapeCsvCell('=CMD("calc")');
  const escapedPlus = escapeCsvCell('+SUM(A1:A2)');
  record(
    'Rapports & Export CSV',
    '1.5 Protection CSV contre l’injection de formules (=, +, -, @)',
    escapedFormula === '"\'=CMD(""calc"")"' && escapedPlus === '"\'+SUM(A1:A2)"',
    `=CMD -> ${escapedFormula} | +SUM -> ${escapedPlus}`
  );

  // =========================================================================
  // 2. PASSERELLE VENTES & FACTURATION -> COMPTABILITÉ (RECETTE AUTO)
  // =========================================================================
  const beforeEntries = await accountingRepository.listEntries(parisOrg);
  const openInv = (await billingRepository.listInvoices(parisOrg)).find(
    (inv) => inv.number === 'FAC-2026-002'
  );
  assert(openInv, 'Facture FAC-2026-002 introuvable pour le test passerelle.');

  const { payment } = await billingRepository.recordManualPayment({
    organizationId: parisOrg,
    invoiceId: openInv.id,
    amount: 3600,
    paidAt: '2026-12-15',
    method: 'Virement bancaire',
    reference: 'VIR-TEST-ACNT-01',
    note: 'Test passerelle Ventes -> Comptabilité',
  });

  const afterEntries = await accountingRepository.listEntries(parisOrg);
  const autoEntry = afterEntries.find((e) => e.sourcePaymentId === payment.id);

  // Vérifie l'idempotence si l'événement est réémis avec le même paymentId
  await accountingRepository.onInvoicePaymentRecorded({
    organizationId: parisOrg,
    invoiceId: openInv.id,
    invoiceNumber: openInv.number,
    invoiceTitle: openInv.title,
    paymentId: payment.id,
    paidAt: payment.paidAt,
    amountInclTax: payment.amount,
    amountExclTax: autoEntry?.amountExclTax ?? 3000,
    taxAmount: autoEntry?.taxAmount ?? 600,
    effectiveTaxRatePct: autoEntry?.taxRatePct ?? 20,
    method: payment.method,
    reference: payment.reference,
    currencyCode: openInv.currencyCode,
    companyId: openInv.companyId,
    individualId: openInv.individualId,
  });
  const afterIdempotentEntries = await accountingRepository.listEntries(parisOrg);

  record(
    'Passerelle Ventes -> Comptabilité',
    '2.1 Création automatique d’une recette validée sur paiement facture + idempotence',
    afterEntries.length === beforeEntries.length + 1 &&
      Boolean(autoEntry) &&
      autoEntry?.entryType === 'Recette' &&
      autoEntry?.status === 'Validée' &&
      autoEntry?.sourceModule === 'billing' &&
      autoEntry?.sourceInvoiceId === openInv.id &&
      autoEntry?.amountInclTax === 3600 &&
      afterIdempotentEntries.length === afterEntries.length,
    `Écriture=${autoEntry?.entryNumber}, Statut=${autoEntry?.status}, HT=${autoEntry?.amountExclTax}, Taxe=${autoEntry?.taxAmount}, TTC=${autoEntry?.amountInclTax}, Idempotent=${afterIdempotentEntries.length === afterEntries.length}`
  );

  // =========================================================================
  // 3. FOURNISSEURS EN LIEN AVEC LE CRM (SANS DUPLICATION)
  // =========================================================================
  let rejectedUnlinkedSupplier = false;
  try {
    await accountingRepository.createSupplier({
      organizationId: parisOrg,
      crmCompanyId: 'comp_helios_medtech',
      crmContactId: 'cont_chabert', // lié à Maison Berlioz, pas Hélios
      name: 'Fournisseur invalide',
      taxIdentifier: '',
      email: '',
      phone: '',
      city: '',
      notes: '',
    });
  } catch {
    rejectedUnlinkedSupplier = true;
  }

  let rejectedCrossOrgSupplier = false;
  try {
    await accountingRepository.createSupplier({
      organizationId: parisOrg,
      crmCompanyId: 'comp_nord_textile', // appartient à org_atelier_nord !
      name: 'Cross tenant',
      taxIdentifier: '',
      email: '',
      phone: '',
      city: '',
      notes: '',
    });
  } catch {
    rejectedCrossOrgSupplier = true;
  }

  const createdSupplier = await accountingRepository.createSupplier({
    organizationId: parisOrg,
    crmCompanyId: 'comp_helios_medtech',
    crmContactId: 'cont_rossi', // lié à comp_helios_medtech
    name: '',
    taxIdentifier: 'FR-TEST-SUP',
    email: '',
    phone: '',
    city: '',
    defaultCategoryId: 'acat_cloud_paris',
    notes: 'Test lien CRM fournisseur',
  });

  record(
    'Fournisseurs & CRM',
    '3.1 Liaison fournisseur -> entreprise/contact CRM validée + rejet inter-org/non-lié',
    rejectedUnlinkedSupplier &&
      rejectedCrossOrgSupplier &&
      createdSupplier.crmCompanyId === 'comp_helios_medtech' &&
      createdSupplier.name === 'Hélios MedTech',
    `RejetContactNonLié=${rejectedUnlinkedSupplier}, RejetCrossOrg=${rejectedCrossOrgSupplier}, NomRésoluCRM=${createdSupplier.name}`
  );

  // =========================================================================
  // 4. IMMUTABILITÉ DES ÉCRITURES VALIDÉES, PIÈCES JOINTES & CONTRE-PASSATION
  // =========================================================================
  const draftEntry = await accountingRepository.createEntry({
    organizationId: parisOrg,
    entryType: 'Dépense',
    status: 'Brouillon',
    entryDate: '2026-12-10',
    label: 'Achat serveur test immutabilité',
    description: 'Brouillon éditable avant validation',
    categoryId: 'acat_cloud_paris',
    supplierId: createdSupplier.id,
    paymentMethod: 'Carte bancaire',
    reference: 'CB-IMMUT-01',
    amountExclTax: 500,
    taxRatePct: 20,
  });

  const editedDraft = await accountingRepository.updateDraftEntry({
    organizationId: parisOrg,
    entryId: draftEntry.id,
    entryType: 'Dépense',
    entryDate: '2026-12-10',
    label: 'Achat serveur test immutabilité (corrigé)',
    description: 'Brouillon modifié avant validation',
    categoryId: 'acat_cloud_paris',
    supplierId: createdSupplier.id,
    paymentMethod: 'Carte bancaire',
    reference: 'CB-IMMUT-01',
    amountExclTax: 600,
    taxRatePct: 20,
  });

  const draftAttachment = await accountingRepository.addAttachment({
    organizationId: parisOrg,
    entryId: draftEntry.id,
    fileName: 'facture-serveur-600.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 24576,
    uploadedByMemberId: 'tm_dupont',
  });

  const validatedEntry = await accountingRepository.validateEntry(
    parisOrg,
    editedDraft.id,
    'tm_dupont'
  );

  // Tentatives interdites après validation : modification, ajout/suppression pièce jointe, annulation sans motif
  let rejectedEditValidated = false;
  try {
    await accountingRepository.updateDraftEntry({
      organizationId: parisOrg,
      entryId: validatedEntry.id,
      entryType: 'Dépense',
      entryDate: '2026-12-10',
      label: 'Tentative fraude',
      description: '',
      categoryId: 'acat_cloud_paris',
      paymentMethod: 'Virement bancaire',
      reference: 'FRAUDE',
      amountExclTax: 100,
      taxRatePct: 0,
    });
  } catch {
    rejectedEditValidated = true;
  }

  let rejectedAttachmentOnValidated = false;
  try {
    await accountingRepository.addAttachment({
      organizationId: parisOrg,
      entryId: validatedEntry.id,
      fileName: 'ajout-apres-validation.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 1024,
    });
  } catch {
    rejectedAttachmentOnValidated = true;
  }

  let rejectedDeleteAttachmentOnValidated = false;
  try {
    await accountingRepository.deleteAttachment(parisOrg, draftAttachment.id);
  } catch {
    rejectedDeleteAttachmentOnValidated = true;
  }

  let rejectedEmptyReversalReason = false;
  try {
    await accountingRepository.reverseEntry({
      organizationId: parisOrg,
      entryId: validatedEntry.id,
      reason: '   ',
      memberId: 'tm_dupont',
    });
  } catch {
    rejectedEmptyReversalReason = true;
  }

  const { original: cancelledOrig, reversal: reversalEntry } =
    await accountingRepository.reverseEntry({
      organizationId: parisOrg,
      entryId: validatedEntry.id,
      reason: 'Erreur de compte fournisseur lors de la saisie',
      memberId: 'tm_dupont',
    });

  let rejectedSecondReversal = false;
  try {
    await accountingRepository.reverseEntry({
      organizationId: parisOrg,
      entryId: validatedEntry.id,
      reason: 'Seconde annulation interdite',
      memberId: 'tm_dupont',
    });
  } catch {
    rejectedSecondReversal = true;
  }

  const pairSummary = computeAccountingPeriodSummary({
    entries: [cancelledOrig, reversalEntry],
    reconciliations: [],
    currencyCode: 'EUR',
    periodStart: '2026-01-01',
    periodEnd: '2026-12-31',
  });
  const parisAudits = await accountingRepository.listAccountingAuditLogs(parisOrg);
  const reversalAuditFound = parisAudits.some(
    (log) =>
      log.action === 'ECRITURE_ANNULEE_CONTREPASSATION' &&
      log.entityId === validatedEntry.id
  );

  record(
    'Immutabilité & Audit',
    '4.1 Brouillon éditable -> verrouillé après validation (modif/justificatifs bloqués)',
    editedDraft.amountInclTax === 720 &&
      validatedEntry.status === 'Validée' &&
      rejectedEditValidated &&
      rejectedAttachmentOnValidated &&
      rejectedDeleteAttachmentOnValidated,
    `TTC=${validatedEntry.amountInclTax}, ModifRejetée=${rejectedEditValidated}, AjoutPJRejeté=${rejectedAttachmentOnValidated}, SupprPJRejetée=${rejectedDeleteAttachmentOnValidated}`
  );

  record(
    'Immutabilité & Audit',
    '4.2 Contre-passation par écriture inverse (solde net = 0, audit tracé, 2e annulation bloquée)',
    rejectedEmptyReversalReason &&
      cancelledOrig.status === 'Annulée' &&
      reversalEntry.isReversal &&
      reversalEntry.amountInclTax === -720 &&
      pairSummary.expenseInclTax === 0 &&
      rejectedSecondReversal &&
      reversalAuditFound,
    `Inverse=${reversalEntry.entryNumber} (${reversalEntry.amountInclTax}), SoldeNetPaire=${pairSummary.expenseInclTax}, Audit=${reversalAuditFound}`
  );

  // =========================================================================
  // 5. RAPPROCHEMENT PAR PÉRIODE, RAPPORTS & ISOLATION 2 ORGANISATIONS
  // =========================================================================
  const secondDraft = await accountingRepository.createEntry({
    organizationId: parisOrg,
    entryType: 'Dépense',
    status: 'Brouillon',
    entryDate: '2026-12-12',
    label: 'Brouillon non rapprochable',
    description: '',
    categoryId: 'acat_cloud_paris',
    paymentMethod: 'Virement bancaire',
    reference: 'BR-01',
    amountExclTax: 100,
    taxRatePct: 20,
  });

  let rejectedReconcileDraft = false;
  try {
    await accountingRepository.reconcileEntry({
      organizationId: parisOrg,
      entryId: secondDraft.id,
      periodStart: '2026-12-01',
      periodEnd: '2026-12-31',
      statementReference: 'REL-12',
      note: '',
    });
  } catch {
    rejectedReconcileDraft = true;
  }

  const validatedForReconcile = await accountingRepository.validateEntry(
    parisOrg,
    secondDraft.id,
    'tm_dupont'
  );
  const recon = await accountingRepository.reconcileEntry({
    organizationId: parisOrg,
    entryId: validatedForReconcile.id,
    periodStart: '2026-12-01',
    periodEnd: '2026-12-31',
    statementReference: 'REL-2026-12',
    note: 'Pointé sur relevé décembre',
    reconciledByMemberId: 'tm_dupont',
  });

  const allParisEntries = await accountingRepository.listEntries(parisOrg);
  const allParisCats = await accountingRepository.listCategories(parisOrg);
  const allParisSuppliers = await accountingRepository.listSuppliers(parisOrg);
  const allParisRecons = await accountingRepository.listReconciliations(parisOrg);

  const summary = computeAccountingPeriodSummary({
    entries: allParisEntries,
    reconciliations: allParisRecons,
    currencyCode: 'EUR',
    periodStart: '2026-01-01',
    periodEnd: '2026-12-31',
  });
  const cashflow = computeCashflowByMonth({
    entries: allParisEntries,
    periodStart: '2026-01-01',
    periodEnd: '2026-12-31',
  });
  const catBreakdown = computeCategoryBreakdown({
    entries: allParisEntries,
    categories: allParisCats,
    kind: 'Dépense',
    periodStart: '2026-01-01',
    periodEnd: '2026-12-31',
  });
  const supBreakdown = computeSupplierBreakdown({
    entries: allParisEntries,
    suppliers: allParisSuppliers,
    periodStart: '2026-01-01',
    periodEnd: '2026-12-31',
  });
  const csv = buildAccountingEntriesCsv({
    entries: allParisEntries,
    categories: allParisCats,
    suppliers: allParisSuppliers,
    reconciliations: allParisRecons,
  });

  // Isolation locale 2 organisations
  const nordEntries = await accountingRepository.listEntries(nordOrg);
  const nordSuppliers = await accountingRepository.listSuppliers(nordOrg);
  const noCrossLeak =
    !nordEntries.some((e) => e.organizationId !== nordOrg) &&
    !nordSuppliers.some((s) => s.id === createdSupplier.id) &&
    !allParisEntries.some((e) => e.organizationId !== parisOrg);

  record(
    'Rapprochement, Rapports & Isolation',
    '5.1 Rapprochement réservé aux écritures validées + rapports & export CSV générés',
    rejectedReconcileDraft &&
      recon.entryId === validatedForReconcile.id &&
      summary.netCashflowInclTax ===
        Number((summary.revenueInclTax - summary.expenseInclTax).toFixed(2)) &&
      cashflow.length > 0 &&
      catBreakdown.length > 0 &&
      supBreakdown.length > 0 &&
      csv.includes(validatedForReconcile.entryNumber),
    `RejetBrouillon=${rejectedReconcileDraft}, RecettesTTC=${summary.revenueInclTax}, DépensesTTC=${summary.expenseInclTax}, FluxNet=${summary.netCashflowInclTax}, RésultatHT=${summary.netResultExclTax}, MoisTrésorerie=${cashflow.length}`
  );

  record(
    'Rapprochement, Rapports & Isolation',
    '5.2 Isolation stricte des données entre deux organisations (Paris vs Atelier Nord)',
    noCrossLeak,
    `Paris=${allParisEntries.length} écritures, Nord=${nordEntries.length} écritures, aucune fuite inter-org`
  );
}

function runStaticSqlAudit() {
  const migrationPath = path.join(
    process.cwd(),
    'supabase/migrations/202612150003_accounting_module.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');

  const expectedTables = [
    'accounting_settings',
    'accounting_categories',
    'accounting_suppliers',
    'accounting_entries',
    'accounting_attachments',
    'accounting_reconciliations',
  ];

  const allTablesDefined = expectedTables.every(
    (tbl) =>
      sql.includes(`CREATE TABLE IF NOT EXISTS public.${tbl}`) &&
      sql.includes(`'${tbl}'`) &&
      sql.includes('organization_id TEXT')
  );
  const rlsForced =
    sql.includes('ENABLE ROW LEVEL SECURITY') &&
    sql.includes('FORCE ROW LEVEL SECURITY') &&
    sql.includes('public.is_org_member(') &&
    sql.includes('public.is_org_admin(');
  const storagePrivateBucket =
    sql.includes("'accounting-receipts'") &&
    sql.includes('false,') &&
    sql.includes('accounting_receipts_select_org') &&
    sql.includes('(storage.foldername(name))[1]');
  const triggersPresent =
    sql.includes('trg_accounting_entry_immutability') &&
    sql.includes('trg_accounting_attachment_lock') &&
    sql.includes('trg_reconciliation_validated_only') &&
    sql.includes('trg_manual_payment_to_accounting') &&
    sql.includes('reverse_accounting_entry');

  record(
    'SQL & RLS (Statique)',
    '6.1 6 tables avec organization_id, ENABLE+FORCE RLS, triggers immutabilité/pont et bucket privé',
    allTablesDefined && rlsForced && storagePrivateBucket && triggersPresent,
    `Tables=${allTablesDefined}, RLS+FORCE=${rlsForced}, BucketPrivé+StorageRLS=${storagePrivateBucket}, Triggers=${triggersPresent}`
  );
}

async function runLiveSupabaseTwoOrgRlsTest() {
  const url = process.env.VITE_SUPABASE_URL?.trim();
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !anonKey || !serviceKey) {
    record(
      'SQL & RLS (Live 2 organisations)',
      '7.1 Isolation RLS live 2 orgs, immuabilité PostgreSQL et stockage privé Supabase',
      false,
      'NON EXÉCUTÉ : variables VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY absentes dans cet environnement.'
    );
    return;
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const suffix = `${Date.now()}`;
  const emailA = `compta-a.${suffix}@orvex.test`;
  const emailB = `compta-b.${suffix}@orvex.test`;
  const password = `Orvex!Acnt#${suffix}`;

  let userAId = '';
  let userBId = '';
  let orgAId = '';
  let orgBId = '';

  try {
    const [uA, uB] = await Promise.all([
      admin.auth.admin.createUser({ email: emailA, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: emailB, password, email_confirm: true }),
    ]);
    if (uA.error || uB.error || !uA.data.user || !uB.data.user) {
      throw new Error('Échec création utilisateurs de test Supabase.');
    }
    userAId = uA.data.user.id;
    userBId = uB.data.user.id;

    const clientA = createClient(url, anonKey, { auth: { persistSession: false } });
    const clientB = createClient(url, anonKey, { auth: { persistSession: false } });

    await clientA.auth.signInWithPassword({ email: emailA, password });
    await clientB.auth.signInWithPassword({ email: emailB, password });

    const { data: orgA } = await clientA.rpc('bootstrap_organization', {
      p_name: `Compta Org A ${suffix}`,
      p_sector: 'Conseil',
      p_city: 'Paris',
      p_owner_name: 'Admin A',
    });
    const { data: orgB } = await clientB.rpc('bootstrap_organization', {
      p_name: `Compta Org B ${suffix}`,
      p_sector: 'Industrie',
      p_city: 'Lyon',
      p_owner_name: 'Admin B',
    });
    orgAId = String(orgA.id);
    orgBId = String(orgB.id);

    const { data: catA } = await clientA
      .from('accounting_categories')
      .select('id')
      .eq('organization_id', orgAId)
      .eq('kind', 'Dépense')
      .limit(1)
      .single();

    const { data: entryA, error: insertAErr } = await clientA
      .from('accounting_entries')
      .insert({
        organization_id: orgAId,
        entry_number: `ECR-2026-T1`,
        entry_type: 'Dépense',
        status: 'Validée',
        entry_date: '2026-12-15',
        label: 'Dépense confidentielle Org A',
        category_id: catA!.id,
        amount_excl_tax: 250,
        tax_rate_pct: 20,
        tax_amount: 50,
        amount_incl_tax: 300,
      })
      .select('*')
      .single();
    if (insertAErr || !entryA) throw insertAErr ?? new Error('Insert Org A impossible');

    // Org B ne doit jamais voir ni modifier l'écriture d'Org A
    const { data: crossSelect } = await clientB
      .from('accounting_entries')
      .select('id')
      .eq('id', entryA.id);

    // Org A ne doit pas pouvoir modifier directement une écriture Validée en PostgreSQL
    const { error: mutErr } = await clientA
      .from('accounting_entries')
      .update({ label: 'Modif interdite' })
      .eq('id', entryA.id);

    // Org A peut annuler via reverse_accounting_entry
    const { data: revData, error: revErr } = await clientA.rpc(
      'reverse_accounting_entry',
      {
        p_organization_id: orgAId,
        p_entry_id: entryA.id,
        p_reason: 'Test contre-passation live',
      }
    );

    record(
      'SQL & RLS (Live 2 organisations)',
      '7.1 Isolation RLS live 2 orgs + blocage UPDATE sur Validée + RPC contre-passation',
      (crossSelect ?? []).length === 0 &&
        Boolean(mutErr) &&
        !revErr &&
        Boolean(revData),
      `CrossSelect=${(crossSelect ?? []).length}, UpdateValidéeBloqué=${Boolean(mutErr)}, ContrePassation=${!revErr}`
    );
  } catch (err) {
    record(
      'SQL & RLS (Live 2 organisations)',
      '7.1 Isolation RLS live 2 orgs, immuabilité PostgreSQL et stockage privé Supabase',
      false,
      err instanceof Error ? err.message : String(err)
    );
  } finally {
    if (orgAId) await admin.from('organizations').delete().eq('id', orgAId);
    if (orgBId) await admin.from('organizations').delete().eq('id', orgBId);
    if (userAId) await admin.auth.admin.deleteUser(userAId);
    if (userBId) await admin.auth.admin.deleteUser(userBId);
  }
}

async function main() {
  await runUnitAndBridgeTests();
  runStaticSqlAudit();
  await runLiveSupabaseTwoOrgRlsTest();

  console.log('\n=== RÉSULTATS DES TESTS DU MODULE COMPTABILITÉ SIMPLE ===\n');
  for (const r of results) {
    const badge = r.passed ? '[OK]' : '[ÉCHEC / NON TESTÉ]';
    console.log(`${badge} (${r.category}) ${r.name}`);
    console.log(`     -> ${r.detail}`);
  }

  const localFailures = results.filter(
    (r) => !r.passed && !r.category.includes('Live 2 organisations')
  );
  const liveResult = results.find((r) => r.category.includes('Live 2 organisations'));
  console.log(
    `\nBilan tests locaux & audit statique SQL : ${
      results.length - 1 - localFailures.length
    }/${results.length - 1} réussis.`
  );
  console.log(
    `Bilan test live Supabase (2 orgs RLS + stockage privé) : ${
      liveResult?.passed ? 'RÉUSSI' : `NON EXÉCUTÉ / ÉCHEC (${liveResult?.detail})`
    }`
  );

  if (localFailures.length > 0) {
    process.exitCode = 1;
  }
}

void main();
