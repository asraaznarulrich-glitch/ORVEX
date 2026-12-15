import {
  SAMPLE_BILLING_SETTINGS,
  SAMPLE_CATALOG_ITEMS,
  SAMPLE_INVOICES,
  SAMPLE_PAYMENTS,
  SAMPLE_QUOTES,
} from '../data/mockBillingData';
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
import { crmRepository } from './crmRepository';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import { SupabaseBillingRepository } from './supabaseBillingRepository';

/**
 * Contrat d'accès aux données du module Ventes & Facturation ORVEX.
 * Séparé de l'interface utilisateur et remplaçable par une implémentation Supabase.
 * Réutilise les clients (Entreprises, Contacts, Particuliers) et opportunités du CRM.
 */
export interface IBillingRepository {
  getBillingSettings(organizationId: string): Promise<OrganizationBillingSettings>;
  updateBillingSettings(
    organizationId: string,
    settings: OrganizationBillingSettings
  ): Promise<OrganizationBillingSettings>;

  listCatalogItems(organizationId: string): Promise<CatalogItem[]>;
  createCatalogItem(input: CreateCatalogItemInput): Promise<CatalogItem>;
  toggleCatalogItemActive(
    organizationId: string,
    catalogItemId: string,
    isActive: boolean
  ): Promise<CatalogItem>;

  listQuotes(organizationId: string): Promise<Quote[]>;
  createQuote(input: CreateQuoteInput): Promise<Quote>;
  createQuoteFromOpportunity(params: {
    organizationId: string;
    opportunityId: string;
    issueDate?: string;
    validUntil?: string;
    lines?: Array<Omit<BillingLineItem, 'id'>>;
    notes?: string;
  }): Promise<Quote>;
  updateQuoteStatus(
    organizationId: string,
    quoteId: string,
    status: QuoteStatus
  ): Promise<Quote>;
  convertQuoteToInvoice(params: {
    organizationId: string;
    quoteId: string;
    issueDate?: string;
    dueDate?: string;
    initialStatus?: 'Brouillon' | 'Envoyée';
  }): Promise<Invoice>;

  listInvoices(organizationId: string): Promise<Invoice[]>;
  createInvoice(input: CreateInvoiceInput): Promise<Invoice>;
  updateInvoiceStatus(
    organizationId: string,
    invoiceId: string,
    status: 'Brouillon' | 'Envoyée' | 'En retard'
  ): Promise<Invoice>;

  listPayments(organizationId: string): Promise<ManualPayment[]>;
  recordManualPayment(input: RecordManualPaymentInput): Promise<{
    payment: ManualPayment;
    invoice: Invoice;
  }>;
}

class LocalSampleBillingRepository implements IBillingRepository {
  private settings: OrganizationBillingSettings[] = [...SAMPLE_BILLING_SETTINGS];
  private catalog: CatalogItem[] = [...SAMPLE_CATALOG_ITEMS];
  private quotes: Quote[] = [...SAMPLE_QUOTES];
  private invoices: Invoice[] = [...SAMPLE_INVOICES];
  private payments: ManualPayment[] = [...SAMPLE_PAYMENTS];

  private addDaysIso(isoDate: string, days: number): string {
    const base = new Date(`${isoDate}T00:00:00Z`);
    if (Number.isNaN(base.getTime())) {
      return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    }
    base.setUTCDate(base.getUTCDate() + days);
    return base.toISOString().slice(0, 10);
  }

