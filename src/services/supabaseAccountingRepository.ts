import { requireSupabase } from '../lib/supabaseClient';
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
import { InvoicePaymentRecordedEvent } from './accountingBridge';
import { computeEntryAmountsFromExclTax } from './accountingMath';
import type { IAccountingRepository } from './accountingRepository';
import { ICrmModuleGateway } from './moduleContracts';

function mapSettings(
  organizationId: string,
  row?: Record<string, unknown>
): AccountingSettings {
  if (!row) {
    return {
      organizationId,
      currencyCode: 'EUR',
      taxLabel: 'Taxe',
      defaultTaxRatePct: 0,
      fiscalYearStartMonth: 1,
      fiscalYearStartDay: 1,
      entryPrefix: 'ECR',
    };
  }
  return {
    organizationId: String(row.organization_id),
    currencyCode: String(row.currency_code ?? 'EUR'),
    taxLabel: String(row.tax_label ?? 'Taxe'),
    defaultTaxRatePct: Number(row.default_tax_rate_pct ?? 0),
    fiscalYearStartMonth: Number(row.fiscal_year_start_month ?? 1),
    fiscalYearStartDay: Number(row.fiscal_year_start_day ?? 1),
    entryPrefix: String(row.entry_prefix ?? 'ECR'),
  };
}

