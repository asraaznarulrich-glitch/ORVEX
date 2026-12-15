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

export type CrmNavSection =
  | 'overview'
  | 'companies'
  | 'individuals'
  | 'contacts'
  | 'pipeline'
  | 'interactions'
  | 'tasks'
  | 'projects'
  | 'billing'
  | 'accounting'
  | 'admin'
  | 'status';

export type RecordEntityType = 'company' | 'individual' | 'contact';

export interface OpenRecordTab {
  key: string;
  entityType: RecordEntityType;
  entityId: string;
  label: string;
  sublabel: string;
}

export type CrmUserRole = 'Admin' | 'Utilisateur';

export interface TeamMember extends TenantScoped {
  id: string;
  userId?: string;
  name: string;
  role: string;
  email: string;
  /** Rôle CRM : Admin (configuration générale) ou Utilisateur (vues privées) */
  crmRole: CrmUserRole;
}

export type LeadStatus = 'Nouveau' | 'Contacté' | 'Qualifié' | 'Disqualifié';

export interface Lead extends TenantScoped {
  id: string;
  title: string;
  source: string;
  segment: InteractionScope;
  estimatedValueEur: number;
  status: LeadStatus;
  companyId?: string;
  contactId?: string;
  individualId?: string;
  ownerId: string;
  notes: string;
  createdAt: string;
}

export type OpportunityStage =
  | 'Découverte'
  | 'Qualification'
  | 'Proposition'
  | 'Négociation'
  | 'Gagnée'
  | 'Perdue';

export interface Opportunity extends TenantScoped {
  id: string;
  title: string;
  stage: OpportunityStage;
  amountEur: number;
  probabilityPct: number;
  expectedCloseDate: string;
  segment: InteractionScope;
  companyId?: string;
  contactId?: string;
  individualId?: string;
  ownerId: string;
  notes: string;
  createdAt: string;
}

export type TaskStatus = 'À faire' | 'En cours' | 'Terminée';
export type TaskPriority = 'Basse' | 'Normale' | 'Haute';

export interface CrmTask extends TenantScoped {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  /** Un seul responsable obligatoire */
  assigneeId: string;
  /** Zéro, un ou plusieurs observateurs */
  observerIds: string[];
  linkedEntityType?: RecordEntityType;
  linkedEntityId?: string;
  /** Champs optionnels pour réutilisation directe dans le module Projets (tâches et sous-tâches) */
  projectId?: string;
  milestoneId?: string;
  parentTaskId?: string;
  createdAt: string;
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

export interface CreateLeadInput {
  organizationId: string;
  title: string;
  source: string;
  segment: InteractionScope;
  estimatedValueEur: number;
  status: LeadStatus;
  companyId?: string;
  contactId?: string;
  individualId?: string;
  ownerId: string;
  notes: string;
}

export interface CreateOpportunityInput {
  organizationId: string;
  title: string;
  stage: OpportunityStage;
  amountEur: number;
  probabilityPct: number;
  expectedCloseDate: string;
  segment: InteractionScope;
  companyId?: string;
  contactId?: string;
  individualId?: string;
  ownerId: string;
  notes: string;
}

export interface CreateTaskInput {
  organizationId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  assigneeId: string;
  observerIds: string[];
  linkedEntityType?: RecordEntityType;
  linkedEntityId?: string;
  projectId?: string;
  milestoneId?: string;
  parentTaskId?: string;
}

export type PortalLogoStyle = 'orvex' | 'monogram' | 'hexagon' | 'text';

export interface PortalVisibleSections {
  accountInfo: boolean;
  opportunities: boolean;
  tasks: boolean;
  communications: boolean;
}

export interface PortalConfig extends TenantScoped {
  portalTitle: string;
  logoStyle: PortalLogoStyle;
  logoLabel: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  welcomeTitle: string;
  welcomeMessage: string;
  visibleSections: PortalVisibleSections;
}

export type PortalAccessStatus = 'En attente' | 'Validé' | 'Suspendu';

export interface ClientPortalAccount extends TenantScoped {
  id: string;
  portalUserId?: string;
  scope: InteractionScope;
  companyId?: string;
  contactId?: string;
  individualId?: string;
  displayName: string;
  email: string;
  accessStatus: PortalAccessStatus;
  validatedAt?: string;
  validatedByMemberId?: string;
}

export interface PortalMessage extends TenantScoped {
  id: string;
  portalAccountId: string;
  senderType: 'Entreprise' | 'Client';
  senderName: string;
  body: string;
  sentAt: string;
}

export type PortalPage = 'home' | 'account' | 'opportunities' | 'tasks' | 'messages';

/**
 * Projection strictement filtrée pour le Portail Client.
 * Les notes internes (`notes`) et les interactions internes (`Note interne`)
 * sont volontairement exclues de ce contrat de données.
 */
export interface ClientPortalSnapshot {
  organizationName: string;
  config: PortalConfig;
  account: ClientPortalAccount;
  isValidated: boolean;
  accountSummary: {
    title: string;
    subtitle: string;
    email: string;
    phone: string;
    city: string;
    details: Array<{ label: string; value: string }>;
  } | null;
  opportunities: Array<{
    id: string;
    title: string;
    stage: OpportunityStage;
    amountEur: number;
    expectedCloseDate: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    status: TaskStatus;
    priority: TaskPriority;
    dueDate: string;
  }>;
  messages: PortalMessage[];
}

export type InvitationStatus = 'En attente' | 'Acceptée' | 'Révoquée' | 'Expirée';

export interface OrganizationInvitation extends TenantScoped {
  id: string;
  email: string;
  roleTitle: string;
  crmRole: CrmUserRole;
  token: string;
  status: InvitationStatus;
  invitedByUserId?: string;
  createdAt: string;
  expiresAt: string;
  acceptedAt?: string;
}

export interface AuditLogEntry extends TenantScoped {
  id: string;
  actorUserId?: string;
  actorEmail?: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AuthUserSummary {
  id: string;
  email: string;
  emailConfirmed: boolean;
  fullName?: string;
}

