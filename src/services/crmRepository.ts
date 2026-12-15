import {
  SAMPLE_COMPANIES,
  SAMPLE_CONTACT_COMPANY_LINKS,
  SAMPLE_CONTACTS,
  SAMPLE_INDIVIDUALS,
  SAMPLE_INTERACTIONS,
  SAMPLE_LEADS,
  SAMPLE_OPPORTUNITIES,
  SAMPLE_ORGANIZATIONS,
  SAMPLE_PORTAL_ACCOUNTS,
  SAMPLE_PORTAL_CONFIGS,
  SAMPLE_PORTAL_MESSAGES,
  SAMPLE_TASKS,
  SAMPLE_TEAM_MEMBERS,
} from '../data/mockCrmData';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import { SupabaseCrmRepository } from './supabaseCrmRepository';
import {
  ClientPortalAccount,
  ClientPortalSnapshot,
  Company,
  CompanyContactView,
  Contact,
  ContactAffiliationView,
  ContactCompanyLink,
  CreateCompanyInput,
  CreateContactCompanyLinkInput,
  CreateContactInput,
  CreateIndividualInput,
  CreateInteractionInput,
  CreateLeadInput,
  CreateOpportunityInput,
  CreateTaskInput,
  CrmInteraction,
  CrmTask,
  CrmUserRole,
  Individual,
  InteractionScope,
  Lead,
  LeadStatus,
  Opportunity,
  OpportunityStage,
  Organization,
  PortalAccessStatus,
  PortalConfig,
  PortalMessage,
  TaskStatus,
  TeamMember,
} from '../types/crm';

/**
 * Contrat d'accès aux données ORVEX CRM.
 *
 * Tous les composants UI passent exclusivement par cette interface.
 * Pour connecter Supabase ultérieurement, il suffira d'implémenter
 * `SupabaseCrmRepository implements ICrmRepository` sans modifier l'UI.
 */
export interface ICrmRepository {
  listOrganizations(): Promise<Organization[]>;

  listCompanies(organizationId: string): Promise<Company[]>;
  getCompanyById(organizationId: string, companyId: string): Promise<Company | null>;
  createCompany(input: CreateCompanyInput): Promise<Company>;

  listIndividuals(organizationId: string): Promise<Individual[]>;
  getIndividualById(organizationId: string, individualId: string): Promise<Individual | null>;
  createIndividual(input: CreateIndividualInput): Promise<Individual>;

  listContacts(organizationId: string): Promise<Contact[]>;
  getContactById(organizationId: string, contactId: string): Promise<Contact | null>;
  createContact(input: CreateContactInput): Promise<Contact>;

  listAllLinks(organizationId: string): Promise<ContactCompanyLink[]>;
  listCompanyAffiliationsForContact(
    organizationId: string,
    contactId: string
  ): Promise<ContactAffiliationView[]>;
  listContactsForCompany(
    organizationId: string,
    companyId: string
  ): Promise<CompanyContactView[]>;
  linkContactToCompany(input: CreateContactCompanyLinkInput): Promise<ContactCompanyLink>;
  removeContactCompanyLink(organizationId: string, linkId: string): Promise<void>;

  listInteractions(organizationId: string): Promise<CrmInteraction[]>;
  listInteractionsForCompany(organizationId: string, companyId: string): Promise<CrmInteraction[]>;
  listInteractionsForIndividual(
    organizationId: string,
    individualId: string
  ): Promise<CrmInteraction[]>;
  listInteractionsForContact(organizationId: string, contactId: string): Promise<CrmInteraction[]>;
  createInteraction(input: CreateInteractionInput): Promise<CrmInteraction>;

  listTeamMembers(organizationId: string): Promise<TeamMember[]>;

  listLeads(organizationId: string): Promise<Lead[]>;
  createLead(input: CreateLeadInput): Promise<Lead>;
  updateLeadStatus(organizationId: string, leadId: string, status: LeadStatus): Promise<Lead>;
  convertLeadToOpportunity(
    organizationId: string,
    leadId: string,
    stage?: OpportunityStage
  ): Promise<Opportunity>;

  listOpportunities(organizationId: string): Promise<Opportunity[]>;
  createOpportunity(input: CreateOpportunityInput): Promise<Opportunity>;
  updateOpportunityStage(
    organizationId: string,
    opportunityId: string,
    stage: OpportunityStage
  ): Promise<Opportunity>;

