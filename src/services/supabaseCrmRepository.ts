import { requireSupabase } from '../lib/supabaseClient';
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
import type { ICrmRepository } from './crmRepository';

function mapOrganization(row: Record<string, unknown>): Organization {
  return {
    id: String(row.id),
    name: String(row.name),
    slug: String(row.slug),
    sector: String(row.sector ?? ''),
    city: String(row.city ?? ''),
  };
}

function mapCompany(row: Record<string, unknown>): Company {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    name: String(row.name),
    legalName: String(row.legal_name ?? ''),
    siret: String(row.siret ?? ''),
    industry: String(row.industry ?? ''),
    city: String(row.city ?? ''),
    country: String(row.country ?? 'France'),
    website: String(row.website ?? ''),
    email: String(row.email ?? ''),
    phone: String(row.phone ?? ''),
    annualRevenueEur: Number(row.annual_revenue_eur ?? 0),
    employeeCount: Number(row.employee_count ?? 0),
    status: row.status as Company['status'],
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapIndividual(row: Record<string, unknown>): Individual {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    firstName: String(row.first_name),
    lastName: String(row.last_name),
    email: String(row.email ?? ''),
    phone: String(row.phone ?? ''),
    city: String(row.city ?? ''),
    address: String(row.address ?? ''),
    segment: row.segment as Individual['segment'],
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapContact(row: Record<string, unknown>): Contact {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    firstName: String(row.first_name),
    lastName: String(row.last_name),
    email: String(row.email ?? ''),
    phone: String(row.phone ?? ''),
    linkedinHandle: String(row.linkedin_handle ?? ''),
    preferredChannel: row.preferred_channel as Contact['preferredChannel'],
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapLink(row: Record<string, unknown>): ContactCompanyLink {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    contactId: String(row.contact_id),
    companyId: String(row.company_id),
    role: String(row.role ?? ''),
    department: String(row.department ?? ''),
    isPrimary: Boolean(row.is_primary),
    since: String(row.since ?? ''),
  };
}

function mapInteraction(row: Record<string, unknown>): CrmInteraction {
  const base = {
    id: String(row.id),
    organizationId: String(row.organization_id),
    channel: row.channel as CrmInteraction['channel'],
    subject: String(row.subject),
    summary: String(row.summary ?? ''),
    occurredAt: String(row.occurred_at),
    authorName: String(row.author_name ?? ''),
  };

  if (row.scope === 'B2B') {
    return {
      ...base,
      scope: 'B2B',
      companyId: String(row.company_id),
      contactId: String(row.contact_id),
    };
  }
  return {
    ...base,
    scope: 'B2C',
    individualId: String(row.individual_id),
  };
}

function mapTeamMember(row: Record<string, unknown>): TeamMember {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    userId: row.user_id ? String(row.user_id) : undefined,
    name: String(row.name),
    role: String(row.role),
    email: String(row.email),
    crmRole: row.crm_role === 'Admin' ? 'Admin' : 'Utilisateur',
  };
}

function mapLead(row: Record<string, unknown>): Lead {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    title: String(row.title),
    source: String(row.source ?? ''),
    segment: row.segment === 'B2B' ? 'B2B' : 'B2C',
    estimatedValueEur: Number(row.estimated_value_eur ?? 0),
    status: row.status as LeadStatus,
    companyId: row.company_id ? String(row.company_id) : undefined,
    contactId: row.contact_id ? String(row.contact_id) : undefined,
    individualId: row.individual_id ? String(row.individual_id) : undefined,
    ownerId: String(row.owner_id),
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapOpportunity(row: Record<string, unknown>): Opportunity {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    title: String(row.title),
    stage: row.stage as OpportunityStage,
    amountEur: Number(row.amount_eur ?? 0),
    probabilityPct: Number(row.probability_pct ?? 0),
    expectedCloseDate: String(row.expected_close_date ?? '').slice(0, 10),
    segment: row.segment === 'B2B' ? 'B2B' : 'B2C',
    companyId: row.company_id ? String(row.company_id) : undefined,
    contactId: row.contact_id ? String(row.contact_id) : undefined,
    individualId: row.individual_id ? String(row.individual_id) : undefined,
    ownerId: String(row.owner_id),
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapTask(row: Record<string, unknown>): CrmTask {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    title: String(row.title),
    description: String(row.description ?? ''),
    status: row.status as TaskStatus,
    priority: row.priority as CrmTask['priority'],
    dueDate: String(row.due_date ?? '').slice(0, 10),
    assigneeId: String(row.assignee_id),
    observerIds: Array.isArray(row.observer_ids)
      ? row.observer_ids.map((v) => String(v))
      : [],
    linkedEntityType: row.linked_entity_type
      ? (row.linked_entity_type as CrmTask['linkedEntityType'])
      : undefined,
    linkedEntityId: row.linked_entity_id ? String(row.linked_entity_id) : undefined,
    projectId: row.project_id ? String(row.project_id) : undefined,
    milestoneId: row.milestone_id ? String(row.milestone_id) : undefined,
    parentTaskId: row.parent_task_id ? String(row.parent_task_id) : undefined,
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapPortalConfig(organizationId: string, row?: Record<string, unknown>): PortalConfig {
  if (!row) {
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
  const vis = (row.visible_sections ?? {}) as Record<string, unknown>;
  return {
    organizationId: String(row.organization_id),
    portalTitle: String(row.portal_title ?? 'Espace Client ORVEX'),
    logoStyle: (row.logo_style as PortalConfig['logoStyle']) ?? 'orvex',
    logoLabel: String(row.logo_label ?? 'ORVEX'),
    primaryColor: String(row.primary_color ?? '#101827'),
    accentColor: String(row.accent_color ?? '#32CDBB'),
    backgroundColor: String(row.background_color ?? '#F4F3EF'),
    welcomeTitle: String(row.welcome_title ?? 'Bienvenue dans votre espace client'),
    welcomeMessage: String(row.welcome_message ?? ''),
    visibleSections: {
      accountInfo: vis.accountInfo !== false,
      opportunities: vis.opportunities !== false,
      tasks: vis.tasks !== false,
      communications: vis.communications !== false,
    },
  };
}

function mapPortalAccount(row: Record<string, unknown>): ClientPortalAccount {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    portalUserId: row.portal_user_id ? String(row.portal_user_id) : undefined,
    scope: row.scope === 'B2B' ? 'B2B' : 'B2C',
    companyId: row.company_id ? String(row.company_id) : undefined,
    contactId: row.contact_id ? String(row.contact_id) : undefined,
    individualId: row.individual_id ? String(row.individual_id) : undefined,
    displayName: String(row.display_name),
    email: String(row.email),
    accessStatus: row.access_status as PortalAccessStatus,
    validatedAt: row.validated_at ? String(row.validated_at).slice(0, 10) : undefined,
    validatedByMemberId: row.validated_by_member_id
      ? String(row.validated_by_member_id)
      : undefined,
  };
}

function mapPortalMessage(row: Record<string, unknown>): PortalMessage {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    portalAccountId: String(row.portal_account_id),
    senderType: row.sender_type === 'Client' ? 'Client' : 'Entreprise',
    senderName: String(row.sender_name),
    body: String(row.body),
    sentAt: String(row.sent_at),
  };
}

export class SupabaseCrmRepository implements ICrmRepository {
  async listOrganizations(): Promise<Organization[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('organizations')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapOrganization(r as Record<string, unknown>));
  }

  async listCompanies(organizationId: string): Promise<Company[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('companies')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapCompany(r as Record<string, unknown>));
  }

  async getCompanyById(
    organizationId: string,
    companyId: string
  ): Promise<Company | null> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('companies')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', companyId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapCompany(data as Record<string, unknown>) : null;
  }

  async createCompany(input: CreateCompanyInput): Promise<Company> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('companies')
      .insert({
        organization_id: input.organizationId,
        name: input.name.trim(),
        legal_name: input.legalName.trim(),
        siret: input.siret.trim(),
        industry: input.industry.trim(),
        city: input.city.trim(),
        country: input.country.trim() || 'France',
        website: input.website.trim(),
        email: input.email.trim(),
        phone: input.phone.trim(),
        annual_revenue_eur: Number(input.annualRevenueEur) || 0,
        employee_count: Number(input.employeeCount) || 0,
        status: input.status,
        notes: input.notes.trim(),
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapCompany(data as Record<string, unknown>);
  }

  async listIndividuals(organizationId: string): Promise<Individual[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('individuals')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapIndividual(r as Record<string, unknown>));
  }

  async getIndividualById(
    organizationId: string,
    individualId: string
  ): Promise<Individual | null> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('individuals')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', individualId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapIndividual(data as Record<string, unknown>) : null;
  }

  async createIndividual(input: CreateIndividualInput): Promise<Individual> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('individuals')
      .insert({
        organization_id: input.organizationId,
        first_name: input.firstName.trim(),
        last_name: input.lastName.trim(),
        email: input.email.trim(),
        phone: input.phone.trim(),
        city: input.city.trim(),
        address: input.address.trim(),
        segment: input.segment,
        notes: input.notes.trim(),
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapIndividual(data as Record<string, unknown>);
  }

  async listContacts(organizationId: string): Promise<Contact[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('contacts')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapContact(r as Record<string, unknown>));
  }

  async getContactById(
    organizationId: string,
    contactId: string
  ): Promise<Contact | null> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('contacts')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', contactId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapContact(data as Record<string, unknown>) : null;
  }

  async createContact(input: CreateContactInput): Promise<Contact> {
    const db = requireSupabase();
    const { initialCompanyLink, ...contactData } = input;
    const { data, error } = await db
      .from('contacts')
      .insert({
        organization_id: contactData.organizationId,
        first_name: contactData.firstName.trim(),
        last_name: contactData.lastName.trim(),
        email: contactData.email.trim(),
        phone: contactData.phone.trim(),
        linkedin_handle: contactData.linkedinHandle.trim(),
        preferred_channel: contactData.preferredChannel,
        notes: contactData.notes.trim(),
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    const created = mapContact(data as Record<string, unknown>);

    if (initialCompanyLink && initialCompanyLink.companyId) {
      await this.linkContactToCompany({
        organizationId: input.organizationId,
        contactId: created.id,
        companyId: initialCompanyLink.companyId,
        role: initialCompanyLink.role || 'Interlocuteur',
        department: initialCompanyLink.department || 'Général',
        isPrimary: initialCompanyLink.isPrimary,
      });
    }

    return created;
  }

  async listAllLinks(organizationId: string): Promise<ContactCompanyLink[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('contact_company_links')
      .select('*')
      .eq('organization_id', organizationId);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapLink(r as Record<string, unknown>));
  }

  async listCompanyAffiliationsForContact(
    organizationId: string,
    contactId: string
  ): Promise<ContactAffiliationView[]> {
    const [allLinks, companies] = await Promise.all([
      this.listAllLinks(organizationId),
      this.listCompanies(organizationId),
    ]);
    return allLinks
      .filter((l) => l.contactId === contactId)
      .map((link) => {
        const company = companies.find((c) => c.id === link.companyId);
        return company ? { link, company } : null;
      })
      .filter((item): item is ContactAffiliationView => item !== null);
  }

  async listContactsForCompany(
    organizationId: string,
    companyId: string
  ): Promise<CompanyContactView[]> {
    const [allLinks, contacts] = await Promise.all([
      this.listAllLinks(organizationId),
      this.listContacts(organizationId),
    ]);
    return allLinks
      .filter((l) => l.companyId === companyId)
      .map((link) => {
        const contact = contacts.find((c) => c.id === link.contactId);
        return contact ? { link, contact } : null;
      })
      .filter((item): item is CompanyContactView => item !== null);
  }

  async linkContactToCompany(
    input: CreateContactCompanyLinkInput
  ): Promise<ContactCompanyLink> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('contact_company_links')
      .upsert(
        {
          organization_id: input.organizationId,
          contact_id: input.contactId,
          company_id: input.companyId,
          role: input.role.trim() || 'Interlocuteur',
          department: input.department.trim() || 'Général',
          is_primary: input.isPrimary,
          since: new Date().toISOString().slice(0, 7),
        },
        { onConflict: 'organization_id,contact_id,company_id' }
      )
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapLink(data as Record<string, unknown>);
  }

  async removeContactCompanyLink(
    organizationId: string,
    linkId: string
  ): Promise<void> {
    const db = requireSupabase();
    const { error } = await db
      .from('contact_company_links')
      .delete()
      .eq('organization_id', organizationId)
      .eq('id', linkId);
    if (error) throw new Error(error.message);
  }

  async listInteractions(organizationId: string): Promise<CrmInteraction[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('crm_interactions')
      .select('*')
      .eq('organization_id', organizationId)
      .order('occurred_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapInteraction(r as Record<string, unknown>));
  }

  async listInteractionsForCompany(
    organizationId: string,
    companyId: string
  ): Promise<CrmInteraction[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('crm_interactions')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('scope', 'B2B')
      .eq('company_id', companyId)
      .order('occurred_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapInteraction(r as Record<string, unknown>));
  }

  async listInteractionsForIndividual(
    organizationId: string,
    individualId: string
  ): Promise<CrmInteraction[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('crm_interactions')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('scope', 'B2C')
      .eq('individual_id', individualId)
      .order('occurred_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapInteraction(r as Record<string, unknown>));
  }

  async listInteractionsForContact(
    organizationId: string,
    contactId: string
  ): Promise<CrmInteraction[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('crm_interactions')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('scope', 'B2B')
      .eq('contact_id', contactId)
      .order('occurred_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapInteraction(r as Record<string, unknown>));
  }

  async createInteraction(input: CreateInteractionInput): Promise<CrmInteraction> {
    if (!input.subject.trim()) {
      throw new Error('Erreur interaction : l’objet de l’interaction est obligatoire.');
    }
    const db = requireSupabase();
    const payload: {
      organization_id: string;
      scope: 'B2B' | 'B2C';
      company_id: string | null;
      contact_id: string | null;
      individual_id: string | null;
      channel: CrmInteraction['channel'];
      subject: string;
      summary: string;
      occurred_at: string;
      author_name: string;
    } =
      input.scope === 'B2B'
        ? {
            organization_id: input.organizationId,
            scope: 'B2B',
            company_id: input.companyId,
            contact_id: input.contactId,
            individual_id: null,
            channel: input.channel,
            subject: input.subject.trim(),
            summary: input.summary.trim(),
            occurred_at: input.occurredAt,
            author_name: input.authorName,
          }
        : {
            organization_id: input.organizationId,
            scope: 'B2C',
            company_id: null,
            contact_id: null,
            individual_id: input.individualId,
            channel: input.channel,
            subject: input.subject.trim(),
            summary: input.summary.trim(),
            occurred_at: input.occurredAt,
            author_name: input.authorName,
          };

    const { data, error } = await db
      .from('crm_interactions')
      .insert(payload)
      .select('*')
      .single();
    if (error) {
      throw new Error(
        `Contrainte base B2B/B2C : ${error.message}`
      );
    }
    return mapInteraction(data as Record<string, unknown>);
  }

  async listTeamMembers(organizationId: string): Promise<TeamMember[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('team_members')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapTeamMember(r as Record<string, unknown>));
  }

  async listLeads(organizationId: string): Promise<Lead[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('leads')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapLead(r as Record<string, unknown>));
  }

  async createLead(input: CreateLeadInput): Promise<Lead> {
    if (!input.title.trim()) {
      throw new Error('Erreur prospect : l’intitulé du prospect est obligatoire.');
    }
    const db = requireSupabase();
    const { data, error } = await db
      .from('leads')
      .insert({
        organization_id: input.organizationId,
        title: input.title.trim(),
        source: input.source.trim(),
        segment: input.segment,
        estimated_value_eur: Number(input.estimatedValueEur) || 0,
        status: input.status,
        company_id: input.segment === 'B2B' ? input.companyId ?? null : null,
        contact_id: input.segment === 'B2B' ? input.contactId ?? null : null,
        individual_id: input.segment === 'B2C' ? input.individualId ?? null : null,
        owner_id: input.ownerId,
        notes: input.notes.trim(),
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapLead(data as Record<string, unknown>);
  }

  async updateLeadStatus(
    organizationId: string,
    leadId: string,
    status: LeadStatus
  ): Promise<Lead> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('leads')
      .update({ status })
      .eq('organization_id', organizationId)
      .eq('id', leadId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapLead(data as Record<string, unknown>);
  }

  async convertLeadToOpportunity(
    organizationId: string,
    leadId: string,
    stage: OpportunityStage = 'Qualification'
  ): Promise<Opportunity> {
    const db = requireSupabase();
    const { data: leadRow, error: leadErr } = await db
      .from('leads')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', leadId)
      .single();
    if (leadErr || !leadRow) {
      throw new Error('Erreur conversion : prospect introuvable dans cette organisation.');
    }
    const lead = mapLead(leadRow as Record<string, unknown>);
    const opp = await this.createOpportunity({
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
    return opp;
  }

  async listOpportunities(organizationId: string): Promise<Opportunity[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('opportunities')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapOpportunity(r as Record<string, unknown>));
  }

  async createOpportunity(input: CreateOpportunityInput): Promise<Opportunity> {
    if (!input.title.trim()) {
      throw new Error('Erreur opportunité : le titre de l’opportunité est obligatoire.');
    }
    const db = requireSupabase();
    const { data, error } = await db
      .from('opportunities')
      .insert({
        organization_id: input.organizationId,
        title: input.title.trim(),
        stage: input.stage,
        amount_eur: Number(input.amountEur) || 0,
        probability_pct: Number(input.probabilityPct) || 20,
        expected_close_date: input.expectedCloseDate,
        segment: input.segment,
        company_id: input.segment === 'B2B' ? input.companyId ?? null : null,
        contact_id: input.segment === 'B2B' ? input.contactId ?? null : null,
        individual_id: input.segment === 'B2C' ? input.individualId ?? null : null,
        owner_id: input.ownerId,
        notes: input.notes.trim(),
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapOpportunity(data as Record<string, unknown>);
  }

  async updateOpportunityStage(
    organizationId: string,
    opportunityId: string,
    stage: OpportunityStage
  ): Promise<Opportunity> {
    const defaultProbabilities: Record<OpportunityStage, number> = {
      Découverte: 20,
      Qualification: 40,
      Proposition: 60,
      Négociation: 80,
      Gagnée: 100,
      Perdue: 0,
    };
    const db = requireSupabase();
    const { data, error } = await db
      .from('opportunities')
      .update({
        stage,
        probability_pct: defaultProbabilities[stage],
      })
      .eq('organization_id', organizationId)
      .eq('id', opportunityId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapOpportunity(data as Record<string, unknown>);
  }

  async listTasks(organizationId: string): Promise<CrmTask[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('crm_tasks')
      .select('*')
      .eq('organization_id', organizationId)
      .order('due_date', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapTask(r as Record<string, unknown>));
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
    const uniqueObservers = Array.from(
      new Set(input.observerIds.filter((id) => id && id !== input.assigneeId))
    );
    const db = requireSupabase();
    const { data, error } = await db
      .from('crm_tasks')
      .insert({
        organization_id: input.organizationId,
        title: input.title.trim(),
        description: input.description.trim(),
        status: input.status,
        priority: input.priority,
        due_date: input.dueDate,
        assignee_id: input.assigneeId,
        observer_ids: uniqueObservers,
        linked_entity_type: input.linkedEntityType ?? null,
        linked_entity_id: input.linkedEntityId ?? null,
        project_id: input.projectId ?? null,
        milestone_id: input.milestoneId ?? null,
        parent_task_id: input.parentTaskId ?? null,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapTask(data as Record<string, unknown>);
  }

  async updateTaskStatus(
    organizationId: string,
    taskId: string,
    status: TaskStatus
  ): Promise<CrmTask> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('crm_tasks')
      .update({ status })
      .eq('organization_id', organizationId)
      .eq('id', taskId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapTask(data as Record<string, unknown>);
  }

  async updateTeamMemberRole(
    organizationId: string,
    memberId: string,
    crmRole: CrmUserRole,
    _actorMemberId: string
  ): Promise<TeamMember> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('team_members')
      .update({ crm_role: crmRole })
      .eq('organization_id', organizationId)
      .eq('id', memberId)
      .select('*')
      .single();
    if (error) {
      throw new Error(
        `Permission refusée ou membre introuvable : ${error.message}`
      );
    }
    return mapTeamMember(data as Record<string, unknown>);
  }

  async getPortalConfig(organizationId: string): Promise<PortalConfig> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('portal_configs')
      .select('*')
      .eq('organization_id', organizationId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return mapPortalConfig(
      organizationId,
      data ? (data as Record<string, unknown>) : undefined
    );
  }

  async updatePortalConfig(
    organizationId: string,
    config: PortalConfig,
    _actorMemberId: string
  ): Promise<PortalConfig> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('portal_configs')
      .upsert(
        {
          organization_id: organizationId,
          portal_title: config.portalTitle,
          logo_style: config.logoStyle,
          logo_label: config.logoLabel,
          primary_color: config.primaryColor,
          accent_color: config.accentColor,
          background_color: config.backgroundColor,
          welcome_title: config.welcomeTitle,
          welcome_message: config.welcomeMessage,
          visible_sections: config.visibleSections,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'organization_id' }
      )
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapPortalConfig(organizationId, data as Record<string, unknown>);
  }

  async listPortalAccounts(organizationId: string): Promise<ClientPortalAccount[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('client_portal_accounts')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapPortalAccount(r as Record<string, unknown>));
  }

  async createPortalAccount(params: {
    organizationId: string;
    scope: InteractionScope;
    companyId?: string;
    contactId?: string;
    individualId?: string;
    actorMemberId: string;
  }): Promise<ClientPortalAccount> {
    const db = requireSupabase();
    let displayName = '';
    let email = '';

    if (params.scope === 'B2B') {
      if (!params.companyId || !params.contactId) {
        throw new Error('Erreur portail B2B : entreprise et contact associé obligatoires.');
      }
      const [comp, cont] = await Promise.all([
        this.getCompanyById(params.organizationId, params.companyId),
        this.getContactById(params.organizationId, params.contactId),
      ]);
      if (!comp || !cont) {
        throw new Error('Entreprise ou contact introuvable dans cette organisation.');
      }
      displayName = `${comp.name} (${cont.firstName} ${cont.lastName})`;
      email = cont.email || comp.email;
    } else {
      if (!params.individualId) {
        throw new Error('Erreur portail B2C : particulier obligatoire.');
      }
      const ind = await this.getIndividualById(
        params.organizationId,
        params.individualId
      );
      if (!ind) {
        throw new Error('Particulier introuvable dans cette organisation.');
      }
      displayName = `${ind.firstName} ${ind.lastName}`;
      email = ind.email;
    }

    const { data, error } = await db
      .from('client_portal_accounts')
      .insert({
        organization_id: params.organizationId,
        scope: params.scope,
        company_id: params.scope === 'B2B' ? params.companyId : null,
        contact_id: params.scope === 'B2B' ? params.contactId : null,
        individual_id: params.scope === 'B2C' ? params.individualId : null,
        display_name: displayName,
        email,
        access_status: 'En attente',
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapPortalAccount(data as Record<string, unknown>);
  }

  async updatePortalAccountStatus(
    organizationId: string,
    portalAccountId: string,
    status: PortalAccessStatus,
    actorMemberId: string
  ): Promise<ClientPortalAccount> {
    const db = requireSupabase();
    const patch: Record<string, unknown> = { access_status: status };
    if (status === 'Validé') {
      patch.validated_at = new Date().toISOString().slice(0, 10);
      patch.validated_by_member_id = actorMemberId;
    }
    const { data, error } = await db
      .from('client_portal_accounts')
      .update(patch)
      .eq('organization_id', organizationId)
      .eq('id', portalAccountId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapPortalAccount(data as Record<string, unknown>);
  }

  async listPortalMessages(
    organizationId: string,
    portalAccountId: string
  ): Promise<PortalMessage[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('portal_messages')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('portal_account_id', portalAccountId)
      .order('sent_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapPortalMessage(r as Record<string, unknown>));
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
    const db = requireSupabase();
    if (params.senderType === 'Client') {
      const { data, error } = await db.rpc('send_client_portal_message', {
        p_organization_id: params.organizationId,
        p_portal_account_id: params.portalAccountId,
        p_body: params.body.trim(),
      });
      if (error) throw new Error(error.message);
      return mapPortalMessage(data as Record<string, unknown>);
    }

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const sentAt = `${now.toISOString().slice(0, 10)} ${hh}:${mm}`;
    const { data, error } = await db
      .from('portal_messages')
      .insert({
        organization_id: params.organizationId,
        portal_account_id: params.portalAccountId,
        sender_type: 'Entreprise',
        sender_name: params.senderName,
        body: params.body.trim(),
        sent_at: sentAt,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapPortalMessage(data as Record<string, unknown>);
  }

  async getClientPortalSnapshot(
    organizationId: string,
    portalAccountId: string
  ): Promise<ClientPortalSnapshot | null> {
    const db = requireSupabase();
    const { data, error } = await db.rpc('get_client_portal_snapshot', {
      p_organization_id: organizationId,
      p_portal_account_id: portalAccountId,
    });
    if (error) throw new Error(error.message);
    if (!data) return null;
    return data as ClientPortalSnapshot;
  }
}
