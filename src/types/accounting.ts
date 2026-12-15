import { TenantScoped } from './crm';

export type AccountingEntryType = 'Recette' | 'Dépense';
export type AccountingEntryStatus = 'Brouillon' | 'Validée' | 'Annulée';
export type AccountingSourceModule = 'manual' | 'billing';

/**
 * Paramètres comptables configurables par organisation.
 * Aucune devise, aucun taux de taxe ni exercice d'un pays spécifique n'est imposé.
 */
export interface AccountingSettings extends TenantScoped {
  currencyCode: string;
  taxLabel: string;
  defaultTaxRatePct: number;
  fiscalYearStartMonth: number;
  fiscalYearStartDay: number;
  entryPrefix: string;
}

export interface AccountingCategory extends TenantScoped {
  id: string;
  code: string;
  name: string;
  kind: AccountingEntryType;
  description: string;
  isActive: boolean;
  createdAt: string;
}

export interface CreateAccountingCategoryInput {
  organizationId: string;
  code: string;
  name: string;
  kind: AccountingEntryType;
  description: string;
}

/**
 * Fournisseur relié au CRM (Entreprise & Contact associé) sans duplication des fiches CRM.
 */
export interface AccountingSupplier extends TenantScoped {
  id: string;
  crmCompanyId?: string;
  crmContactId?: string;
  name: string;
  taxIdentifier: string;
  email: string;
  phone: string;
  city: string;
  defaultCategoryId?: string;
  notes: string;
  isActive: boolean;
  createdAt: string;
}

export interface CreateAccountingSupplierInput {
  organizationId: string;
  crmCompanyId?: string;
  crmContactId?: string;
  name: string;
  taxIdentifier: string;
  email: string;
  phone: string;
  city: string;
  defaultCategoryId?: string;
  notes: string;
}

export interface AccountingAttachment extends TenantScoped {
  id: string;
  entryId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageBucket: string;
  storagePath: string;
  uploadedByMemberId?: string;
  /** URL locale temporaire pour aperçu immédiat en mode démonstration sans Supabase */
  localPreviewUrl?: string;
  createdAt: string;
}

export interface UploadAccountingAttachmentInput {
  organizationId: string;
  entryId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  file?: File;
  localPreviewUrl?: string;
  uploadedByMemberId?: string;
}

export interface AccountingEntry extends TenantScoped {
  id: string;
  entryNumber: string;
  entryType: AccountingEntryType;
  status: AccountingEntryStatus;
  entryDate: string;
  label: string;
  description: string;
  categoryId: string;
  supplierId?: string;
  crmCompanyId?: string;
  crmIndividualId?: string;
  sourceModule: AccountingSourceModule;
  sourceInvoiceId?: string;
  sourcePaymentId?: string;
  paymentMethod: string;
  reference: string;
  currencyCode: string;
  amountExclTax: number;
  taxRatePct: number;
  taxAmount: number;
  amountInclTax: number;
  isReversal: boolean;
  reversedEntryId?: string;
  reversedByEntryId?: string;
  reversalReason?: string;
  validatedAt?: string;
  validatedByMemberId?: string;
  createdAt: string;
}

export interface CreateAccountingEntryInput {
  organizationId: string;
  entryType: AccountingEntryType;
  status?: 'Brouillon' | 'Validée';
  entryDate: string;
  label: string;
  description: string;
  categoryId: string;
  supplierId?: string;
  crmCompanyId?: string;
  crmIndividualId?: string;
  paymentMethod: string;
  reference: string;
  amountExclTax: number;
  taxRatePct: number;
  validatedByMemberId?: string;
}

export interface UpdateDraftAccountingEntryInput {
  organizationId: string;
  entryId: string;
  entryType: AccountingEntryType;
  entryDate: string;
  label: string;
  description: string;
  categoryId: string;
  supplierId?: string;
  crmCompanyId?: string;
  crmIndividualId?: string;
  paymentMethod: string;
  reference: string;
  amountExclTax: number;
  taxRatePct: number;
}

export interface AccountingReconciliation extends TenantScoped {
  id: string;
  entryId: string;
  periodStart: string;
  periodEnd: string;
  statementReference: string;
  note: string;
  reconciledAt: string;
  reconciledByMemberId?: string;
}

export interface ReconcileEntryInput {
  organizationId: string;
  entryId: string;
  periodStart: string;
  periodEnd: string;
  statementReference: string;
  note: string;
  reconciledByMemberId?: string;
}

export interface FiscalPeriodRange {
  label: string;
  startDate: string;
  endDate: string;
}

export interface AccountingPeriodSummary {
  periodStart: string;
  periodEnd: string;
  currencyCode: string;
  validatedCount: number;
  draftCount: number;
  reversedCount: number;
  revenueExclTax: number;
  revenueTax: number;
  revenueInclTax: number;
  expenseExclTax: number;
  expenseTax: number;
  expenseInclTax: number;
  netResultExclTax: number;
  netTaxBalance: number;
  netCashflowInclTax: number;
  reconciledCount: number;
  unreconciledCount: number;
  reconciledNetInclTax: number;
  unreconciledNetInclTax: number;
}

export interface CashflowMonthRow {
  monthKey: string;
  monthLabel: string;
  revenueInclTax: number;
  expenseInclTax: number;
  netFlowInclTax: number;
  cumulativeBalanceInclTax: number;
}

export interface CategoryBreakdownRow {
  categoryId: string;
  code: string;
  name: string;
  entryCount: number;
  totalExclTax: number;
  totalTax: number;
  totalInclTax: number;
  sharePct: number;
}

export interface SupplierBreakdownRow {
  supplierId: string;
  name: string;
  crmLinked: boolean;
  entryCount: number;
  totalExclTax: number;
  totalInclTax: number;
}
