import { requireSupabase } from '../lib/supabaseClient';
import {
  BillingLineItem,
  CatalogItem,
  CreateCatalogItemInput,
  CreateInvoiceInput,
  CreateQuoteInput,
  Invoice,
  InvoiceStatus,
  ManualPayment,
  OrganizationBillingSettings,
  Quote,
  QuoteStatus,
  RecordManualPaymentInput,
} from '../types/billing';
import { InteractionScope } from '../types/crm';
import {
  computeInvoiceFinancialSummary,
  resolveInvoiceStatus,
  roundCurrency,
} from './billingMath';
import { emitInvoicePaymentRecorded } from './accountingBridge';
import type { IBillingRepository } from './billingRepository';
import { crmRepository } from './crmRepository';

function mapSettings(
  organizationId: string,
  row?: Record<string, unknown>
): OrganizationBillingSettings {
  if (!row) {
    return {
      organizationId,
      currencyCode: 'EUR',
      taxLabel: 'Taxe',
      defaultTaxRatePct: 0,
      paymentTermsDays: 30,
      quotePrefix: 'DEV',
      invoicePrefix: 'FAC',
    };
  }
  return {
    organizationId: String(row.organization_id),
    currencyCode: String(row.currency_code ?? 'EUR'),
    taxLabel: String(row.tax_label ?? 'Taxe'),
    defaultTaxRatePct: Number(row.default_tax_rate_pct ?? 0),
    paymentTermsDays: Number(row.payment_terms_days ?? 30),
    quotePrefix: String(row.quote_prefix ?? 'DEV'),
    invoicePrefix: String(row.invoice_prefix ?? 'FAC'),
  };
}

