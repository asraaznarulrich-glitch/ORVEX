import { Invoice, Quote } from '../types/billing';
import {
  Company,
  CompanyContactView,
  Contact,
  CreateTaskInput,
  CrmTask,
  Individual,
  TaskStatus,
  TeamMember,
} from '../types/crm';
import {
  IBillingAccountingBridge,
  InvoicePaymentRecordedEvent,
  registerBillingAccountingBridge,
} from './accountingBridge';
import { billingRepository } from './billingRepository';
import { crmRepository } from './crmRepository';

/**
 * Contrats d'interface inter-modules ORVEX.
 *
 * Chaque module expose uniquement des opérations typées via son contrat.
 * Aucun module ne lit ni ne modifie directement les structures internes
 * d'un autre module.
 */

export type { IBillingAccountingBridge, InvoicePaymentRecordedEvent };
export { registerBillingAccountingBridge };

export interface ICrmModuleGateway {
  listCompanies(organizationId: string): Promise<Company[]>;
  getCompany(organizationId: string, companyId: string): Promise<Company | null>;
  getIndividual(organizationId: string, individualId: string): Promise<Individual | null>;
  getContact(organizationId: string, contactId: string): Promise<Contact | null>;
  listContactsForCompany(
    organizationId: string,
    companyId: string
  ): Promise<CompanyContactView[]>;
  isContactLinkedToCompany(
    organizationId: string,
    companyId: string,
    contactId: string
  ): Promise<boolean>;
  listTeamMembers(organizationId: string): Promise<TeamMember[]>;
  listTasks(organizationId: string): Promise<CrmTask[]>;
  createTask(input: CreateTaskInput): Promise<CrmTask>;
  updateTaskStatus(
    organizationId: string,
    taskId: string,
    status: TaskStatus
  ): Promise<CrmTask>;
}

export interface IBillingModuleGateway {
  listQuotes(organizationId: string): Promise<Quote[]>;
  getQuoteById(organizationId: string, quoteId: string): Promise<Quote | null>;
  listInvoices(organizationId: string): Promise<Invoice[]>;
  getInvoiceById(organizationId: string, invoiceId: string): Promise<Invoice | null>;
}

/**
 * Implémentations par défaut adossées aux contrats publics des dépôts CRM et Facturation.
 */
export const crmModuleGateway: ICrmModuleGateway = {
  listCompanies: (organizationId) => crmRepository.listCompanies(organizationId),
  getCompany: (organizationId, companyId) =>
    crmRepository.getCompanyById(organizationId, companyId),
  getIndividual: (organizationId, individualId) =>
    crmRepository.getIndividualById(organizationId, individualId),
  getContact: (organizationId, contactId) =>
    crmRepository.getContactById(organizationId, contactId),
  listContactsForCompany: (organizationId, companyId) =>
    crmRepository.listContactsForCompany(organizationId, companyId),
  isContactLinkedToCompany: async (organizationId, companyId, contactId) => {
    const linked = await crmRepository.listContactsForCompany(organizationId, companyId);
    return linked.some((item) => item.contact.id === contactId);
  },
  listTeamMembers: (organizationId) => crmRepository.listTeamMembers(organizationId),
  listTasks: (organizationId) => crmRepository.listTasks(organizationId),
  createTask: (input) => crmRepository.createTask(input),
  updateTaskStatus: (organizationId, taskId, status) =>
    crmRepository.updateTaskStatus(organizationId, taskId, status),
};

export const billingModuleGateway: IBillingModuleGateway = {
  listQuotes: (organizationId) => billingRepository.listQuotes(organizationId),
  getQuoteById: async (organizationId, quoteId) => {
    const quotes = await billingRepository.listQuotes(organizationId);
    return quotes.find((q) => q.id === quoteId) ?? null;
  },
  listInvoices: (organizationId) => billingRepository.listInvoices(organizationId),
  getInvoiceById: async (organizationId, invoiceId) => {
    const invoices = await billingRepository.listInvoices(organizationId);
    return invoices.find((inv) => inv.id === invoiceId) ?? null;
  },
};
