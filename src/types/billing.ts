import { InteractionScope, TenantScoped } from './crm';

/**
 * Paramètres de facturation configurables par organisation.
 * Aucune devise ni aucun taux de taxe n'est imposé par le système.
 */
export interface OrganizationBillingSettings extends TenantScoped {
  currencyCode: string;
  taxLabel: string;
  defaultTaxRatePct: number;
  paymentTermsDays: number;
  quotePrefix: string;
  invoicePrefix: string;
}

export type CatalogItemType = 'Produit' | 'Service';

export interface CatalogItem extends TenantScoped {
  id: string;
  sku: string;
  name: string;
  description: string;
  itemType: CatalogItemType;
  unitPriceExclTax: number;
  unitLabel: string;
  taxRatePct: number;
  isActive: boolean;
  createdAt: string;
}

export interface CreateCatalogItemInput {
  organizationId: string;
  sku: string;
  name: string;
  description: string;
  itemType: CatalogItemType;
  unitPriceExclTax: number;
  unitLabel: string;
  taxRatePct: number;
}

export interface BillingLineItem {
  id: string;
  catalogItemId?: string;
  description: string;
  quantity: number;
  unitPriceExclTax: number;
  discountPct: number;
  taxRatePct: number;
}

export interface LineCalculationResult {
  lineId: string;
  grossExclTax: number;
  discountAmount: number;
  subtotalExclTax: number;
  taxAmount: number;
  totalInclTax: number;
}

export interface TaxBreakdownEntry {
  ratePct: number;
  baseExclTax: number;
  taxAmount: number;
}

export interface DocumentTotalsResult {
  lineResults: LineCalculationResult[];
  subtotalExclTax: number;
  taxBreakdown: TaxBreakdownEntry[];
  totalTax: number;
  totalInclTax: number;
}

export type QuoteStatus = 'Brouillon' | 'Envoyé' | 'Accepté' | 'Refusé' | 'Converti';

export interface Quote extends TenantScoped {
  id: string;
  number: string;
  title: string;
  segment: InteractionScope;
  /** B2B : entreprise + contact associé CRM ; B2C : particulier seul CRM */
  companyId?: string;
  contactId?: string;
  individualId?: string;
  /** Opportunité CRM d'origine si le devis en est issu */
  opportunityId?: string;
  issueDate: string;
  validUntil: string;
  status: QuoteStatus;
  currencyCode: string;
  taxLabel: string;
  lines: BillingLineItem[];
  notes: string;
  convertedInvoiceId?: string;
  createdAt: string;
}

export interface CreateQuoteInput {
  organizationId: string;
  title: string;
  segment: InteractionScope;
  companyId?: string;
  contactId?: string;
  individualId?: string;
  opportunityId?: string;
  issueDate: string;
  validUntil: string;
  status?: QuoteStatus;
  lines: Array<Omit<BillingLineItem, 'id'>>;
  notes: string;
}

export type InvoiceStatus =
  | 'Brouillon'
  | 'Envoyée'
  | 'Partiellement payée'
  | 'Payée'
  | 'En retard';

export interface Invoice extends TenantScoped {
  id: string;
  number: string;
  title: string;
  segment: InteractionScope;
  companyId?: string;
  contactId?: string;
  individualId?: string;
  opportunityId?: string;
  sourceQuoteId?: string;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  currencyCode: string;
  taxLabel: string;
  lines: BillingLineItem[];
  notes: string;
  createdAt: string;
}

export interface CreateInvoiceInput {
  organizationId: string;
  title: string;
  segment: InteractionScope;
  companyId?: string;
  contactId?: string;
  individualId?: string;
  opportunityId?: string;
  issueDate: string;
  dueDate: string;
  status?: InvoiceStatus;
  lines: Array<Omit<BillingLineItem, 'id'>>;
  notes: string;
}

export type ManualPaymentMethod =
  | 'Virement bancaire'
  | 'Chèque'
  | 'Carte (saisie manuelle)'
  | 'Espèces'
  | 'Prélèvement';

export interface ManualPayment extends TenantScoped {
  id: string;
  invoiceId: string;
  amount: number;
  paidAt: string;
  method: ManualPaymentMethod;
  reference: string;
  note: string;
}

export interface RecordManualPaymentInput {
  organizationId: string;
  invoiceId: string;
  amount: number;
  paidAt: string;
  method: ManualPaymentMethod;
  reference: string;
  note: string;
}

export interface InvoiceFinancialSummary {
  totals: DocumentTotalsResult;
  amountPaid: number;
  balanceDue: number;
  effectiveStatus: InvoiceStatus;
}

export interface BillingOverviewMetrics {
  currencyCode: string;
  activeCatalogCount: number;
  quotesCount: number;
  openQuotesTotalInclTax: number;
  acceptedQuotesCount: number;
  invoicesCount: number;
  totalInvoicedInclTax: number;
  totalPaid: number;
  totalOutstanding: number;
  overdueCount: number;
  overdueAmount: number;
}
