import {
  SAMPLE_COMPANIES,
  SAMPLE_CONTACT_COMPANY_LINKS,
  SAMPLE_CONTACTS,
  SAMPLE_INDIVIDUALS,
  SAMPLE_INTERACTIONS,
  SAMPLE_ORGANIZATIONS,
} from '../data/mockCrmData';
import {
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
  CrmInteraction,
  Individual,
  Organization,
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
    if (input.scope === 'B2B') {
      const validLink = this.links.some(
        (l) =>
          l.organizationId === input.organizationId &&
          l.companyId === input.companyId &&
          l.contactId === input.contactId
      );
      if (!validLink) {
        throw new Error(
          'Règle B2B : le contact sélectionné doit être associé à cette entreprise.'
        );
      }
    }

    const created: CrmInteraction = {
      ...input,
      id: `int_${Date.now()}`,
    };
    this.interactions = [created, ...this.interactions];
    return created;
  }
}

/**
 * Instance unique exportée vers l'application.
 * Remplacer par `new SupabaseCrmRepository(...)` lors de la mise en production.
 */
export const crmRepository: ICrmRepository = new LocalSampleCrmRepository();
