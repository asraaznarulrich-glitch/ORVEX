/**
 * Types métier ORVEX CRM — Architecture multi-entreprise (multi-tenant).
 * Toutes les entités CRM portent un `organizationId` pour isoler les données
 * par organisation lors du branchement futur sur Supabase (RLS).
 */

export interface Organization {
  id: string;
  name: string;
  slug: string;
  sector: string;
  city: string;
}

export interface TenantScoped {
  organizationId: string;
}

export type CompanyStatus = 'Actif' | 'Prospect' | 'Partenaire' | 'En pause';

export interface Company extends TenantScoped {
  id: string;
  name: string;
  legalName: string;
  siret: string;
  industry: string;
  city: string;
  country: string;
  website: string;
  email: string;
  phone: string;
  annualRevenueEur: number;
  employeeCount: number;
  status: CompanyStatus;
  notes: string;
  createdAt: string;
}

export type IndividualSegment = 'Client' | 'Prospect' | 'VIP' | 'Ancien client';

export interface Individual extends TenantScoped {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  city: string;
  address: string;
  segment: IndividualSegment;
  notes: string;
  createdAt: string;
}

export type PreferredChannel = 'Email' | 'Téléphone' | 'Visio';

export interface Contact extends TenantScoped {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  linkedinHandle: string;
  preferredChannel: PreferredChannel;
  notes: string;
  createdAt: string;
}

/**
 * Relation N-N entre un contact et une entreprise, avec un rôle spécifique
 * dans chaque entreprise rattachée.
 */
export interface ContactCompanyLink extends TenantScoped {
  id: string;
  contactId: string;
  companyId: string;
  role: string;
  department: string;
  isPrimary: boolean;
  since: string;
}

export interface ContactAffiliationView {
  link: ContactCompanyLink;
  company: Company;
}

export interface CompanyContactView {
  link: ContactCompanyLink;
  contact: Contact;
}

/**
 * Règle des futures interactions ORVEX :
 * - B2B : entreprise (`companyId`) ET contact associé à cette entreprise (`contactId`)
 * - B2C : particulier seul (`individualId`)
 */
export type InteractionScope = 'B2B' | 'B2C';
export type InteractionChannel = 'Email' | 'Téléphone' | 'Réunion' | 'Note interne';

export type B2BInteractionTarget = {
  scope: 'B2B';
  companyId: string;
  contactId: string;
  individualId?: never;
};

export type B2CInteractionTarget = {
  scope: 'B2C';
  individualId: string;
  companyId?: never;
  contactId?: never;
};

export type CrmInteraction = TenantScoped & {
  id: string;
  channel: InteractionChannel;
  subject: string;
  summary: string;
  occurredAt: string;
  authorName: string;
} & (B2BInteractionTarget | B2CInteractionTarget);

export type CrmNavSection = 'overview' | 'companies' | 'individuals' | 'contacts';

export type RecordEntityType = 'company' | 'individual' | 'contact';

export interface OpenRecordTab {
  key: string;
  entityType: RecordEntityType;
  entityId: string;
  label: string;
  sublabel: string;
}

export interface CreateCompanyInput {
  organizationId: string;
  name: string;
  legalName: string;
  siret: string;
  industry: string;
  city: string;
  country: string;
  website: string;
  email: string;
  phone: string;
  annualRevenueEur: number;
  employeeCount: number;
  status: CompanyStatus;
  notes: string;
}

export interface CreateIndividualInput {
  organizationId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  city: string;
  address: string;
  segment: IndividualSegment;
  notes: string;
}

export interface CreateContactInput {
  organizationId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  linkedinHandle: string;
  preferredChannel: PreferredChannel;
  notes: string;
  initialCompanyLink?: {
    companyId: string;
    role: string;
    department: string;
    isPrimary: boolean;
  };
}

export interface CreateContactCompanyLinkInput {
  organizationId: string;
  contactId: string;
  companyId: string;
  role: string;
  department: string;
  isPrimary: boolean;
}

export type CreateInteractionInput = TenantScoped & {
  channel: InteractionChannel;
  subject: string;
  summary: string;
  occurredAt: string;
  authorName: string;
} & (B2BInteractionTarget | B2CInteractionTarget);