function mapCatalogItem(row: Record<string, unknown>): CatalogItem {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    sku: String(row.sku),
    name: String(row.name),
    description: String(row.description ?? ''),
    itemType: row.item_type === 'Produit' ? 'Produit' : 'Service',
    unitPriceExclTax: Number(row.unit_price_excl_tax ?? 0),
    unitLabel: String(row.unit_label ?? 'unité'),
    taxRatePct: Number(row.tax_rate_pct ?? 0),
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapLine(row: Record<string, unknown>): BillingLineItem {
  return {
    id: String(row.id),
    catalogItemId: row.catalog_item_id ? String(row.catalog_item_id) : undefined,
    description: String(row.description),
    quantity: Number(row.quantity ?? 0),
    unitPriceExclTax: Number(row.unit_price_excl_tax ?? 0),
    discountPct: Number(row.discount_pct ?? 0),
    taxRatePct: Number(row.tax_rate_pct ?? 0),
  };
}

function mapQuote(
  row: Record<string, unknown>,
  lines: BillingLineItem[]
): Quote {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    number: String(row.number),
    title: String(row.title),
    segment: row.segment === 'B2B' ? 'B2B' : 'B2C',
    companyId: row.company_id ? String(row.company_id) : undefined,
    contactId: row.contact_id ? String(row.contact_id) : undefined,
    individualId: row.individual_id ? String(row.individual_id) : undefined,
    opportunityId: row.opportunity_id ? String(row.opportunity_id) : undefined,
    issueDate: String(row.issue_date ?? '').slice(0, 10),
    validUntil: String(row.valid_until ?? '').slice(0, 10),
    status: row.status as QuoteStatus,
    currencyCode: String(row.currency_code ?? 'EUR'),
    taxLabel: String(row.tax_label ?? 'Taxe'),
    lines,
    notes: String(row.notes ?? ''),
    convertedInvoiceId: row.converted_invoice_id
      ? String(row.converted_invoice_id)
      : undefined,
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapInvoice(
  row: Record<string, unknown>,
  lines: BillingLineItem[]
): Invoice {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    number: String(row.number),
    title: String(row.title),
    segment: row.segment === 'B2B' ? 'B2B' : 'B2C',
    companyId: row.company_id ? String(row.company_id) : undefined,
    contactId: row.contact_id ? String(row.contact_id) : undefined,
    individualId: row.individual_id ? String(row.individual_id) : undefined,
    opportunityId: row.opportunity_id ? String(row.opportunity_id) : undefined,
    sourceQuoteId: row.source_quote_id ? String(row.source_quote_id) : undefined,
    issueDate: String(row.issue_date ?? '').slice(0, 10),
    dueDate: String(row.due_date ?? '').slice(0, 10),
    status: row.status as InvoiceStatus,
    currencyCode: String(row.currency_code ?? 'EUR'),
    taxLabel: String(row.tax_label ?? 'Taxe'),
    lines,
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapPayment(row: Record<string, unknown>): ManualPayment {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    invoiceId: String(row.invoice_id),
    amount: Number(row.amount ?? 0),
    paidAt: String(row.paid_at ?? '').slice(0, 10),
    method: row.method as ManualPayment['method'],
    reference: String(row.reference ?? ''),
    note: String(row.note ?? ''),
  };
}

export class SupabaseBillingRepository implements IBillingRepository {
  private addDaysIso(isoDate: string, days: number): string {
    const base = new Date(`${isoDate}T00:00:00Z`);
    if (Number.isNaN(base.getTime())) {
      return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    }
    base.setUTCDate(base.getUTCDate() + days);
    return base.toISOString().slice(0, 10);
  }

  private validateLines(
    rawLines: Array<Omit<BillingLineItem, 'id'>>
  ): Array<Omit<BillingLineItem, 'id'>> {
    if (!rawLines || rawLines.length === 0) {
      throw new Error('Ajoutez au moins une ligne produit ou service au document.');
    }
    return rawLines.map((line, idx) => {
      if (!line.description.trim()) {
        throw new Error(`Ligne ${idx + 1} : le libellé est obligatoire.`);
      }
      const quantity = Number(line.quantity);
      const unitPriceExclTax = Number(line.unitPriceExclTax);
      const discountPct = Number(line.discountPct ?? 0);
      const taxRatePct = Number(line.taxRatePct ?? 0);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new Error(`Ligne ${idx + 1} : la quantité doit être supérieure à zéro.`);
      }
      if (!Number.isFinite(unitPriceExclTax) || unitPriceExclTax < 0) {
        throw new Error(`Ligne ${idx + 1} : le prix unitaire HT ne peut pas être négatif.`);
      }
      if (!Number.isFinite(discountPct) || discountPct < 0 || discountPct > 100) {
        throw new Error(`Ligne ${idx + 1} : la remise doit être comprise entre 0 et 100 %.`);
      }
      if (!Number.isFinite(taxRatePct) || taxRatePct < 0) {
        throw new Error(`Ligne ${idx + 1} : le taux de taxe ne peut pas être négatif.`);
      }
      return {
        catalogItemId: line.catalogItemId,
        description: line.description.trim(),
        quantity,
        unitPriceExclTax: roundCurrency(unitPriceExclTax),
        discountPct,
        taxRatePct,
      };
    });
  }

  private async validateCrmClientTarget(params: {
    organizationId: string;
    segment: InteractionScope;
    companyId?: string;
    contactId?: string;
    individualId?: string;
  }): Promise<void> {
    if (params.segment === 'B2B') {
      if (params.individualId) {
        throw new Error('Erreur B2B : un document B2B ne peut pas cibler un particulier.');
      }
      if (!params.companyId) {
        throw new Error('Erreur B2B : sélectionnez une entreprise du CRM.');
      }
      const company = await crmRepository.getCompanyById(
        params.organizationId,
        params.companyId
      );
      if (!company) {
        throw new Error(
          'Erreur B2B : l’entreprise sélectionnée est introuvable dans cette organisation.'
        );
      }
      if (params.contactId) {
        const companyContacts = await crmRepository.listContactsForCompany(
          params.organizationId,
          params.companyId
        );
        if (!companyContacts.some((cc) => cc.contact.id === params.contactId)) {
          throw new Error(
            'Erreur B2B : le contact sélectionné doit être associé à cette entreprise dans le CRM.'
          );
        }
      }
    } else {
      if (params.companyId || params.contactId) {
        throw new Error(
          'Erreur B2C : un document B2C concerne un particulier seul, sans entreprise ni contact B2B.'
        );
      }
      if (!params.individualId) {
        throw new Error('Erreur B2C : sélectionnez un particulier du CRM.');
      }
      const ind = await crmRepository.getIndividualById(
        params.organizationId,
        params.individualId
      );
      if (!ind) {
        throw new Error(
          'Erreur B2C : le particulier sélectionné est introuvable dans cette organisation.'
        );
      }
    }
  }

  private generateNextNumber(
    prefix: string,
    existingNumbers: string[],
    year: string
  ): string {
    const pattern = `${prefix}-${year}-`;
    const maxSeq = existingNumbers
      .filter((num) => num.startsWith(pattern))
      .reduce((max, num) => {
        const tail = Number(num.slice(pattern.length));
        return Number.isFinite(tail) ? Math.max(max, tail) : max;
      }, 0);
    return `${pattern}${String(maxSeq + 1).padStart(3, '0')}`;
  }

  async getBillingSettings(
    organizationId: string
  ): Promise<OrganizationBillingSettings> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('organization_billing_settings')
      .select('*')
      .eq('organization_id', organizationId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return mapSettings(
      organizationId,
      data ? (data as Record<string, unknown>) : undefined
    );
  }

  async updateBillingSettings(
    organizationId: string,
    next: OrganizationBillingSettings
  ): Promise<OrganizationBillingSettings> {
    const currencyCode = next.currencyCode.trim().toUpperCase();
    if (!currencyCode || currencyCode.length < 3) {
      throw new Error('Indiquez un code devise valide (ex. EUR, CHF, CAD, USD).');
    }
    if (!next.taxLabel.trim()) {
      throw new Error('Le libellé de taxe est obligatoire (ex. TVA, TPS, Taxe).');
    }
    const defaultTaxRatePct = Number(next.defaultTaxRatePct);
    if (!Number.isFinite(defaultTaxRatePct) || defaultTaxRatePct < 0) {
      throw new Error('Le taux de taxe par défaut doit être supérieur ou égal à 0.');
    }
    const paymentTermsDays = Math.max(0, Math.round(Number(next.paymentTermsDays) || 0));

    const db = requireSupabase();
    const { data, error } = await db
      .from('organization_billing_settings')
      .upsert(
        {
          organization_id: organizationId,
          currency_code: currencyCode,
          tax_label: next.taxLabel.trim(),
          default_tax_rate_pct: defaultTaxRatePct,
          payment_terms_days: paymentTermsDays,
          quote_prefix: next.quotePrefix.trim() || 'DEV',
          invoice_prefix: next.invoicePrefix.trim() || 'FAC',
        },
        { onConflict: 'organization_id' }
      )
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapSettings(organizationId, data as Record<string, unknown>);
  }

  async listCatalogItems(organizationId: string): Promise<CatalogItem[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('catalog_items')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapCatalogItem(r as Record<string, unknown>));
  }

  async createCatalogItem(input: CreateCatalogItemInput): Promise<CatalogItem> {
    if (!input.name.trim()) {
      throw new Error('Le nom du produit ou service est obligatoire.');
    }
    if (!input.sku.trim()) {
      throw new Error('La référence (SKU) est obligatoire.');
    }
    const db = requireSupabase();
    const { data, error } = await db
      .from('catalog_items')
      .insert({
        organization_id: input.organizationId,
        sku: input.sku.trim().toUpperCase(),
        name: input.name.trim(),
        description: input.description.trim(),
        item_type: input.itemType,
        unit_price_excl_tax: roundCurrency(Number(input.unitPriceExclTax)),
        unit_label: input.unitLabel.trim() || 'unité',
        tax_rate_pct: Number(input.taxRatePct) || 0,
        is_active: true,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapCatalogItem(data as Record<string, unknown>);
  }

  async toggleCatalogItemActive(
    organizationId: string,
    catalogItemId: string,
    isActive: boolean
  ): Promise<CatalogItem> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('catalog_items')
      .update({ is_active: isActive })
      .eq('organization_id', organizationId)
      .eq('id', catalogItemId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapCatalogItem(data as Record<string, unknown>);
  }

  async listQuotes(organizationId: string): Promise<Quote[]> {
    const db = requireSupabase();
    const [{ data: quoteRows, error: qErr }, { data: lineRows, error: lErr }] =
      await Promise.all([
        db
          .from('quotes')
          .select('*')
          .eq('organization_id', organizationId)
          .order('issue_date', { ascending: false }),
        db
          .from('quote_lines')
          .select('*')
          .eq('organization_id', organizationId)
          .order('line_order', { ascending: true }),
      ]);
    if (qErr) throw new Error(qErr.message);
    if (lErr) throw new Error(lErr.message);

    const linesByQuote = new Map<string, BillingLineItem[]>();
    for (const row of lineRows ?? []) {
      const r = row as Record<string, unknown>;
      const qId = String(r.quote_id);
      const list = linesByQuote.get(qId) ?? [];
      list.push(mapLine(r));
      linesByQuote.set(qId, list);
    }

    return (quoteRows ?? []).map((row) => {
      const r = row as Record<string, unknown>;
      return mapQuote(r, linesByQuote.get(String(r.id)) ?? []);
    });
  }

  async createQuote(input: CreateQuoteInput): Promise<Quote> {
    if (!input.title.trim()) {
      throw new Error('L’intitulé du devis est obligatoire.');
    }
    await this.validateCrmClientTarget({
      organizationId: input.organizationId,
      segment: input.segment,
      companyId: input.companyId,
      contactId: input.contactId,
      individualId: input.individualId,
    });
    const cleanLines = this.validateLines(input.lines);
    const [settings, existingQuotes] = await Promise.all([
      this.getBillingSettings(input.organizationId),
      this.listQuotes(input.organizationId),
    ]);
    const issueDate = input.issueDate || new Date().toISOString().slice(0, 10);
    const validUntil = input.validUntil || this.addDaysIso(issueDate, 30);
    const number = this.generateNextNumber(
      settings.quotePrefix,
      existingQuotes.map((q) => q.number),
      issueDate.slice(0, 4)
    );

    const db = requireSupabase();
    const { data: quoteRow, error: qErr } = await db
      .from('quotes')
      .insert({
        organization_id: input.organizationId,
        number,
        title: input.title.trim(),
        segment: input.segment,
        company_id: input.segment === 'B2B' ? input.companyId ?? null : null,
        contact_id: input.segment === 'B2B' ? input.contactId ?? null : null,
        individual_id: input.segment === 'B2C' ? input.individualId ?? null : null,
        opportunity_id: input.opportunityId ?? null,
        issue_date: issueDate,
        valid_until: validUntil,
        status: input.status ?? 'Brouillon',
        currency_code: settings.currencyCode,
        tax_label: settings.taxLabel,
        notes: input.notes.trim(),
      })
      .select('*')
      .single();
    if (qErr || !quoteRow) throw new Error(qErr?.message ?? 'Erreur création devis.');

    const quoteId = String((quoteRow as Record<string, unknown>).id);
    const { data: insertedLines, error: lErr } = await db
      .from('quote_lines')
      .insert(
        cleanLines.map((l, idx) => ({
          organization_id: input.organizationId,
          quote_id: quoteId,
          catalog_item_id: l.catalogItemId ?? null,
          description: l.description,
          quantity: l.quantity,
          unit_price_excl_tax: l.unitPriceExclTax,
          discount_pct: l.discountPct,
          tax_rate_pct: l.taxRatePct,
          line_order: idx,
        }))
      )
      .select('*');
    if (lErr) throw new Error(lErr.message);

    return mapQuote(
      quoteRow as Record<string, unknown>,
      (insertedLines ?? []).map((r) => mapLine(r as Record<string, unknown>))
    );
  }

  async createQuoteFromOpportunity(params: {
    organizationId: string;
    opportunityId: string;
    issueDate?: string;
    validUntil?: string;
    lines?: Array<Omit<BillingLineItem, 'id'>>;
    notes?: string;
  }): Promise<Quote> {
    const opps = await crmRepository.listOpportunities(params.organizationId);
    const opp = opps.find((o) => o.id === params.opportunityId);
    if (!opp) {
      throw new Error(
        'Opportunité introuvable dans cette organisation pour créer un devis.'
      );
    }
    const settings = await this.getBillingSettings(params.organizationId);
    const issueDate = params.issueDate || new Date().toISOString().slice(0, 10);
    const validUntil = params.validUntil || this.addDaysIso(issueDate, 30);
    const defaultLines: Array<Omit<BillingLineItem, 'id'>> =
      params.lines && params.lines.length > 0
        ? params.lines
        : [
            {
              description: opp.title,
              quantity: 1,
              unitPriceExclTax: roundCurrency(opp.amountEur),
              discountPct: 0,
              taxRatePct: settings.defaultTaxRatePct,
            },
          ];

    return this.createQuote({
      organizationId: params.organizationId,
      title: opp.title,
      segment: opp.segment,
      companyId: opp.segment === 'B2B' ? opp.companyId : undefined,
      contactId: opp.segment === 'B2B' ? opp.contactId : undefined,
      individualId: opp.segment === 'B2C' ? opp.individualId : undefined,
      opportunityId: opp.id,
      issueDate,
      validUntil,
      status: 'Brouillon',
      lines: defaultLines,
      notes: params.notes ?? `Devis généré depuis l’opportunité CRM « ${opp.title} ».`,
    });
  }

  async updateQuoteStatus(
    organizationId: string,
    quoteId: string,
    status: QuoteStatus
  ): Promise<Quote> {
    const existingList = await this.listQuotes(organizationId);
    const existing = existingList.find((q) => q.id === quoteId);
    if (!existing) throw new Error('Devis introuvable dans cette organisation.');
    if (existing.status === 'Converti' && status !== 'Converti') {
      throw new Error(
        'Ce devis a déjà été transformé en facture et ne peut plus changer de statut.'
      );
    }
    if (status === 'Converti' && !existing.convertedInvoiceId) {
      throw new Error(
        'Utilisez la transformation en facture pour passer un devis au statut Converti.'
      );
    }
    const db = requireSupabase();
    const { data, error } = await db
      .from('quotes')
      .update({ status })
      .eq('organization_id', organizationId)
      .eq('id', quoteId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapQuote(data as Record<string, unknown>, existing.lines);
  }

  async convertQuoteToInvoice(params: {
    organizationId: string;
    quoteId: string;
    issueDate?: string;
    dueDate?: string;
    initialStatus?: 'Brouillon' | 'Envoyée';
  }): Promise<Invoice> {
    const existingQuotes = await this.listQuotes(params.organizationId);
    const quote = existingQuotes.find((q) => q.id === params.quoteId);
    if (!quote) throw new Error('Devis introuvable dans cette organisation.');
    if (quote.status === 'Converti' || quote.convertedInvoiceId) {
      throw new Error('Ce devis a déjà été transformé en facture.');
    }
    if (quote.status !== 'Accepté') {
      throw new Error(
        `Transformation impossible : seul un devis au statut « Accepté » peut être converti en facture (statut actuel : « ${quote.status} »).`
      );
    }

    const [settings, existingInvoices] = await Promise.all([
      this.getBillingSettings(params.organizationId),
      this.listInvoices(params.organizationId),
    ]);
    const issueDate = params.issueDate || new Date().toISOString().slice(0, 10);
    const dueDate =
      params.dueDate || this.addDaysIso(issueDate, settings.paymentTermsDays);
    const number = this.generateNextNumber(
      settings.invoicePrefix,
      existingInvoices.map((i) => i.number),
      issueDate.slice(0, 4)
    );

    const db = requireSupabase();
    const { data: invRow, error: iErr } = await db
      .from('invoices')
      .insert({
        organization_id: params.organizationId,
        number,
        title: quote.title,
        segment: quote.segment,
        company_id: quote.companyId ?? null,
        contact_id: quote.contactId ?? null,
        individual_id: quote.individualId ?? null,
        opportunity_id: quote.opportunityId ?? null,
        source_quote_id: quote.id,
        issue_date: issueDate,
        due_date: dueDate,
        status: params.initialStatus ?? 'Brouillon',
        currency_code: quote.currencyCode,
        tax_label: quote.taxLabel,
        notes: quote.notes
          ? `${quote.notes} (Facture issue du devis ${quote.number})`
          : `Facture issue du devis ${quote.number}.`,
      })
      .select('*')
      .single();
    if (iErr || !invRow) throw new Error(iErr?.message ?? 'Erreur conversion devis.');

    const invoiceId = String((invRow as Record<string, unknown>).id);
    const { data: insertedLines, error: lErr } = await db
      .from('invoice_lines')
      .insert(
        quote.lines.map((l, idx) => ({
          organization_id: params.organizationId,
          invoice_id: invoiceId,
          catalog_item_id: l.catalogItemId ?? null,
          description: l.description,
          quantity: l.quantity,
          unit_price_excl_tax: l.unitPriceExclTax,
          discount_pct: l.discountPct,
          tax_rate_pct: l.taxRatePct,
          line_order: idx,
        }))
      )
      .select('*');
    if (lErr) throw new Error(lErr.message);

    const { error: uErr } = await db
      .from('quotes')
      .update({ status: 'Converti', converted_invoice_id: invoiceId })
      .eq('organization_id', params.organizationId)
      .eq('id', quote.id);
    if (uErr) throw new Error(uErr.message);

    return mapInvoice(
      invRow as Record<string, unknown>,
      (insertedLines ?? []).map((r) => mapLine(r as Record<string, unknown>))
    );
  }

  async listInvoices(organizationId: string): Promise<Invoice[]> {
    const db = requireSupabase();
    const [{ data: invRows, error: iErr }, { data: lineRows, error: lErr }] =
      await Promise.all([
        db
          .from('invoices')
          .select('*')
          .eq('organization_id', organizationId)
          .order('issue_date', { ascending: false }),
        db
          .from('invoice_lines')
          .select('*')
          .eq('organization_id', organizationId)
          .order('line_order', { ascending: true }),
      ]);
    if (iErr) throw new Error(iErr.message);
    if (lErr) throw new Error(lErr.message);

    const linesByInvoice = new Map<string, BillingLineItem[]>();
    for (const row of lineRows ?? []) {
      const r = row as Record<string, unknown>;
      const iId = String(r.invoice_id);
      const list = linesByInvoice.get(iId) ?? [];
      list.push(mapLine(r));
      linesByInvoice.set(iId, list);
    }

    return (invRows ?? []).map((row) => {
      const r = row as Record<string, unknown>;
      return mapInvoice(r, linesByInvoice.get(String(r.id)) ?? []);
    });
  }

  async createInvoice(input: CreateInvoiceInput): Promise<Invoice> {
    if (!input.title.trim()) {
      throw new Error('L’intitulé de la facture est obligatoire.');
    }
    await this.validateCrmClientTarget({
      organizationId: input.organizationId,
      segment: input.segment,
      companyId: input.companyId,
      contactId: input.contactId,
      individualId: input.individualId,
    });
    const cleanLines = this.validateLines(input.lines);
    const [settings, existingInvoices] = await Promise.all([
      this.getBillingSettings(input.organizationId),
      this.listInvoices(input.organizationId),
    ]);
    const issueDate = input.issueDate || new Date().toISOString().slice(0, 10);
    const dueDate =
      input.dueDate || this.addDaysIso(issueDate, settings.paymentTermsDays);
    const number = this.generateNextNumber(
      settings.invoicePrefix,
      existingInvoices.map((i) => i.number),
      issueDate.slice(0, 4)
    );

    const db = requireSupabase();
    const { data: invRow, error: iErr } = await db
      .from('invoices')
      .insert({
        organization_id: input.organizationId,
        number,
        title: input.title.trim(),
        segment: input.segment,
        company_id: input.segment === 'B2B' ? input.companyId ?? null : null,
        contact_id: input.segment === 'B2B' ? input.contactId ?? null : null,
        individual_id: input.segment === 'B2C' ? input.individualId ?? null : null,
        opportunity_id: input.opportunityId ?? null,
        issue_date: issueDate,
        due_date: dueDate,
        status: input.status ?? 'Brouillon',
        currency_code: settings.currencyCode,
        tax_label: settings.taxLabel,
        notes: input.notes.trim(),
      })
      .select('*')
      .single();
    if (iErr || !invRow) throw new Error(iErr?.message ?? 'Erreur création facture.');

    const invoiceId = String((invRow as Record<string, unknown>).id);
    const { data: insertedLines, error: lErr } = await db
      .from('invoice_lines')
      .insert(
        cleanLines.map((l, idx) => ({
          organization_id: input.organizationId,
          invoice_id: invoiceId,
          catalog_item_id: l.catalogItemId ?? null,
          description: l.description,
          quantity: l.quantity,
          unit_price_excl_tax: l.unitPriceExclTax,
          discount_pct: l.discountPct,
          tax_rate_pct: l.taxRatePct,
          line_order: idx,
        }))
      )
      .select('*');
    if (lErr) throw new Error(lErr.message);

    return mapInvoice(
      invRow as Record<string, unknown>,
      (insertedLines ?? []).map((r) => mapLine(r as Record<string, unknown>))
    );
  }

  async updateInvoiceStatus(
    organizationId: string,
    invoiceId: string,
    status: 'Brouillon' | 'Envoyée' | 'En retard'
  ): Promise<Invoice> {
    const [invoices, payments] = await Promise.all([
      this.listInvoices(organizationId),
      this.listPayments(organizationId),
    ]);
    const existing = invoices.find((i) => i.id === invoiceId);
    if (!existing) throw new Error('Facture introuvable dans cette organisation.');

    const summary = computeInvoiceFinancialSummary(existing, payments);
    if (summary.amountPaid > 0) {
      throw new Error(
        'Le statut d’une facture ayant déjà reçu un paiement est piloté automatiquement par les encaissements.'
      );
    }

    const db = requireSupabase();
    const { data, error } = await db
      .from('invoices')
      .update({ status })
      .eq('organization_id', organizationId)
      .eq('id', invoiceId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapInvoice(data as Record<string, unknown>, existing.lines);
  }

  async listPayments(organizationId: string): Promise<ManualPayment[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('manual_payments')
      .select('*')
      .eq('organization_id', organizationId)
      .order('paid_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapPayment(r as Record<string, unknown>));
  }

  async recordManualPayment(input: RecordManualPaymentInput): Promise<{
    payment: ManualPayment;
    invoice: Invoice;
  }> {
    const [invoices, payments] = await Promise.all([
      this.listInvoices(input.organizationId),
      this.listPayments(input.organizationId),
    ]);
    const invoice = invoices.find((i) => i.id === input.invoiceId);
    if (!invoice) throw new Error('Facture introuvable dans cette organisation.');

    const currentSummary = computeInvoiceFinancialSummary(invoice, payments);
    if (currentSummary.effectiveStatus === 'Brouillon') {
      throw new Error(
        'Impossible d’enregistrer un paiement sur une facture au statut « Brouillon ». Marquez d’abord la facture comme envoyée.'
      );
    }
    if (currentSummary.effectiveStatus === 'Payée' || currentSummary.balanceDue <= 0) {
      throw new Error('Cette facture est déjà intégralement payée.');
    }

    const amount = roundCurrency(Number(input.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Le montant du paiement doit être strictement supérieur à 0.');
    }
    if (amount > currentSummary.balanceDue) {
      throw new Error(
        `Le montant saisi (${amount.toFixed(2)} ${invoice.currencyCode}) dépasse le solde restant dû (${currentSummary.balanceDue.toFixed(2)} ${invoice.currencyCode}).`
      );
    }

    const db = requireSupabase();
    const { data: payRow, error: pErr } = await db
      .from('manual_payments')
      .insert({
        organization_id: input.organizationId,
        invoice_id: invoice.id,
        amount,
        paid_at: input.paidAt || new Date().toISOString().slice(0, 10),
        method: input.method,
        reference: input.reference.trim(),
        note: input.note.trim(),
      })
      .select('*')
      .single();
    if (pErr || !payRow) throw new Error(pErr?.message ?? 'Erreur paiement.');

    const newAmountPaid = roundCurrency(currentSummary.amountPaid + amount);
    const nextStatus: InvoiceStatus = resolveInvoiceStatus({
      storedStatus: invoice.status,
      totalInclTax: currentSummary.totals.totalInclTax,
      amountPaid: newAmountPaid,
      dueDate: invoice.dueDate,
    });

    const { data: invRow, error: iErr } = await db
      .from('invoices')
      .update({ status: nextStatus })
      .eq('organization_id', input.organizationId)
      .eq('id', invoice.id)
      .select('*')
      .single();
    if (iErr || !invRow) throw new Error(iErr?.message ?? 'Erreur mise à jour facture.');

    const mappedPayment = mapPayment(payRow as Record<string, unknown>);
    const mappedInvoice = mapInvoice(invRow as Record<string, unknown>, invoice.lines);

    await emitInvoicePaymentRecorded({
      organizationId: input.organizationId,
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      invoiceTitle: invoice.title,
      paymentId: mappedPayment.id,
      companyId: invoice.companyId,
      individualId: invoice.individualId,
      paymentAmountInclTax: mappedPayment.amount,
      invoiceSubtotalExclTax: currentSummary.totals.subtotalExclTax,
      invoiceTotalInclTax: currentSummary.totals.totalInclTax,
      currencyCode: invoice.currencyCode,
      paidAt: mappedPayment.paidAt,
      method: mappedPayment.method,
      reference: mappedPayment.reference,
    });

    return {
      payment: mappedPayment,
      invoice: mappedInvoice,
    };
  }
}