  listTasks(organizationId: string): Promise<CrmTask[]>;
  createTask(input: CreateTaskInput): Promise<CrmTask>;
  updateTaskStatus(
    organizationId: string,
    taskId: string,
    status: TaskStatus
  ): Promise<CrmTask>;

  /** Permissions simulées & Portail Client */
  updateTeamMemberRole(
    organizationId: string,
    memberId: string,
    crmRole: CrmUserRole,
    actorMemberId: string
  ): Promise<TeamMember>;

  getPortalConfig(organizationId: string): Promise<PortalConfig>;
  updatePortalConfig(
    organizationId: string,
    config: PortalConfig,
    actorMemberId: string
  ): Promise<PortalConfig>;

  listPortalAccounts(organizationId: string): Promise<ClientPortalAccount[]>;
  createPortalAccount(params: {
    organizationId: string;
    scope: InteractionScope;
    companyId?: string;
    contactId?: string;
    individualId?: string;
    actorMemberId: string;
  }): Promise<ClientPortalAccount>;
  updatePortalAccountStatus(
    organizationId: string,
    portalAccountId: string,
    status: PortalAccessStatus,
    actorMemberId: string
  ): Promise<ClientPortalAccount>;

  listPortalMessages(
    organizationId: string,
    portalAccountId: string
  ): Promise<PortalMessage[]>;
  sendPortalMessage(params: {
    organizationId: string;
    portalAccountId: string;
    senderType: 'Entreprise' | 'Client';
    senderName: string;
    body: string;
  }): Promise<PortalMessage>;

  getClientPortalSnapshot(
    organizationId: string,
    portalAccountId: string
  ): Promise<ClientPortalSnapshot | null>;
}

/**
 * Implémentation locale en mémoire sur les données d'exemple.
 * Remplaçable point pour point par un client Supabase typé.
 */
class LocalSampleCrmRepository implements ICrmRepository {
  private organizations: Organization[] = [...SAMPLE_ORGANIZATIONS];
  private companies: Company[] = [...SAMPLE_COMPANIES];
  private individuals: Individual[] = [...SAMPLE_INDIVIDUALS];
  private contacts: Contact[] = [...SAMPLE_CONTACTS];
  private links: ContactCompanyLink[] = [...SAMPLE_CONTACT_COMPANY_LINKS];
  private interactions: CrmInteraction[] = [...SAMPLE_INTERACTIONS];
  private teamMembers: TeamMember[] = [...SAMPLE_TEAM_MEMBERS];
  private leads: Lead[] = [...SAMPLE_LEADS];
  private opportunities: Opportunity[] = [...SAMPLE_OPPORTUNITIES];
  private tasks: CrmTask[] = [...SAMPLE_TASKS];
  private portalConfigs: PortalConfig[] = [...SAMPLE_PORTAL_CONFIGS];
  private portalAccounts: ClientPortalAccount[] = [...SAMPLE_PORTAL_ACCOUNTS];
  private portalMessages: PortalMessage[] = [...SAMPLE_PORTAL_MESSAGES];

  async listOrganizations(): Promise<Organization[]> {
    return [...this.organizations];
  }

  async listCompanies(organizationId: string): Promise<Company[]> {
    return this.companies.filter((c) => c.organizationId === organizationId);
  }

  async getCompanyById(organizationId: string, companyId: string): Promise<Company | null> {
    return (
      this.companies.find(
        (c) => c.organizationId === organizationId && c.id === companyId
      ) ?? null
    );
  }

