import {
  SAMPLE_ACCOUNTING_ATTACHMENTS,
  SAMPLE_ACCOUNTING_CATEGORIES,
  SAMPLE_ACCOUNTING_ENTRIES,
  SAMPLE_ACCOUNTING_RECONCILIATIONS,
  SAMPLE_ACCOUNTING_SETTINGS,
  SAMPLE_ACCOUNTING_SUPPLIERS,
} from '../data/mockAccountingData';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import {
  AccountingAttachment,
  AccountingCategory,
  AccountingEntry,
  AccountingReconciliation,
  AccountingSettings,
  AccountingSupplier,
  CreateAccountingCategoryInput,
  CreateAccountingEntryInput,
  CreateAccountingSupplierInput,
  ReconcileEntryInput,
  UpdateDraftAccountingEntryInput,
  UploadAccountingAttachmentInput,
} from '../types/accounting';
import { AuditLogEntry } from '../types/crm';
import {
  IBillingAccountingBridge,
  InvoicePaymentRecordedEvent,
  registerBillingAccountingBridge,
} from './accountingBridge';
import { computeEntryAmountsFromExclTax } from './accountingMath';
import { roundCurrency } from './billingMath';
import { crmModuleGateway, ICrmModuleGateway } from './moduleContracts';
import { SupabaseAccountingRepository } from './supabaseAccountingRepository';

export interface IAccountingRepository extends IBillingAccountingBridge {
  getSettings(organizationId: string): Promise<AccountingSettings>;
  updateSettings(
    organizationId: string,
    settings: AccountingSettings
  ): Promise<AccountingSettings>;

  listCategories(organizationId: string): Promise<AccountingCategory[]>;
  createCategory(
    input: CreateAccountingCategoryInput
  ): Promise<AccountingCategory>;
  toggleCategoryActive(
    organizationId: string,
    categoryId: string,
    isActive: boolean
  ): Promise<AccountingCategory>;

  listSuppliers(organizationId: string): Promise<AccountingSupplier[]>;
  createSupplier(
    input: CreateAccountingSupplierInput
  ): Promise<AccountingSupplier>;

  listEntries(organizationId: string): Promise<AccountingEntry[]>;
  createEntry(input: CreateAccountingEntryInput): Promise<AccountingEntry>;
  updateDraftEntry(
    input: UpdateDraftAccountingEntryInput
  ): Promise<AccountingEntry>;
  validateEntry(
    organizationId: string,
    entryId: string,
    memberId?: string
  ): Promise<AccountingEntry>;
  reverseEntry(params: {
    organizationId: string;
    entryId: string;
    reason: string;
    memberId?: string;
  }): Promise<{ original: AccountingEntry; reversal: AccountingEntry }>;

  listAttachments(organizationId: string): Promise<AccountingAttachment[]>;
  addAttachment(
    input: UploadAccountingAttachmentInput
  ): Promise<AccountingAttachment>;
  deleteAttachment(organizationId: string, attachmentId: string): Promise<void>;
  getAttachmentAccessUrl(
    organizationId: string,
    attachment: AccountingAttachment
  ): Promise<string | null>;

  listReconciliations(
    organizationId: string
  ): Promise<AccountingReconciliation[]>;
  reconcileEntry(input: ReconcileEntryInput): Promise<AccountingReconciliation>;
  unreconcileEntry(organizationId: string, entryId: string): Promise<void>;

  listAccountingAuditLogs(organizationId: string): Promise<AuditLogEntry[]>;
}