function mapCategory(row: Record<string, unknown>): AccountingCategory {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    code: String(row.code),
    name: String(row.name),
    kind: row.kind === 'Recette' ? 'Recette' : 'Dépense',
    description: String(row.description ?? ''),
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapSupplier(row: Record<string, unknown>): AccountingSupplier {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    crmCompanyId: row.crm_company_id ? String(row.crm_company_id) : undefined,
    crmContactId: row.crm_contact_id ? String(row.crm_contact_id) : undefined,
    name: String(row.name),
    taxIdentifier: String(row.tax_identifier ?? ''),
    email: String(row.email ?? ''),
    phone: String(row.phone ?? ''),
    city: String(row.city ?? ''),
    defaultCategoryId: row.default_category_id
      ? String(row.default_category_id)
      : undefined,
    notes: String(row.notes ?? ''),
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapEntry(row: Record<string, unknown>): AccountingEntry {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    entryNumber: String(row.entry_number),
    entryType: row.entry_type === 'Recette' ? 'Recette' : 'Dépense',
    status: row.status as AccountingEntry['status'],
    entryDate: String(row.entry_date ?? '').slice(0, 10),
    label: String(row.label),
    description: String(row.description ?? ''),
    categoryId: String(row.category_id),
    supplierId: row.supplier_id ? String(row.supplier_id) : undefined,
    crmCompanyId: row.crm_company_id ? String(row.crm_company_id) : undefined,
    crmIndividualId: row.crm_individual_id
      ? String(row.crm_individual_id)
      : undefined,
    sourceModule: row.source_module === 'billing' ? 'billing' : 'manual',
    sourceInvoiceId: row.source_invoice_id
      ? String(row.source_invoice_id)
      : undefined,
    sourcePaymentId: row.source_payment_id
      ? String(row.source_payment_id)
      : undefined,
    paymentMethod: String(row.payment_method ?? 'Virement bancaire'),
    reference: String(row.reference ?? ''),
    currencyCode: String(row.currency_code ?? 'EUR'),
    amountExclTax: Number(row.amount_excl_tax ?? 0),
    taxRatePct: Number(row.tax_rate_pct ?? 0),
    taxAmount: Number(row.tax_amount ?? 0),
    amountInclTax: Number(row.amount_incl_tax ?? 0),
    isReversal: Boolean(row.is_reversal),
    reversedEntryId: row.reversed_entry_id
      ? String(row.reversed_entry_id)
      : undefined,
    reversedByEntryId: row.reversed_by_entry_id
      ? String(row.reversed_by_entry_id)
      : undefined,
    reversalReason: row.reversal_reason ? String(row.reversal_reason) : undefined,
    validatedAt: row.validated_at ? String(row.validated_at) : undefined,
    validatedByMemberId: row.validated_by_member_id
      ? String(row.validated_by_member_id)
      : undefined,
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapAttachment(row: Record<string, unknown>): AccountingAttachment {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    entryId: String(row.entry_id),
    fileName: String(row.file_name),
    mimeType: String(row.mime_type ?? 'application/pdf'),
    fileSizeBytes: Number(row.file_size_bytes ?? 0),
    storageBucket: String(row.storage_bucket ?? 'accounting-receipts'),
    storagePath: String(row.storage_path),
    uploadedByMemberId: row.uploaded_by_member_id
      ? String(row.uploaded_by_member_id)
      : undefined,
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapReconciliation(row: Record<string, unknown>): AccountingReconciliation {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    entryId: String(row.entry_id),
    periodStart: String(row.period_start ?? '').slice(0, 10),
    periodEnd: String(row.period_end ?? '').slice(0, 10),
    statementReference: String(row.statement_reference ?? ''),
    note: String(row.note ?? ''),
    reconciledAt: String(row.reconciled_at ?? '').slice(0, 10),
    reconciledByMemberId: row.reconciled_by_member_id
      ? String(row.reconciled_by_member_id)
      : undefined,
  };
}

function sanitizeStorageFileName(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
}

export class SupabaseAccountingRepository implements IAccountingRepository {
  constructor(private readonly crmGateway: ICrmModuleGateway) {}

  async getSettings(organizationId: string): Promise<AccountingSettings> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('accounting_settings')
      .select('*')
      .eq('organization_id', organizationId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return mapSettings(organizationId, data as Record<string, unknown> | undefined);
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

    const db = requireSupabase();
    const { data, error } = await db
      .from('accounting_settings')
      .upsert({
        organization_id: organizationId,
        currency_code: currencyCode,
        tax_label: next.taxLabel.trim(),
        default_tax_rate_pct: defaultTaxRatePct,
        fiscal_year_start_month: fiscalYearStartMonth,
        fiscal_year_start_day: fiscalYearStartDay,
        entry_prefix: next.entryPrefix.trim() || 'ECR',
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapSettings(organizationId, data as Record<string, unknown>);
  }

  async listCategories(organizationId: string): Promise<AccountingCategory[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('accounting_categories')
      .select('*')
      .eq('organization_id', organizationId)
      .order('kind', { ascending: true })
      .order('code', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapCategory(r as Record<string, unknown>));
  }

  async createCategory(
    input: CreateAccountingCategoryInput
  ): Promise<AccountingCategory> {
    if (!input.code.trim() || !input.name.trim()) {
      throw new Error('Le code et le libellé de catégorie sont obligatoires.');
    }
    const db = requireSupabase();
    const { data, error } = await db
      .from('accounting_categories')
      .insert({
        organization_id: input.organizationId,
        code: input.code.trim().toUpperCase(),
        name: input.name.trim(),
        kind: input.kind,
        description: input.description.trim(),
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapCategory(data as Record<string, unknown>);
  }

  async toggleCategoryActive(
    organizationId: string,
    categoryId: string,
    isActive: boolean
  ): Promise<AccountingCategory> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('accounting_categories')
      .update({ is_active: isActive })
      .eq('organization_id', organizationId)
      .eq('id', categoryId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapCategory(data as Record<string, unknown>);
  }

  async listSuppliers(organizationId: string): Promise<AccountingSupplier[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('accounting_suppliers')
      .select('*')
      .eq('organization_id', organizationId)
      .order('name', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapSupplier(r as Record<string, unknown>));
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
            'Le contact CRM sélectionné doit être rattaché à l’entreprise fournisseur.'
          );
        }
      }
    }

    if (!resolvedName) {
      throw new Error('Le nom du fournisseur est obligatoire.');
    }

    const db = requireSupabase();
    const { data, error } = await db
      .from('accounting_suppliers')
      .insert({
        organization_id: input.organizationId,
        crm_company_id: input.crmCompanyId || null,
        crm_contact_id: input.crmContactId || null,
        name: resolvedName,
        tax_identifier: input.taxIdentifier.trim(),
        email: resolvedEmail,
        phone: resolvedPhone,
        city: resolvedCity,
        default_category_id: input.defaultCategoryId || null,
        notes: input.notes.trim(),
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapSupplier(data as Record<string, unknown>);
  }

  async listEntries(organizationId: string): Promise<AccountingEntry[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('accounting_entries')
      .select('*')
      .eq('organization_id', organizationId)
      .order('entry_date', { ascending: false })
      .order('entry_number', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapEntry(r as Record<string, unknown>));
  }

  async createEntry(input: CreateAccountingEntryInput): Promise<AccountingEntry> {
    if (!input.label.trim()) {
      throw new Error('Le libellé de l’écriture comptable est obligatoire.');
    }
    if (!input.categoryId) {
      throw new Error('Sélectionnez une catégorie comptable.');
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
    const db = requireSupabase();

    const { data: entryNumData, error: numErr } = await db.rpc(
      'generate_next_accounting_entry_number',
      {
        p_organization_id: input.organizationId,
        p_year: entryDate.slice(0, 4),
      }
    );
    if (numErr || !entryNumData) {
      throw new Error(numErr?.message ?? 'Erreur numérotation écriture.');
    }

    const status = input.status ?? 'Brouillon';
    const { data, error } = await db
      .from('accounting_entries')
      .insert({
        organization_id: input.organizationId,
        entry_number: String(entryNumData),
        entry_type: input.entryType,
        status,
        entry_date: entryDate,
        label: input.label.trim(),
        description: input.description.trim(),
        category_id: input.categoryId,
        supplier_id:
          input.entryType === 'Dépense' ? input.supplierId || null : null,
        crm_company_id: input.crmCompanyId || null,
        crm_individual_id: input.crmIndividualId || null,
        source_module: 'manual',
        payment_method: input.paymentMethod.trim() || 'Virement bancaire',
        reference: input.reference.trim(),
        currency_code: settings.currencyCode,
        amount_excl_tax: amounts.amountExclTax,
        tax_rate_pct: Math.max(0, Number(input.taxRatePct) || 0),
        tax_amount: amounts.taxAmount,
        amount_incl_tax: amounts.amountInclTax,
        is_reversal: false,
        validated_at: status === 'Validée' ? new Date().toISOString() : null,
        validated_by_member_id:
          status === 'Validée' ? input.validatedByMemberId ?? null : null,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapEntry(data as Record<string, unknown>);
  }

  async updateDraftEntry(
    input: UpdateDraftAccountingEntryInput
  ): Promise<AccountingEntry> {
    const db = requireSupabase();
    const { data: existingRow } = await db
      .from('accounting_entries')
      .select('status')
      .eq('organization_id', input.organizationId)
      .eq('id', input.entryId)
      .maybeSingle();

    if (!existingRow) {
      throw new Error('Écriture comptable introuvable dans cette organisation.');
    }
    if (existingRow.status !== 'Brouillon') {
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

    const { data, error } = await db
      .from('accounting_entries')
      .update({
        entry_type: input.entryType,
        entry_date: input.entryDate,
        label: input.label.trim(),
        description: input.description.trim(),
        category_id: input.categoryId,
        supplier_id:
          input.entryType === 'Dépense' ? input.supplierId || null : null,
        crm_company_id: input.crmCompanyId || null,
        crm_individual_id: input.crmIndividualId || null,
        payment_method: input.paymentMethod.trim() || 'Virement bancaire',
        reference: input.reference.trim(),
        amount_excl_tax: amounts.amountExclTax,
        tax_rate_pct: Math.max(0, Number(input.taxRatePct) || 0),
        tax_amount: amounts.taxAmount,
        amount_incl_tax: amounts.amountInclTax,
      })
      .eq('organization_id', input.organizationId)
      .eq('id', input.entryId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapEntry(data as Record<string, unknown>);
  }

  async validateEntry(
    organizationId: string,
    entryId: string,
    memberId?: string
  ): Promise<AccountingEntry> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('accounting_entries')
      .update({
        status: 'Validée',
        validated_at: new Date().toISOString(),
        validated_by_member_id: memberId ?? null,
      })
      .eq('organization_id', organizationId)
      .eq('id', entryId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapEntry(data as Record<string, unknown>);
  }

  async reverseEntry(params: {
    organizationId: string;
    entryId: string;
    reason: string;
    memberId?: string;
  }): Promise<{ original: AccountingEntry; reversal: AccountingEntry }> {
    const db = requireSupabase();
    const { data: revData, error } = await db.rpc('reverse_accounting_entry', {
      p_organization_id: params.organizationId,
      p_entry_id: params.entryId,
      p_reason: params.reason,
      p_member_id: params.memberId ?? null,
    });
    if (error || !revData) {
      throw new Error(
        error?.message ?? 'Impossible de contre-passer cette écriture.'
      );
    }

    const { data: origData, error: origErr } = await db
      .from('accounting_entries')
      .select('*')
      .eq('organization_id', params.organizationId)
      .eq('id', params.entryId)
      .single();
    if (origErr || !origData) {
      throw new Error(origErr?.message ?? 'Écriture originale introuvable.');
    }

    return {
      original: mapEntry(origData as Record<string, unknown>),
      reversal: mapEntry(revData as Record<string, unknown>),
    };
  }

  async onInvoicePaymentRecorded(
    event: InvoicePaymentRecordedEvent
  ): Promise<void> {
    // En mode Supabase, le trigger SQL `trg_manual_payment_to_accounting`
    // crée déjà la recette de façon atomique sur `INSERT INTO manual_payments`.
    // Cette méthode vérifie simplement la présence de l'écriture sans doublon.
    const db = requireSupabase();
    const { data } = await db
      .from('accounting_entries')
      .select('id')
      .eq('organization_id', event.organizationId)
      .eq('source_payment_id', event.paymentId)
      .maybeSingle();

    if (data) return;

    const categories = await this.listCategories(event.organizationId);
    const revCat = categories.find((c) => c.kind === 'Recette' && c.isActive);
    if (!revCat) return;

    const { data: entryNum } = await db.rpc(
      'generate_next_accounting_entry_number',
      {
        p_organization_id: event.organizationId,
        p_year: event.paidAt.slice(0, 4),
      }
    );
    if (!entryNum) return;

    await db.from('accounting_entries').upsert(
      {
        organization_id: event.organizationId,
        entry_number: String(entryNum),
        entry_type: 'Recette',
        status: 'Validée',
        entry_date: event.paidAt,
        label: `Paiement facture ${event.invoiceNumber} (${event.invoiceTitle})`,
        description:
          'Recette générée automatiquement depuis le module Ventes & Facturation.',
        category_id: revCat.id,
        crm_company_id: event.companyId ?? null,
        crm_individual_id: event.individualId ?? null,
        source_module: 'billing',
        source_invoice_id: event.invoiceId,
        source_payment_id: event.paymentId,
        payment_method: event.method,
        reference: event.reference,
        currency_code: event.currencyCode,
        amount_excl_tax: event.amountExclTax,
        tax_rate_pct: event.effectiveTaxRatePct,
        tax_amount: event.taxAmount,
        amount_incl_tax: event.amountInclTax,
        is_reversal: false,
        validated_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id,source_payment_id', ignoreDuplicates: true }
    );
  }

  async listAttachments(organizationId: string): Promise<AccountingAttachment[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('accounting_attachments')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapAttachment(r as Record<string, unknown>));
  }

  async addAttachment(
    input: UploadAccountingAttachmentInput
  ): Promise<AccountingAttachment> {
    const db = requireSupabase();
    const { data: entryRow } = await db
      .from('accounting_entries')
      .select('status')
      .eq('organization_id', input.organizationId)
      .eq('id', input.entryId)
      .maybeSingle();

    if (!entryRow) {
      throw new Error('Écriture introuvable dans cette organisation.');
    }
    if (entryRow.status !== 'Brouillon') {
      throw new Error(
        'Immutabilité comptable : impossible de modifier les pièces justificatives d’une écriture validée ou annulée.'
      );
    }

    const safeName = sanitizeStorageFileName(input.fileName || 'justificatif.pdf');
    const storagePath = `${input.organizationId}/${input.entryId}/${Date.now()}_${safeName}`;

    if (input.file) {
      const { error: upErr } = await db.storage
        .from('accounting-receipts')
        .upload(storagePath, input.file, {
          contentType: input.mimeType || 'application/pdf',
          upsert: false,
        });
      if (upErr) throw new Error(upErr.message);
    }

    const { data, error } = await db
      .from('accounting_attachments')
      .insert({
        organization_id: input.organizationId,
        entry_id: input.entryId,
        file_name: input.fileName,
        mime_type: input.mimeType || 'application/pdf',
        file_size_bytes: input.fileSizeBytes,
        storage_bucket: 'accounting-receipts',
        storage_path: storagePath,
        uploaded_by_member_id: input.uploadedByMemberId ?? null,
      })
      .select('*')
      .single();

    if (error) {
      if (input.file) {
        await db.storage.from('accounting-receipts').remove([storagePath]);
      }
      throw new Error(error.message);
    }

    return mapAttachment(data as Record<string, unknown>);
  }

  async deleteAttachment(
    organizationId: string,
    attachmentId: string
  ): Promise<void> {
    const db = requireSupabase();
    const { data: att } = await db
      .from('accounting_attachments')
      .select('storage_bucket, storage_path')
      .eq('organization_id', organizationId)
      .eq('id', attachmentId)
      .maybeSingle();

    const { error } = await db
      .from('accounting_attachments')
      .delete()
      .eq('organization_id', organizationId)
      .eq('id', attachmentId);
    if (error) throw new Error(error.message);

    if (att?.storage_path) {
      await db.storage
        .from(String(att.storage_bucket ?? 'accounting-receipts'))
        .remove([String(att.storage_path)]);
    }
  }

  async getAttachmentAccessUrl(
    organizationId: string,
    attachment: AccountingAttachment
  ): Promise<string | null> {
    if (attachment.organizationId !== organizationId) return null;
    const db = requireSupabase();
    const { data, error } = await db.storage
      .from(attachment.storageBucket || 'accounting-receipts')
      .createSignedUrl(attachment.storagePath, 60);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  }

  async listReconciliations(
    organizationId: string
  ): Promise<AccountingReconciliation[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('accounting_reconciliations')
      .select('*')
      .eq('organization_id', organizationId)
      .order('reconciled_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapReconciliation(r as Record<string, unknown>));
  }

  async reconcileEntry(
    input: ReconcileEntryInput
  ): Promise<AccountingReconciliation> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('accounting_reconciliations')
      .upsert(
        {
          organization_id: input.organizationId,
          entry_id: input.entryId,
          period_start: input.periodStart,
          period_end: input.periodEnd,
          statement_reference: input.statementReference.trim(),
          note: input.note.trim(),
          reconciled_at: new Date().toISOString().slice(0, 10),
          reconciled_by_member_id: input.reconciledByMemberId ?? null,
        },
        { onConflict: 'organization_id,entry_id' }
      )
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapReconciliation(data as Record<string, unknown>);
  }

  async unreconcileEntry(
    organizationId: string,
    entryId: string
  ): Promise<void> {
    const db = requireSupabase();
    const { error } = await db
      .from('accounting_reconciliations')
      .delete()
      .eq('organization_id', organizationId)
      .eq('entry_id', entryId);
    if (error) throw new Error(error.message);
  }

  async listAccountingAuditLogs(organizationId: string): Promise<AuditLogEntry[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('audit_logs')
      .select('*')
      .eq('organization_id', organizationId)
      .in('entity_type', [
        'accounting_entry',
        'accounting_settings',
        'accounting_reconciliation',
        'manual_payment',
      ])
      .order('created_at', { ascending: false })
      .limit(60);

    if (error) {
      if (error.code === '42501') return [];
      throw new Error(error.message);
    }

    return (data ?? []).map((row) => ({
      id: String(row.id),
      organizationId: String(row.organization_id),
      actorUserId: row.actor_user_id ? String(row.actor_user_id) : undefined,
      actorEmail: row.actor_email ? String(row.actor_email) : undefined,
      action: String(row.action),
      entityType: String(row.entity_type),
      entityId: row.entity_id ? String(row.entity_id) : undefined,
      metadata:
        row.metadata && typeof row.metadata === 'object'
          ? (row.metadata as Record<string, unknown>)
          : {},
      createdAt: String(row.created_at ?? ''),
    }));
  }
}