  private validateLines(rawLines: Array<Omit<BillingLineItem, 'id'>>): BillingLineItem[] {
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
        id: `bl_${Date.now()}_${idx}_${Math.floor(Math.random() * 1000)}`,
        catalogItemId: line.catalogItemId,
        description: line.description.trim(),
        quantity,
        unitPriceExclTax: roundCurrency(unitPriceExclTax),
        discountPct,
        taxRatePct,
      };
    });
  }

  /**
   * Réutilise strictement les clients du CRM sans les dupliquer,
   * en respectant la distinction B2B (entreprise + contact associé) / B2C (particulier seul).
   */
  private async validateCrmClientTarget(params: {
    organizationId: string;
    segment: InteractionScope;
    companyId?: string;
    contactId?: string;
    individualId?: string;
  }): Promise<void> {
    if (params.segment === 'B2B') {
      if (params.individualId) {
        throw new Error(
          'Erreur B2B : un document B2B ne peut pas cibler un particulier.'
        );
      }
      if (!params.companyId) {
        throw new Error(
          'Erreur B2B : sélectionnez une entreprise du CRM.'
        );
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
        const isLinked = companyContacts.some((cc) => cc.contact.id === params.contactId);
        if (!isLinked) {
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
        throw new Error(
          'Erreur B2C : sélectionnez un particulier du CRM.'
        );
      }
      const individual = await crmRepository.getIndividualById(
        params.organizationId,
        params.individualId
      );
      if (!individual) {
        throw new Error(
          'Erreur B2C : le particulier sélectionné est introuvable dans cette organisation.'
        );
      }
    }
  }

  private generateNextNumber(
    organizationId: string,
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
    const nextSeq = String(maxSeq + 1).padStart(3, '0');
    return `${pattern}${nextSeq}`;
  }

  async getBillingSettings(
    organizationId: string
  ): Promise<OrganizationBillingSettings> {
    const existing = this.settings.find((s) => s.organizationId === organizationId);
    if (existing) {
      return { ...existing };
    }
    const fallback: OrganizationBillingSettings = {
      organizationId,
      currencyCode: 'EUR',
      taxLabel: 'Taxe',
      defaultTaxRatePct: 0,
      paymentTermsDays: 30,
      quotePrefix: 'DEV',
      invoicePrefix: 'FAC',
    };
    this.settings = [...this.settings, fallback];
    return { ...fallback };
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

    const updated: OrganizationBillingSettings = {
      organizationId,
      currencyCode,
      taxLabel: next.taxLabel.trim(),
      defaultTaxRatePct,
      paymentTermsDays,
      quotePrefix: next.quotePrefix.trim() || 'DEV',
      invoicePrefix: next.invoicePrefix.trim() || 'FAC',
    };

    const exists = this.settings.some((s) => s.organizationId === organizationId);
    this.settings = exists
      ? this.settings.map((s) => (s.organizationId === organizationId ? updated : s))
      : [...this.settings, updated];
    return { ...updated };
  }

  async listCatalogItems(organizationId: string): Promise<CatalogItem[]> {
    return this.catalog
      .filter((item) => item.organizationId === organizationId)
      .map((item) => ({ ...item }));
  }

  async createCatalogItem(input: CreateCatalogItemInput): Promise<CatalogItem> {
    if (!input.name.trim()) {
      throw new Error('Le nom du produit ou service est obligatoire.');
    }
    if (!input.sku.trim()) {
      throw new Error('La référence (SKU) est obligatoire.');
    }
    const unitPriceExclTax = Number(input.unitPriceExclTax);
    const taxRatePct = Number(input.taxRatePct);
    if (!Number.isFinite(unitPriceExclTax) || unitPriceExclTax < 0) {
      throw new Error('Le prix unitaire HT doit être supérieur ou égal à 0.');
    }
    if (!Number.isFinite(taxRatePct) || taxRatePct < 0) {
      throw new Error('Le taux de taxe doit être supérieur ou égal à 0.');
    }

    const created: CatalogItem = {
      id: `cat_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      sku: input.sku.trim().toUpperCase(),
      name: input.name.trim(),
      description: input.description.trim(),
      itemType: input.itemType,
      unitPriceExclTax: roundCurrency(unitPriceExclTax),
      unitLabel: input.unitLabel.trim() || 'unité',
      taxRatePct,
      isActive: true,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    this.catalog = [created, ...this.catalog];
    return { ...created };
  }

  async toggleCatalogItemActive(
    organizationId: string,
    catalogItemId: string,
    isActive: boolean
  ): Promise<CatalogItem> {
    const existing = this.catalog.find(
      (c) => c.organizationId === organizationId && c.id === catalogItemId
    );
    if (!existing) {
      throw new Error('Article introuvable dans le catalogue de cette organisation.');
    }
    const updated: CatalogItem = { ...existing, isActive };
    this.catalog = this.catalog.map((c) => (c.id === catalogItemId ? updated : c));
    return { ...updated };
  }

  async listQuotes(organizationId: string): Promise<Quote[]> {
    return this.quotes
      .filter((q) => q.organizationId === organizationId)
      .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.number.localeCompare(a.number))
      .map((q) => ({ ...q, lines: q.lines.map((l) => ({ ...l })) }));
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

    if (input.opportunityId) {
      const opps = await crmRepository.listOpportunities(input.organizationId);
      const opp = opps.find((o) => o.id === input.opportunityId);
      if (!opp) {
        throw new Error(
          'L’opportunité CRM associée est introuvable dans cette organisation.'
        );
      }
    }

    const lines = this.validateLines(input.lines);
    const settings = await this.getBillingSettings(input.organizationId);
    const issueDate = input.issueDate || new Date().toISOString().slice(0, 10);
    const validUntil = input.validUntil || this.addDaysIso(issueDate, 30);
    const orgNumbers = this.quotes
      .filter((q) => q.organizationId === input.organizationId)
      .map((q) => q.number);
    const number = this.generateNextNumber(
      input.organizationId,
      settings.quotePrefix,
      orgNumbers,
      issueDate.slice(0, 4)
    );

    const created: Quote = {
      id: `quo_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      number,
      title: input.title.trim(),
      segment: input.segment,
      companyId: input.segment === 'B2B' ? input.companyId : undefined,
      contactId: input.segment === 'B2B' ? input.contactId : undefined,
      individualId: input.segment === 'B2C' ? input.individualId : undefined,
      opportunityId: input.opportunityId,
      issueDate,
      validUntil,
      status: input.status ?? 'Brouillon',
      currencyCode: settings.currencyCode,
      taxLabel: settings.taxLabel,
      lines,
      notes: input.notes.trim(),
      createdAt: new Date().toISOString().slice(0, 10),
    };

    this.quotes = [created, ...this.quotes];
    return { ...created, lines: created.lines.map((l) => ({ ...l })) };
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
    const existing = this.quotes.find(
      (q) => q.organizationId === organizationId && q.id === quoteId
    );
    if (!existing) {
      throw new Error('Devis introuvable dans cette organisation.');
    }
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
    const updated: Quote = { ...existing, status };
    this.quotes = this.quotes.map((q) => (q.id === quoteId ? updated : q));
    return { ...updated, lines: updated.lines.map((l) => ({ ...l })) };
  }

  async convertQuoteToInvoice(params: {
    organizationId: string;
    quoteId: string;
    issueDate?: string;
    dueDate?: string;
    initialStatus?: 'Brouillon' | 'Envoyée';
  }): Promise<Invoice> {
    const quote = this.quotes.find(
      (q) => q.organizationId === params.organizationId && q.id === params.quoteId
    );
    if (!quote) {
      throw new Error('Devis introuvable dans cette organisation.');
    }
    if (quote.status === 'Converti' || quote.convertedInvoiceId) {
      throw new Error('Ce devis a déjà été transformé en facture.');
    }
    if (quote.status !== 'Accepté') {
      throw new Error(
        `Transformation impossible : seul un devis au statut « Accepté » peut être converti en facture (statut actuel : « ${quote.status} »).`
      );
    }

    const settings = await this.getBillingSettings(params.organizationId);
    const issueDate = params.issueDate || new Date().toISOString().slice(0, 10);
    const dueDate =
      params.dueDate || this.addDaysIso(issueDate, settings.paymentTermsDays);
    const orgInvoiceNumbers = this.invoices
      .filter((i) => i.organizationId === params.organizationId)
      .map((i) => i.number);
    const number = this.generateNextNumber(
      params.organizationId,
      settings.invoicePrefix,
      orgInvoiceNumbers,
      issueDate.slice(0, 4)
    );

    const createdInvoice: Invoice = {
      id: `inv_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: params.organizationId,
      number,
      title: quote.title,
      segment: quote.segment,
      companyId: quote.companyId,
      contactId: quote.contactId,
      individualId: quote.individualId,
      opportunityId: quote.opportunityId,
      sourceQuoteId: quote.id,
      issueDate,
      dueDate,
      status: params.initialStatus ?? 'Brouillon',
      currencyCode: quote.currencyCode,
      taxLabel: quote.taxLabel,
      lines: quote.lines.map((l, idx) => ({
        ...l,
        id: `il_${Date.now()}_${idx}`,
      })),
      notes: quote.notes
        ? `${quote.notes} (Facture issue du devis ${quote.number})`
        : `Facture issue du devis ${quote.number}.`,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    this.invoices = [createdInvoice, ...this.invoices];
    this.quotes = this.quotes.map((q) =>
      q.id === quote.id
        ? { ...q, status: 'Converti', convertedInvoiceId: createdInvoice.id }
        : q
    );

    return {
      ...createdInvoice,
      lines: createdInvoice.lines.map((l) => ({ ...l })),
    };
  }

  async listInvoices(organizationId: string): Promise<Invoice[]> {
    return this.invoices
      .filter((inv) => inv.organizationId === organizationId)
      .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.number.localeCompare(a.number))
      .map((inv) => ({ ...inv, lines: inv.lines.map((l) => ({ ...l })) }));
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

    const lines = this.validateLines(input.lines);
    const settings = await this.getBillingSettings(input.organizationId);
    const issueDate = input.issueDate || new Date().toISOString().slice(0, 10);
    const dueDate =
      input.dueDate || this.addDaysIso(issueDate, settings.paymentTermsDays);
    const orgInvoiceNumbers = this.invoices
      .filter((i) => i.organizationId === input.organizationId)
      .map((i) => i.number);
    const number = this.generateNextNumber(
      input.organizationId,
      settings.invoicePrefix,
      orgInvoiceNumbers,
      issueDate.slice(0, 4)
    );

    const created: Invoice = {
      id: `inv_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      number,
      title: input.title.trim(),
      segment: input.segment,
      companyId: input.segment === 'B2B' ? input.companyId : undefined,
      contactId: input.segment === 'B2B' ? input.contactId : undefined,
      individualId: input.segment === 'B2C' ? input.individualId : undefined,
      opportunityId: input.opportunityId,
      issueDate,
      dueDate,
      status: input.status ?? 'Brouillon',
      currencyCode: settings.currencyCode,
      taxLabel: settings.taxLabel,
      lines,
      notes: input.notes.trim(),
      createdAt: new Date().toISOString().slice(0, 10),
    };

    this.invoices = [created, ...this.invoices];
    return { ...created, lines: created.lines.map((l) => ({ ...l })) };
  }

  async updateInvoiceStatus(
    organizationId: string,
    invoiceId: string,
    status: 'Brouillon' | 'Envoyée' | 'En retard'
  ): Promise<Invoice> {
    const existing = this.invoices.find(
      (i) => i.organizationId === organizationId && i.id === invoiceId
    );
    if (!existing) {
      throw new Error('Facture introuvable dans cette organisation.');
    }

    const summary = computeInvoiceFinancialSummary(existing, this.payments);
    if (summary.amountPaid > 0) {
      throw new Error(
        'Le statut d’une facture ayant déjà reçu un paiement est piloté automatiquement par les encaissements.'
      );
    }

    const updated: Invoice = { ...existing, status };
    this.invoices = this.invoices.map((i) => (i.id === invoiceId ? updated : i));
    return { ...updated, lines: updated.lines.map((l) => ({ ...l })) };
  }

  async listPayments(organizationId: string): Promise<ManualPayment[]> {
    return this.payments
      .filter((p) => p.organizationId === organizationId)
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt))
      .map((p) => ({ ...p }));
  }

  async recordManualPayment(input: RecordManualPaymentInput): Promise<{
    payment: ManualPayment;
    invoice: Invoice;
  }> {
    const invoice = this.invoices.find(
      (i) => i.organizationId === input.organizationId && i.id === input.invoiceId
    );
    if (!invoice) {
      throw new Error('Facture introuvable dans cette organisation.');
    }

    const currentSummary = computeInvoiceFinancialSummary(invoice, this.payments);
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

    const payment: ManualPayment = {
      id: `pay_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      invoiceId: invoice.id,
      amount,
      paidAt: input.paidAt || new Date().toISOString().slice(0, 10),
      method: input.method,
      reference: input.reference.trim(),
      note: input.note.trim(),
    };

    this.payments = [payment, ...this.payments];

    const newAmountPaid = roundCurrency(currentSummary.amountPaid + amount);
    const nextStatus: InvoiceStatus = resolveInvoiceStatus({
      storedStatus: invoice.status,
      totalInclTax: currentSummary.totals.totalInclTax,
      amountPaid: newAmountPaid,
      dueDate: invoice.dueDate,
    });

    const updatedInvoice: Invoice = {
      ...invoice,
      status: nextStatus,
    };
    this.invoices = this.invoices.map((i) => (i.id === invoice.id ? updatedInvoice : i));

    await emitInvoicePaymentRecorded({
      organizationId: input.organizationId,
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      invoiceTitle: invoice.title,
      paymentId: payment.id,
      companyId: invoice.companyId,
      individualId: invoice.individualId,
      paymentAmountInclTax: payment.amount,
      invoiceSubtotalExclTax: currentSummary.totals.subtotalExclTax,
      invoiceTotalInclTax: currentSummary.totals.totalInclTax,
      currencyCode: invoice.currencyCode,
      paidAt: payment.paidAt,
      method: payment.method,
      reference: payment.reference,
    });

    return {
      payment: { ...payment },
      invoice: { ...updatedInvoice, lines: updatedInvoice.lines.map((l) => ({ ...l })) },
    };
  }
}

/**
 * Instance unique exportée vers l'application.
 * Remplaçable par une implémentation Supabase sans modifier l'UI.
 */
export const billingRepository: IBillingRepository = isSupabaseConfigured
  ? new SupabaseBillingRepository()
  : new LocalSampleBillingRepository();