export class LocalSampleAccountingRepository implements IAccountingRepository {
  private settings: AccountingSettings[] = [...SAMPLE_ACCOUNTING_SETTINGS];
  private categories: AccountingCategory[] = [...SAMPLE_ACCOUNTING_CATEGORIES];
  private suppliers: AccountingSupplier[] = [...SAMPLE_ACCOUNTING_SUPPLIERS];
  private entries: AccountingEntry[] = [...SAMPLE_ACCOUNTING_ENTRIES];
  private attachments: AccountingAttachment[] = [...SAMPLE_ACCOUNTING_ATTACHMENTS];
  private reconciliations: AccountingReconciliation[] = [
    ...SAMPLE_ACCOUNTING_RECONCILIATIONS,
  ];
  private auditLogs: AuditLogEntry[] = [
    {
      id: 'aaud_1',
      organizationId: 'org_orvex_paris',
      actorEmail: 't.dupont@orvex.fr',
      action: 'ECRITURE_VALIDEE',
      entityType: 'accounting_entry',
      entityId: 'aent_1',
      metadata: {
        entry_number: 'ECR-2026-001',
        source_module: 'billing',
        amount_incl_tax: 82200,
      },
      createdAt: '2026-10-18T10:15:00Z',
    },
    {
      id: 'aaud_2',
      organizationId: 'org_orvex_paris',
      actorEmail: 't.dupont@orvex.fr',
      action: 'RAPPROCHEMENT_ENREGISTRE',
      entityType: 'accounting_reconciliation',
      entityId: 'arec_1',
      metadata: {
        entry_id: 'aent_1',
        statement_reference: 'REL-BNK-2026-10',
      },
      createdAt: '2026-11-03T09:00:00Z',
    },
  ];

  constructor(private readonly crmGateway: ICrmModuleGateway) {}