  async createCompany(input: CreateCompanyInput): Promise<Company> {
    const newCompany: Company = {
      ...input,
      id: `comp_${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    this.companies = [newCompany, ...this.companies];
    return newCompany;
  }

  async listIndividuals(organizationId: string): Promise<Individual[]> {
    return this.individuals.filter((i) => i.organizationId === organizationId);
  }

  async getIndividualById(
    organizationId: string,
    individualId: string
  ): Promise<Individual | null> {
    return (
      this.individuals.find(
        (i) => i.organizationId === organizationId && i.id === individualId
      ) ?? null
    );
  }

  async createIndividual(input: CreateIndividualInput): Promise<Individual> {
    const newIndividual: Individual = {
      ...input,
      id: `ind_${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    this.individuals = [newIndividual, ...this.individuals];
    return newIndividual;
  }

  async listContacts(organizationId: string): Promise<Contact[]> {
    return this.contacts.filter((c) => c.organizationId === organizationId);
  }

  async getContactById(organizationId: string, contactId: string): Promise<Contact | null> {
    return (
      this.contacts.find(
        (c) => c.organizationId === organizationId && c.id === contactId
      ) ?? null
    );
  }

  async createContact(input: CreateContactInput): Promise<Contact> {
    const { initialCompanyLink, ...contactData } = input;
    const newContact: Contact = {
      ...contactData,
      id: `cont_${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    this.contacts = [newContact, ...this.contacts];

    if (initialCompanyLink && initialCompanyLink.companyId) {
      await this.linkContactToCompany({
        organizationId: input.organizationId,
        contactId: newContact.id,
        companyId: initialCompanyLink.companyId,
        role: initialCompanyLink.role || 'Interlocuteur',
        department: initialCompanyLink.department || 'Général',
        isPrimary: initialCompanyLink.isPrimary,
      });
    }

    return newContact;
  }

  async listAllLinks(organizationId: string): Promise<ContactCompanyLink[]> {
    return this.links.filter((l) => l.organizationId === organizationId);
  }

  async listCompanyAffiliationsForContact(
    organizationId: string,
    contactId: string
  ): Promise<ContactAffiliationView[]> {
    const contactLinks = this.links.filter(
      (l) => l.organizationId === organizationId && l.contactId === contactId
    );
    return contactLinks
      .map((link) => {
        const company = this.companies.find(
          (c) => c.organizationId === organizationId && c.id === link.companyId
        );
        return company ? { link, company } : null;
      })
      .filter((item): item is ContactAffiliationView => item !== null);
  }

  async listContactsForCompany(
    organizationId: string,
    companyId: string
  ): Promise<CompanyContactView[]> {
    const companyLinks = this.links.filter(
      (l) => l.organizationId === organizationId && l.companyId === companyId
    );
    return companyLinks
      .map((link) => {
        const contact = this.contacts.find(
          (c) => c.organizationId === organizationId && c.id === link.contactId
        );
        return contact ? { link, contact } : null;
      })
      .filter((item): item is CompanyContactView => item !== null);
  }

  async linkContactToCompany(
    input: CreateContactCompanyLinkInput
  ): Promise<ContactCompanyLink> {
    const companyExists = this.companies.some(
      (c) => c.organizationId === input.organizationId && c.id === input.companyId
    );
    const contactExists = this.contacts.some(
      (c) => c.organizationId === input.organizationId && c.id === input.contactId
    );
    if (!companyExists || !contactExists) {
      throw new Error(
        'Erreur rattachement : entreprise ou contact introuvable dans cette organisation.'
      );
    }

    const exists = this.links.find(
      (l) =>
        l.organizationId === input.organizationId &&
        l.contactId === input.contactId &&
        l.companyId === input.companyId
    );

    if (exists) {
      const updated: ContactCompanyLink = {
        ...exists,
        role: input.role,
        department: input.department,
        isPrimary: input.isPrimary,
      };
      this.links = this.links.map((l) => (l.id === exists.id ? updated : l));
      return updated;
    }

    const created: ContactCompanyLink = {
      ...input,
      id: `link_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      since: new Date().toISOString().slice(0, 7),
    };
    this.links = [...this.links, created];
    return created;
  }

  async removeContactCompanyLink(organizationId: string, linkId: string): Promise<void> {
    this.links = this.links.filter(
      (l) => !(l.organizationId === organizationId && l.id === linkId)
    );
  }

  async listInteractions(organizationId: string): Promise<CrmInteraction[]> {
    return this.interactions
      .filter((i) => i.organizationId === organizationId)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  }

  async listInteractionsForCompany(
    organizationId: string,
    companyId: string
  ): Promise<CrmInteraction[]> {
    return this.interactions
      .filter(
        (i) =>
          i.organizationId === organizationId &&
          i.scope === 'B2B' &&
          i.companyId === companyId
      )
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  }

  async listInteractionsForIndividual(
    organizationId: string,
    individualId: string
  ): Promise<CrmInteraction[]> {
    return this.interactions
      .filter(
        (i) =>
          i.organizationId === organizationId &&
          i.scope === 'B2C' &&
          i.individualId === individualId
      )
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  }

  async listInteractionsForContact(
    organizationId: string,
    contactId: string
  ): Promise<CrmInteraction[]> {
    return this.interactions
      .filter(
        (i) =>
          i.organizationId === organizationId &&
          i.scope === 'B2B' &&
          i.contactId === contactId
      )
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  }

  async createInteraction(input: CreateInteractionInput): Promise<CrmInteraction> {
    if (!input.subject.trim()) {
      throw new Error('Erreur interaction : l’objet de l’interaction est obligatoire.');
    }

    if (input.scope === 'B2B') {
      const raw = input as unknown as {
        companyId?: string;
        contactId?: string;
        individualId?: string;
      };
      if (raw.individualId) {
        throw new Error(
          'Erreur B2B : une interaction B2B ne peut pas être rattachée à un particulier.'
        );
      }
      if (!raw.companyId) {
        throw new Error(
          'Erreur B2B : une entreprise est obligatoire pour enregistrer une interaction B2B.'
        );
      }
      if (!raw.contactId) {
        throw new Error(
          'Erreur B2B : un contact est obligatoire pour enregistrer une interaction B2B.'
        );
      }
      const companyExists = this.companies.some(
        (c) => c.organizationId === input.organizationId && c.id === raw.companyId
      );
      if (!companyExists) {
        throw new Error(
          'Erreur B2B : l’entreprise sélectionnée est introuvable dans cette organisation.'
        );
      }
      const contactExists = this.contacts.some(
        (c) => c.organizationId === input.organizationId && c.id === raw.contactId
      );
      if (!contactExists) {
        throw new Error(
          'Erreur B2B : le contact sélectionné est introuvable dans cette organisation.'
        );
      }
      const validLink = this.links.some(
        (l) =>
          l.organizationId === input.organizationId &&
          l.companyId === raw.companyId &&
          l.contactId === raw.contactId
      );
      if (!validLink) {
        throw new Error(
          'Erreur B2B : le contact sélectionné doit être associé à cette entreprise.'
        );
      }
    } else {
      const raw = input as unknown as {
        companyId?: string;
        contactId?: string;
        individualId?: string;
      };
      if (raw.companyId || raw.contactId) {
        throw new Error(
          'Erreur B2C : une interaction B2C concerne un particulier seul, sans entreprise ni contact B2B.'
        );
      }
      if (!raw.individualId) {
        throw new Error(
          'Erreur B2C : un particulier est obligatoire pour enregistrer une interaction B2C.'
        );
      }
      const individualExists = this.individuals.some(
        (i) => i.organizationId === input.organizationId && i.id === raw.individualId
      );
      if (!individualExists) {
        throw new Error(
          'Erreur B2C : le particulier sélectionné est introuvable dans cette organisation.'
        );
      }
    }

    const created: CrmInteraction = {
      ...input,
      id: `int_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    };
    this.interactions = [created, ...this.interactions];
    return created;
  }

  async listTeamMembers(organizationId: string): Promise<TeamMember[]> {
    return this.teamMembers.filter((m) => m.organizationId === organizationId);
  }

  async listLeads(organizationId: string): Promise<Lead[]> {
    return this.leads
      .filter((l) => l.organizationId === organizationId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createLead(input: CreateLeadInput): Promise<Lead> {
    if (!input.title.trim()) {
      throw new Error('Erreur prospect : l’intitulé du prospect est obligatoire.');
    }
    const created: Lead = {
      ...input,
      id: `lead_${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    this.leads = [created, ...this.leads];
    return created;
  }

  async updateLeadStatus(
    organizationId: string,
    leadId: string,
    status: LeadStatus
  ): Promise<Lead> {
    const existing = this.leads.find(
      (l) => l.organizationId === organizationId && l.id === leadId
    );
    if (!existing) {
      throw new Error('Erreur prospect : prospect introuvable dans cette organisation.');
    }
    const updated: Lead = { ...existing, status };
    this.leads = this.leads.map((l) => (l.id === leadId ? updated : l));
    return updated;
  }

  async convertLeadToOpportunity(
    organizationId: string,
    leadId: string,
    stage: OpportunityStage = 'Qualification'
  ): Promise<Opportunity> {
    const lead = this.leads.find(
      (l) => l.organizationId === organizationId && l.id === leadId
    );
    if (!lead) {
      throw new Error('Erreur conversion : prospect introuvable dans cette organisation.');
    }

    const opportunity = await this.createOpportunity({
      organizationId,
      title: lead.title,
      stage,
      amountEur: lead.estimatedValueEur,
      probabilityPct: stage === 'Qualification' ? 35 : 20,
      expectedCloseDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      segment: lead.segment,
      companyId: lead.companyId,
      contactId: lead.contactId,
      individualId: lead.individualId,
      ownerId: lead.ownerId,
      notes: lead.notes,
    });

    await this.updateLeadStatus(organizationId, leadId, 'Qualifié');
    return opportunity;
  }

  async listOpportunities(organizationId: string): Promise<Opportunity[]> {
    return this.opportunities
      .filter((o) => o.organizationId === organizationId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createOpportunity(input: CreateOpportunityInput): Promise<Opportunity> {
    if (!input.title.trim()) {
      throw new Error('Erreur opportunité : le titre de l’opportunité est obligatoire.');
    }
    const created: Opportunity = {
      ...input,
      id: `opp_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    this.opportunities = [created, ...this.opportunities];
    return created;
  }

  async updateOpportunityStage(
    organizationId: string,
    opportunityId: string,
    stage: OpportunityStage
  ): Promise<Opportunity> {
    const existing = this.opportunities.find(
      (o) => o.organizationId === organizationId && o.id === opportunityId
    );
    if (!existing) {
      throw new Error('Erreur opportunité : opportunité introuvable dans cette organisation.');
    }
    const defaultProbabilities: Record<OpportunityStage, number> = {
      Découverte: 20,
      Qualification: 40,
      Proposition: 60,
      Négociation: 80,
      Gagnée: 100,
      Perdue: 0,
    };
    const updated: Opportunity = {
      ...existing,
      stage,
      probabilityPct: defaultProbabilities[stage],
    };
    this.opportunities = this.opportunities.map((o) =>
      o.id === opportunityId ? updated : o
    );
    return updated;
  }

  async listTasks(organizationId: string): Promise<CrmTask[]> {
    return this.tasks
      .filter((t) => t.organizationId === organizationId)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }

  async createTask(input: CreateTaskInput): Promise<CrmTask> {
    if (!input.title.trim()) {
      throw new Error('Erreur tâche : l’intitulé de la tâche est obligatoire.');
    }
    if (!input.assigneeId) {
      throw new Error(
        'Erreur tâche : un responsable unique est obligatoire pour créer une tâche.'
      );
    }
    const assigneeValid = this.teamMembers.some(
      (m) => m.organizationId === input.organizationId && m.id === input.assigneeId
    );
    if (!assigneeValid) {
      throw new Error(
        'Erreur tâche : le responsable sélectionné n’appartient pas à cette organisation.'
      );
    }
    const uniqueObservers = Array.from(
      new Set(input.observerIds.filter((id) => id && id !== input.assigneeId))
    );

    if (input.parentTaskId) {
      const parentTask = this.tasks.find(
        (t) => t.organizationId === input.organizationId && t.id === input.parentTaskId
      );
      if (!parentTask) {
        throw new Error(
          'Erreur sous-tâche : la tâche parente est introuvable dans cette organisation.'
        );
      }
      if (parentTask.parentTaskId) {
        throw new Error(
          'Erreur sous-tâche : une sous-tâche ne peut pas être rattachée à une autre sous-tâche.'
        );
      }
      if (input.projectId && parentTask.projectId && parentTask.projectId !== input.projectId) {
        throw new Error(
          'Erreur sous-tâche : la sous-tâche doit appartenir au même projet que la tâche parente.'
        );
      }
    }

    const created: CrmTask = {
      ...input,
      observerIds: uniqueObservers,
      id: `task_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    this.tasks = [created, ...this.tasks];
    return created;
  }

  async updateTaskStatus(
    organizationId: string,
    taskId: string,
    status: TaskStatus
  ): Promise<CrmTask> {
    const existing = this.tasks.find(
      (t) => t.organizationId === organizationId && t.id === taskId
    );
    if (!existing) {
      throw new Error('Erreur tâche : tâche introuvable dans cette organisation.');
    }
    const updated: CrmTask = { ...existing, status };
    this.tasks = this.tasks.map((t) => (t.id === taskId ? updated : t));
    return updated;
  }

  private assertAdminPermission(organizationId: string, actorMemberId: string): TeamMember {
    const actor = this.teamMembers.find(
      (m) => m.organizationId === organizationId && m.id === actorMemberId
    );
    if (!actor || actor.crmRole !== 'Admin') {
      throw new Error(
        'Permissions simulées : cette action de configuration générale est réservée aux Administrateurs CRM.'
      );
    }
    return actor;
  }

  async updateTeamMemberRole(
    organizationId: string,
    memberId: string,
    crmRole: CrmUserRole,
    actorMemberId: string
  ): Promise<TeamMember> {
    this.assertAdminPermission(organizationId, actorMemberId);
    const target = this.teamMembers.find(
      (m) => m.organizationId === organizationId && m.id === memberId
    );
    if (!target) {
      throw new Error('Membre introuvable dans cette organisation.');
    }
    const updated: TeamMember = { ...target, crmRole };
    this.teamMembers = this.teamMembers.map((m) => (m.id === memberId ? updated : m));
    return updated;
  }

  async getPortalConfig(organizationId: string): Promise<PortalConfig> {
    const existing = this.portalConfigs.find(
      (c) => c.organizationId === organizationId
    );
    if (existing) {
      return {
        ...existing,
        visibleSections: { ...existing.visibleSections },
      };
    }
    return {
      organizationId,
      portalTitle: 'Espace Client ORVEX',
      logoStyle: 'orvex',
      logoLabel: 'ORVEX',
      primaryColor: '#101827',
      accentColor: '#32CDBB',
      backgroundColor: '#F4F3EF',
      welcomeTitle: 'Bienvenue dans votre espace client',
      welcomeMessage:
        'Consultez les informations de votre compte et échangez avec notre équipe.',
      visibleSections: {
        accountInfo: true,
        opportunities: true,
        tasks: true,
        communications: true,
      },
    };
  }

  async updatePortalConfig(
    organizationId: string,
    config: PortalConfig,
    actorMemberId: string
  ): Promise<PortalConfig> {
    this.assertAdminPermission(organizationId, actorMemberId);
    const nextConfig: PortalConfig = {
      ...config,
      organizationId,
      visibleSections: { ...config.visibleSections },
    };
    const exists = this.portalConfigs.some(
      (c) => c.organizationId === organizationId
    );
    this.portalConfigs = exists
      ? this.portalConfigs.map((c) =>
          c.organizationId === organizationId ? nextConfig : c
        )
      : [...this.portalConfigs, nextConfig];
    return nextConfig;
  }

  async listPortalAccounts(organizationId: string): Promise<ClientPortalAccount[]> {
    return this.portalAccounts.filter((a) => a.organizationId === organizationId);
  }

  async createPortalAccount(params: {
    organizationId: string;
    scope: InteractionScope;
    companyId?: string;
    contactId?: string;
    individualId?: string;
    actorMemberId: string;
  }): Promise<ClientPortalAccount> {
    this.assertAdminPermission(params.organizationId, params.actorMemberId);

    if (params.scope === 'B2B') {
      if (!params.companyId || !params.contactId) {
        throw new Error(
          'Erreur portail B2B : entreprise et contact associé obligatoires.'
        );
      }
      const existing = this.portalAccounts.find(
        (a) =>
          a.organizationId === params.organizationId &&
          a.scope === 'B2B' &&
          a.companyId === params.companyId &&
          a.contactId === params.contactId
      );
      if (existing) return existing;

      const comp = this.companies.find(
        (c) =>
          c.organizationId === params.organizationId && c.id === params.companyId
      );
      const cont = this.contacts.find(
        (c) =>
          c.organizationId === params.organizationId && c.id === params.contactId
      );
      if (!comp || !cont) {
        throw new Error(
          'Entreprise ou contact introuvable dans cette organisation.'
        );
      }
      const isLinked = this.links.some(
        (l) =>
          l.organizationId === params.organizationId &&
          l.companyId === params.companyId &&
          l.contactId === params.contactId
      );
      if (!isLinked) {
        throw new Error(
          'Erreur portail B2B : le contact sélectionné doit être associé à cette entreprise.'
        );
      }

      const created: ClientPortalAccount = {
        id: `pa_${Date.now()}`,
        organizationId: params.organizationId,
        scope: 'B2B',
        companyId: comp.id,
        contactId: cont.id,
        displayName: `${comp.name} (${cont.firstName} ${cont.lastName})`,
        email: cont.email,
        accessStatus: 'En attente',
      };
      this.portalAccounts = [created, ...this.portalAccounts];
      return created;
    }

    if (!params.individualId) {
      throw new Error('Erreur portail B2C : particulier obligatoire.');
    }
    const existingInd = this.portalAccounts.find(
      (a) =>
        a.organizationId === params.organizationId &&
        a.scope === 'B2C' &&
        a.individualId === params.individualId
    );
    if (existingInd) return existingInd;

    const ind = this.individuals.find(
      (i) => i.organizationId === params.organizationId && i.id === params.individualId
    );
    if (!ind) {
      throw new Error('Particulier introuvable dans cette organisation.');
    }

    const created: ClientPortalAccount = {
      id: `pa_${Date.now()}`,
      organizationId: params.organizationId,
      scope: 'B2C',
      individualId: ind.id,
      displayName: `${ind.firstName} ${ind.lastName}`,
      email: ind.email,
      accessStatus: 'En attente',
    };
    this.portalAccounts = [created, ...this.portalAccounts];
    return created;
  }

  async updatePortalAccountStatus(
    organizationId: string,
    portalAccountId: string,
    status: PortalAccessStatus,
    actorMemberId: string
  ): Promise<ClientPortalAccount> {
    this.assertAdminPermission(organizationId, actorMemberId);
    const existing = this.portalAccounts.find(
      (a) => a.organizationId === organizationId && a.id === portalAccountId
    );
    if (!existing) {
      throw new Error('Compte portail client introuvable dans cette organisation.');
    }
    const updated: ClientPortalAccount = {
      ...existing,
      accessStatus: status,
      validatedAt:
        status === 'Validé' ? new Date().toISOString().slice(0, 10) : existing.validatedAt,
      validatedByMemberId:
        status === 'Validé' ? actorMemberId : existing.validatedByMemberId,
    };
    this.portalAccounts = this.portalAccounts.map((a) =>
      a.id === portalAccountId ? updated : a
    );
    return updated;
  }

  async listPortalMessages(
    organizationId: string,
    portalAccountId: string
  ): Promise<PortalMessage[]> {
    return this.portalMessages.filter(
      (m) => m.organizationId === organizationId && m.portalAccountId === portalAccountId
    );
  }

  async sendPortalMessage(params: {
    organizationId: string;
    portalAccountId: string;
    senderType: 'Entreprise' | 'Client';
    senderName: string;
    body: string;
  }): Promise<PortalMessage> {
    if (!params.body.trim()) {
      throw new Error('Le message ne peut pas être vide.');
    }
    const account = this.portalAccounts.find(
      (a) =>
        a.organizationId === params.organizationId && a.id === params.portalAccountId
    );
    if (!account) {
      throw new Error('Compte portail introuvable.');
    }
    if (params.senderType === 'Client' && account.accessStatus !== 'Validé') {
      throw new Error(
        'Accès portail refusé : votre compte doit être validé par l’entreprise avant d’envoyer un message.'
      );
    }
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const created: PortalMessage = {
      id: `pm_${Date.now()}`,
      organizationId: params.organizationId,
      portalAccountId: params.portalAccountId,
      senderType: params.senderType,
      senderName: params.senderName,
      body: params.body.trim(),
      sentAt: `${now.toISOString().slice(0, 10)} ${hh}:${mm}`,
    };
    this.portalMessages = [...this.portalMessages, created];
    return created;
  }

  async getClientPortalSnapshot(
    organizationId: string,
    portalAccountId: string
  ): Promise<ClientPortalSnapshot | null> {
    const org = this.organizations.find((o) => o.id === organizationId);
    const account = this.portalAccounts.find(
      (a) => a.organizationId === organizationId && a.id === portalAccountId
    );
    if (!org || !account) return null;

    const config = await this.getPortalConfig(organizationId);
    const isValidated = account.accessStatus === 'Validé';

    // Sécurité stricte : tant que l'entreprise n'a pas validé le compte,
    // aucune information du compte, opportunité, tâche ou message n'est exposée.
    if (!isValidated) {
      return {
        organizationName: org.name,
        config,
        account,
        isValidated: false,
        accountSummary: null,
        opportunities: [],
        tasks: [],
        messages: [],
      };
    }

    // Projection sans aucune note interne (`notes`) ni interaction `Note interne`
    let accountSummary: ClientPortalSnapshot['accountSummary'] = null;
    let clientOpportunities: ClientPortalSnapshot['opportunities'] = [];
    let clientTasks: ClientPortalSnapshot['tasks'] = [];

    if (account.scope === 'B2B' && account.companyId) {
      const comp = this.companies.find(
        (c) => c.organizationId === organizationId && c.id === account.companyId
      );
      const cont = account.contactId
        ? this.contacts.find(
            (c) => c.organizationId === organizationId && c.id === account.contactId
          )
        : undefined;
      const link = cont
        ? this.links.find(
            (l) =>
              l.organizationId === organizationId &&
              l.companyId === account.companyId &&
              l.contactId === cont.id
          )
        : undefined;

      if (comp) {
        accountSummary = {
          title: comp.name,
          subtitle: `${comp.legalName} · ${comp.industry}`,
          email: cont?.email || comp.email,
          phone: cont?.phone || comp.phone,
          city: `${comp.city}, ${comp.country}`,
          details: [
            { label: 'SIRET', value: comp.siret },
            { label: 'Statut du compte', value: comp.status },
            {
              label: 'Interlocuteur portail',
              value: cont ? `${cont.firstName} ${cont.lastName}` : '—',
            },
            { label: 'Rôle dans l’entreprise', value: link?.role ?? '—' },
          ],
        };
      }

      clientOpportunities = this.opportunities
        .filter(
          (o) =>
            o.organizationId === organizationId &&
            o.segment === 'B2B' &&
            o.companyId === account.companyId
        )
        .map((o) => ({
          id: o.id,
          title: o.title,
          stage: o.stage,
          amountEur: o.amountEur,
          expectedCloseDate: o.expectedCloseDate,
        }));

      clientTasks = this.tasks
        .filter(
          (t) =>
            t.organizationId === organizationId &&
            t.linkedEntityType === 'company' &&
            t.linkedEntityId === account.companyId
        )
        .map((t) => ({
          id: t.id,
          title: t.title,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate,
        }));
    } else if (account.scope === 'B2C' && account.individualId) {
      const ind = this.individuals.find(
        (i) => i.organizationId === organizationId && i.id === account.individualId
      );
      if (ind) {
        accountSummary = {
          title: `${ind.firstName} ${ind.lastName}`,
          subtitle: `Compte particulier · ${ind.segment}`,
          email: ind.email,
          phone: ind.phone,
          city: ind.city,
          details: [
            { label: 'Adresse', value: ind.address || ind.city },
            { label: 'Statut client', value: ind.segment },
          ],
        };
      }

      clientOpportunities = this.opportunities
        .filter(
          (o) =>
            o.organizationId === organizationId &&
            o.segment === 'B2C' &&
            o.individualId === account.individualId
        )
        .map((o) => ({
          id: o.id,
          title: o.title,
          stage: o.stage,
          amountEur: o.amountEur,
          expectedCloseDate: o.expectedCloseDate,
        }));

      clientTasks = this.tasks
        .filter(
          (t) =>
            t.organizationId === organizationId &&
            t.linkedEntityType === 'individual' &&
            t.linkedEntityId === account.individualId
        )
        .map((t) => ({
          id: t.id,
          title: t.title,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate,
        }));
    }

    const messages = await this.listPortalMessages(organizationId, portalAccountId);

    return {
      organizationName: org.name,
      config,
      account,
      isValidated: true,
      accountSummary,
      opportunities: clientOpportunities,
      tasks: clientTasks,
      messages,
    };
  }
}

/**
 * Instance unique exportée vers l'application.
 * Bascule automatiquement sur Supabase dès que `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` sont configurés.
 */
export const crmRepository: ICrmRepository = isSupabaseConfigured
  ? new SupabaseCrmRepository()
  : new LocalSampleCrmRepository();