  private appendAudit(
    organizationId: string,
    action: string,
    entityType: string,
    entityId: string,
    metadata: Record<string, unknown>
  ) {
    const log: AuditLogEntry = {
      id: `aaud_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId,
      actorEmail: 'session-locale@orvex.fr',
      action,
      entityType,
      entityId,
      metadata,
      createdAt: new Date().toISOString(),
    };
    this.auditLogs = [log, ...this.auditLogs];
  }

  private generateEntryNumber(
    organizationId: string,
    prefix: string,
    year: string
  ): string {
    const pattern = `${prefix}-${year}-`;
    const maxSeq = this.entries
      .filter(
        (e) => e.organizationId === organizationId && e.entryNumber.startsWith(pattern)
      )
      .reduce((max, e) => {
        const tail = Number(e.entryNumber.slice(pattern.length));
        return Number.isFinite(tail) ? Math.max(max, tail) : max;
      }, 0);
    return `${pattern}${String(maxSeq + 1).padStart(3, '0')}`;
  }

  async getSettings(organizationId: string): Promise<AccountingSettings> {
    const existing = this.settings.find(
      (s) => s.organizationId === organizationId
    );
    if (existing) return { ...existing };
    const fallback: AccountingSettings = {
      organizationId,
      currencyCode: 'EUR',
      taxLabel: 'Taxe',
      defaultTaxRatePct: 0,
      fiscalYearStartMonth: 1,
      fiscalYearStartDay: 1,
      entryPrefix: 'ECR',
    };
    this.settings = [...this.settings, fallback];
    return { ...fallback };
  }

  async updateSettings(
    organizationId: string,
    next: AccountingSettings
  ): Promise<AccountingSettings> {
    const currencyCode = next.currencyCode.trim().toUpperCase();
    if (!currencyCode || currencyCode.length < 3) {
      throw new Error('Indiquez un code devise valide (ex. EUR, CHF, CAD, USD).');
    }
    if (!next.taxLabel.trim()) {
      throw new Error('Le libellé de taxe est obligatoire.');
    }
    const defaultTaxRatePct = Number(next.defaultTaxRatePct);
    if (!Number.isFinite(defaultTaxRatePct) || defaultTaxRatePct < 0) {
      throw new Error('Le taux de taxe par défaut doit être supérieur ou égal à 0.');
    }
    const fiscalYearStartMonth = Math.min(
      12,
      Math.max(1, Math.round(Number(next.fiscalYearStartMonth) || 1))
    );
    const fiscalYearStartDay = Math.min(
      28,
      Math.max(1, Math.round(Number(next.fiscalYearStartDay) || 1))
    );

    const updated: AccountingSettings = {
      organizationId,
      currencyCode,
      taxLabel: next.taxLabel.trim(),
      defaultTaxRatePct,
      fiscalYearStartMonth,
      fiscalYearStartDay,
      entryPrefix: next.entryPrefix.trim() || 'ECR',
    };

    const exists = this.settings.some((s) => s.organizationId === organizationId);
    this.settings = exists
      ? this.settings.map((s) => (s.organizationId === organizationId ? updated : s))
      : [...this.settings, updated];

    this.appendAudit(
      organizationId,
      'COMPTA_PARAMETRES_MODIFIES',
      'accounting_settings',
      organizationId,
      {
        currency_code: updated.currencyCode,
        tax_label: updated.taxLabel,
        default_tax_rate_pct: updated.defaultTaxRatePct,
        fiscal_year_start_month: updated.fiscalYearStartMonth,
      }
    );

    return { ...updated };
  }

  async listCategories(organizationId: string): Promise<AccountingCategory[]> {
    return this.categories
      .filter((c) => c.organizationId === organizationId)
      .map((c) => ({ ...c }));
  }

  async createCategory(
    input: CreateAccountingCategoryInput
  ): Promise<AccountingCategory> {
    if (!input.code.trim() || !input.name.trim()) {
      throw new Error('Le code et le nom de la catégorie sont obligatoires.');
    }
    const codeUpper = input.code.trim().toUpperCase();
    const dup = this.categories.some(
      (c) => c.organizationId === input.organizationId && c.code === codeUpper
    );
    if (dup) {
      throw new Error(`Le code catégorie « ${codeUpper} » existe déjà.`);
    }

    const created: AccountingCategory = {
      id: `acat_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      code: codeUpper,
      name: input.name.trim(),
      kind: input.kind,
      description: input.description.trim(),
      isActive: true,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    this.categories = [...this.categories, created];
    return { ...created };
  }

  async toggleCategoryActive(
    organizationId: string,
    categoryId: string,
    isActive: boolean
  ): Promise<AccountingCategory> {
    const existing = this.categories.find(
      (c) => c.organizationId === organizationId && c.id === categoryId
    );
    if (!existing) {
      throw new Error('Catégorie introuvable dans cette organisation.');
    }
    const updated: AccountingCategory = { ...existing, isActive };
    this.categories = this.categories.map((c) =>
      c.id === categoryId ? updated : c
    );
    return { ...updated };
  }

  async listSuppliers(organizationId: string): Promise<AccountingSupplier[]> {
    return this.suppliers
      .filter((s) => s.organizationId === organizationId)
      .map((s) => ({ ...s }));
  }

  async createSupplier(
    input: CreateAccountingSupplierInput
  ): Promise<AccountingSupplier> {
    let resolvedName = input.name.trim();
    let resolvedEmail = input.email.trim();
    let resolvedPhone = input.phone.trim();
    let resolvedCity = input.city.trim();

    if (input.crmCompanyId) {
      const company = await this.crmGateway.getCompany(
        input.organizationId,
        input.crmCompanyId
      );
      if (!company) {
        throw new Error(
          'L’entreprise CRM associée au fournisseur est introuvable dans cette organisation.'
        );
      }
      if (!resolvedName) resolvedName = company.name;
      if (!resolvedEmail) resolvedEmail = company.email;
      if (!resolvedPhone) resolvedPhone = company.phone;
      if (!resolvedCity) resolvedCity = company.city;

      if (input.crmContactId) {
        const linked = await this.crmGateway.isContactLinkedToCompany(
          input.organizationId,
          input.crmCompanyId,
          input.crmContactId
        );
        if (!linked) {
          throw new Error(
            'Le contact CRM sélectionné doit être associé à cette entreprise dans le CRM.'
          );
        }
      }
    }

    if (!resolvedName) {
      throw new Error('Le nom du fournisseur est obligatoire.');
    }

    const created: AccountingSupplier = {
      id: `asup_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      crmCompanyId: input.crmCompanyId || undefined,
      crmContactId: input.crmContactId || undefined,
      name: resolvedName,
      taxIdentifier: input.taxIdentifier.trim(),
      email: resolvedEmail,
      phone: resolvedPhone,
      city: resolvedCity,
      defaultCategoryId: input.defaultCategoryId || undefined,
      notes: input.notes.trim(),
      isActive: true,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    this.suppliers = [created, ...this.suppliers];
    return { ...created };
  }

  async listEntries(organizationId: string): Promise<AccountingEntry[]> {
    return this.entries
      .filter((e) => e.organizationId === organizationId)
      .sort(
        (a, b) =>
          b.entryDate.localeCompare(a.entryDate) ||
          b.entryNumber.localeCompare(a.entryNumber)
      )
      .map((e) => ({ ...e }));
  }

  async createEntry(input: CreateAccountingEntryInput): Promise<AccountingEntry> {
    if (!input.label.trim()) {
      throw new Error('Le libellé de l’écriture comptable est obligatoire.');
    }
    const category = this.categories.find(
      (c) => c.organizationId === input.organizationId && c.id === input.categoryId
    );
    if (!category) {
      throw new Error('Catégorie comptable introuvable dans cette organisation.');
    }
    if (category.kind !== input.entryType) {
      throw new Error(
        `La catégorie « ${category.name} » est réservée aux écritures de type ${category.kind}.`
      );
    }
    if (input.entryType === 'Dépense' && input.supplierId) {
      const sup = this.suppliers.find(
        (s) => s.organizationId === input.organizationId && s.id === input.supplierId
      );
      if (!sup) {
        throw new Error('Fournisseur introuvable dans cette organisation.');
      }
    }

    const amounts = computeEntryAmountsFromExclTax(
      input.amountExclTax,
      input.taxRatePct
    );
    if (amounts.amountExclTax <= 0) {
      throw new Error('Le montant HT doit être strictement supérieur à 0.');
    }

    const settings = await this.getSettings(input.organizationId);
    const entryDate = input.entryDate || new Date().toISOString().slice(0, 10);
    const entryNumber = this.generateEntryNumber(
      input.organizationId,
      settings.entryPrefix,
      entryDate.slice(0, 4)
    );
    const status = input.status ?? 'Brouillon';

    const created: AccountingEntry = {
      id: `aent_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      entryNumber,
      entryType: input.entryType,
      status,
      entryDate,
      label: input.label.trim(),
      description: input.description.trim(),
      categoryId: input.categoryId,
      supplierId:
        input.entryType === 'Dépense' ? input.supplierId || undefined : undefined,
      crmCompanyId: input.crmCompanyId || undefined,
      crmIndividualId: input.crmIndividualId || undefined,
      sourceModule: 'manual',
      paymentMethod: input.paymentMethod.trim() || 'Virement bancaire',
      reference: input.reference.trim(),
      currencyCode: settings.currencyCode,
      amountExclTax: amounts.amountExclTax,
      taxRatePct: Math.max(0, Number(input.taxRatePct) || 0),
      taxAmount: amounts.taxAmount,
      amountInclTax: amounts.amountInclTax,
      isReversal: false,
      validatedAt: status === 'Validée' ? new Date().toISOString() : undefined,
      validatedByMemberId:
        status === 'Validée' ? input.validatedByMemberId : undefined,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    this.entries = [created, ...this.entries];

    if (status === 'Validée') {
      this.appendAudit(
        input.organizationId,
        'ECRITURE_VALIDEE',
        'accounting_entry',
        created.id,
        {
          entry_number: created.entryNumber,
          entry_type: created.entryType,
          source_module: 'manual',
          amount_incl_tax: created.amountInclTax,
        }
      );
    }

    return { ...created };
  }

  async updateDraftEntry(
    input: UpdateDraftAccountingEntryInput
  ): Promise<AccountingEntry> {
    const existing = this.entries.find(
      (e) => e.organizationId === input.organizationId && e.id === input.entryId
    );
    if (!existing) {
      throw new Error('Écriture comptable introuvable dans cette organisation.');
    }
    if (existing.status !== 'Brouillon') {
      throw new Error(
        'Immutabilité comptable : une écriture validée ou annulée ne peut plus être modifiée. Créez une écriture inverse.'
      );
    }

    const amounts = computeEntryAmountsFromExclTax(
      input.amountExclTax,
      input.taxRatePct
    );
    if (amounts.amountExclTax <= 0) {
      throw new Error('Le montant HT doit être strictement supérieur à 0.');
    }

    const updated: AccountingEntry = {
      ...existing,
      entryType: input.entryType,
      entryDate: input.entryDate,
      label: input.label.trim(),
      description: input.description.trim(),
      categoryId: input.categoryId,
      supplierId:
        input.entryType === 'Dépense' ? input.supplierId || undefined : undefined,
      crmCompanyId: input.crmCompanyId || undefined,
      crmIndividualId: input.crmIndividualId || undefined,
      paymentMethod: input.paymentMethod.trim() || 'Virement bancaire',
      reference: input.reference.trim(),
      amountExclTax: amounts.amountExclTax,
      taxRatePct: Math.max(0, Number(input.taxRatePct) || 0),
      taxAmount: amounts.taxAmount,
      amountInclTax: amounts.amountInclTax,
    };

    this.entries = this.entries.map((e) => (e.id === existing.id ? updated : e));
    return { ...updated };
  }

  async validateEntry(
    organizationId: string,
    entryId: string,
    memberId?: string
  ): Promise<AccountingEntry> {
    const existing = this.entries.find(
      (e) => e.organizationId === organizationId && e.id === entryId
    );
    if (!existing) {
      throw new Error('Écriture comptable introuvable dans cette organisation.');
    }
    if (existing.status !== 'Brouillon') {
      throw new Error('Cette écriture est déjà validée ou annulée.');
    }

    const validated: AccountingEntry = {
      ...existing,
      status: 'Validée',
      validatedAt: new Date().toISOString(),
      validatedByMemberId: memberId,
    };
    this.entries = this.entries.map((e) => (e.id === entryId ? validated : e));

    this.appendAudit(
      organizationId,
      'ECRITURE_VALIDEE',
      'accounting_entry',
      validated.id,
      {
        entry_number: validated.entryNumber,
        entry_type: validated.entryType,
        amount_incl_tax: validated.amountInclTax,
      }
    );

    return { ...validated };
  }

  async reverseEntry(params: {
    organizationId: string;
    entryId: string;
    reason: string;
    memberId?: string;
  }): Promise<{ original: AccountingEntry; reversal: AccountingEntry }> {
    const cleanReason = params.reason.trim();
    if (!cleanReason) {
      throw new Error(
        'Un motif d’annulation est obligatoire pour créer une écriture inverse.'
      );
    }

    const original = this.entries.find(
      (e) => e.organizationId === params.organizationId && e.id === params.entryId
    );
    if (!original) {
      throw new Error('Écriture comptable introuvable dans cette organisation.');
    }
    if (original.status !== 'Validée') {
      throw new Error(
        'Seule une écriture au statut « Validée » peut être annulée par une écriture inverse.'
      );
    }
    if (original.isReversal || original.reversedByEntryId) {
      throw new Error(
        'Cette écriture a déjà été annulée ou constitue elle-même une écriture inverse.'
      );
    }

    const settings = await this.getSettings(params.organizationId);
    const today = new Date().toISOString().slice(0, 10);
    const reversalNumber = this.generateEntryNumber(
      params.organizationId,
      settings.entryPrefix,
      today.slice(0, 4)
    );

    const reversal: AccountingEntry = {
      id: `aent_rev_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: original.organizationId,
      entryNumber: reversalNumber,
      entryType: original.entryType,
      status: 'Validée',
      entryDate: today,
      label: `[Annulation ${original.entryNumber}] ${original.label}`,
      description: `Écriture inverse annulant ${original.entryNumber} : ${cleanReason}`,
      categoryId: original.categoryId,
      supplierId: original.supplierId,
      crmCompanyId: original.crmCompanyId,
      crmIndividualId: original.crmIndividualId,
      sourceModule: original.sourceModule,
      sourceInvoiceId: original.sourceInvoiceId,
      paymentMethod: original.paymentMethod,
      reference: `INV-${original.entryNumber}`,
      currencyCode: original.currencyCode,
      amountExclTax: roundCurrency(-original.amountExclTax),
      taxRatePct: original.taxRatePct,
      taxAmount: roundCurrency(-original.taxAmount),
      amountInclTax: roundCurrency(-original.amountInclTax),
      isReversal: true,
      reversedEntryId: original.id,
      reversalReason: cleanReason,
      validatedAt: new Date().toISOString(),
      validatedByMemberId: params.memberId,
      createdAt: today,
    };

    const cancelledOriginal: AccountingEntry = {
      ...original,
      status: 'Annulée',
      reversedByEntryId: reversal.id,
      reversalReason: cleanReason,
    };

    this.entries = [
      reversal,
      ...this.entries.map((e) => (e.id === original.id ? cancelledOriginal : e)),
    ];

    this.appendAudit(
      params.organizationId,
      'ECRITURE_ANNULEE_CONTREPASSATION',
      'accounting_entry',
      original.id,
      {
        original_number: original.entryNumber,
        reversal_id: reversal.id,
        reversal_number: reversal.entryNumber,
        amount_incl_tax: reversal.amountInclTax,
        reason: cleanReason,
      }
    );

    return {
      original: { ...cancelledOriginal },
      reversal: { ...reversal },
    };
  }

  async onInvoicePaymentRecorded(
    event: InvoicePaymentRecordedEvent
  ): Promise<void> {
    const alreadyExists = this.entries.some(
      (e) =>
        e.organizationId === event.organizationId &&
        e.sourcePaymentId === event.paymentId
    );
    if (alreadyExists) return;

    let revCat = this.categories.find(
      (c) =>
        c.organizationId === event.organizationId &&
        c.kind === 'Recette' &&
        c.isActive
    );
    if (!revCat) {
      revCat = await this.createCategory({
        organizationId: event.organizationId,
        code: 'REC-01',
        name: 'Ventes & Facturation',
        kind: 'Recette',
        description: 'Recettes automatiques issues des paiements de factures.',
      });
    }

    const settings = await this.getSettings(event.organizationId);
    const entryNumber = this.generateEntryNumber(
      event.organizationId,
      settings.entryPrefix,
      event.paidAt.slice(0, 4)
    );

    const created: AccountingEntry = {
      id: `aent_pay_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: event.organizationId,
      entryNumber,
      entryType: 'Recette',
      status: 'Validée',
      entryDate: event.paidAt,
      label: `Paiement facture ${event.invoiceNumber} (${event.invoiceTitle})`,
      description:
        'Recette générée automatiquement depuis le module Ventes & Facturation.',
      categoryId: revCat.id,
      crmCompanyId: event.companyId,
      crmIndividualId: event.individualId,
      sourceModule: 'billing',
      sourceInvoiceId: event.invoiceId,
      sourcePaymentId: event.paymentId,
      paymentMethod: event.method,
      reference: event.reference,
      currencyCode: event.currencyCode,
      amountExclTax: event.amountExclTax,
      taxRatePct: event.effectiveTaxRatePct,
      taxAmount: event.taxAmount,
      amountInclTax: event.amountInclTax,
      isReversal: false,
      validatedAt: new Date().toISOString(),
      createdAt: new Date().toISOString().slice(0, 10),
    };

    this.entries = [created, ...this.entries];

    this.appendAudit(
      event.organizationId,
      'ECRITURE_VALIDEE',
      'accounting_entry',
      created.id,
      {
        entry_number: created.entryNumber,
        source_module: 'billing',
        source_invoice_id: event.invoiceId,
        source_payment_id: event.paymentId,
        amount_incl_tax: created.amountInclTax,
      }
    );
  }

  async listAttachments(organizationId: string): Promise<AccountingAttachment[]> {
    return this.attachments
      .filter((a) => a.organizationId === organizationId)
      .map((a) => ({ ...a }));
  }

  async addAttachment(
    input: UploadAccountingAttachmentInput
  ): Promise<AccountingAttachment> {
    const entry = this.entries.find(
      (e) => e.organizationId === input.organizationId && e.id === input.entryId
    );
    if (!entry) {
      throw new Error('Écriture comptable introuvable dans cette organisation.');
    }
    if (entry.status !== 'Brouillon') {
      throw new Error(
        'Immutabilité comptable : les pièces justificatives d’une écriture validée ou annulée ne peuvent plus être modifiées.'
      );
    }

    const created: AccountingAttachment = {
      id: `aatt_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      entryId: input.entryId,
      fileName: input.fileName.trim() || 'justificatif.pdf',
      mimeType: input.mimeType || 'application/pdf',
      fileSizeBytes: Math.max(0, Number(input.fileSizeBytes) || 0),
      storageBucket: 'accounting-receipts',
      storagePath: `${input.organizationId}/${input.entryId}/${Date.now()}_${input.fileName}`,
      uploadedByMemberId: input.uploadedByMemberId,
      localPreviewUrl: input.localPreviewUrl,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    this.attachments = [created, ...this.attachments];
    return { ...created };
  }

  async deleteAttachment(
    organizationId: string,
    attachmentId: string
  ): Promise<void> {
    const att = this.attachments.find(
      (a) => a.organizationId === organizationId && a.id === attachmentId
    );
    if (!att) return;
    const entry = this.entries.find(
      (e) => e.organizationId === organizationId && e.id === att.entryId
    );
    if (entry && entry.status !== 'Brouillon') {
      throw new Error(
        'Immutabilité comptable : impossible de supprimer un justificatif sur une écriture validée.'
      );
    }
    this.attachments = this.attachments.filter((a) => a.id !== attachmentId);
  }

  async getAttachmentAccessUrl(
    organizationId: string,
    attachment: AccountingAttachment
  ): Promise<string | null> {
    if (attachment.organizationId !== organizationId) return null;
    if (attachment.localPreviewUrl) return attachment.localPreviewUrl;
    // En mode Données d'exemple, génère un récapitulatif texte téléchargeable
    const blobContent = `ORVEX Comptabilité — Pièce justificative (mode démonstration)\nFichier : ${attachment.fileName}\nChemin privé : ${attachment.storageBucket}/${attachment.storagePath}\nDate : ${attachment.createdAt}\n`;
    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
      return URL.createObjectURL(new Blob([blobContent], { type: 'text/plain;charset=utf-8' }));
    }
    return null;
  }

  async listReconciliations(
    organizationId: string
  ): Promise<AccountingReconciliation[]> {
    return this.reconciliations
      .filter((r) => r.organizationId === organizationId)
      .map((r) => ({ ...r }));
  }

  async reconcileEntry(
    input: ReconcileEntryInput
  ): Promise<AccountingReconciliation> {
    const entry = this.entries.find(
      (e) => e.organizationId === input.organizationId && e.id === input.entryId
    );
    if (!entry) {
      throw new Error('Écriture comptable introuvable dans cette organisation.');
    }
    if (entry.status === 'Brouillon') {
      throw new Error(
        'Rapprochement impossible : validez d’abord l’écriture avant de la rapprocher.'
      );
    }

    const existing = this.reconciliations.find(
      (r) => r.organizationId === input.organizationId && r.entryId === input.entryId
    );
    const record: AccountingReconciliation = {
      id: existing?.id ?? `arec_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      entryId: input.entryId,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      statementReference: input.statementReference.trim(),
      note: input.note.trim(),
      reconciledAt: new Date().toISOString().slice(0, 10),
      reconciledByMemberId: input.reconciledByMemberId,
    };

    this.reconciliations = existing
      ? this.reconciliations.map((r) => (r.id === existing.id ? record : r))
      : [record, ...this.reconciliations];

    this.appendAudit(
      input.organizationId,
      'RAPPROCHEMENT_ENREGISTRE',
      'accounting_reconciliation',
      record.id,
      {
        entry_id: record.entryId,
        statement_reference: record.statementReference,
      }
    );

    return { ...record };
  }

  async unreconcileEntry(
    organizationId: string,
    entryId: string
  ): Promise<void> {
    const existing = this.reconciliations.find(
      (r) => r.organizationId === organizationId && r.entryId === entryId
    );
    if (!existing) return;
    this.reconciliations = this.reconciliations.filter((r) => r.id !== existing.id);
    this.appendAudit(
      organizationId,
      'RAPPROCHEMENT_ANNULE',
      'accounting_reconciliation',
      existing.id,
      { entry_id: entryId }
    );
  }

  async listAccountingAuditLogs(organizationId: string): Promise<AuditLogEntry[]> {
    return this.auditLogs
      .filter((l) => l.organizationId === organizationId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

export const accountingRepository: IAccountingRepository = isSupabaseConfigured
  ? new SupabaseAccountingRepository(crmModuleGateway)
  : new LocalSampleAccountingRepository(crmModuleGateway);

registerBillingAccountingBridge(accountingRepository);
