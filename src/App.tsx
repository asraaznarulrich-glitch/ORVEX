import { useCallback, useEffect, useState } from 'react';
import { Lock, Menu } from 'lucide-react';
import { AdminPortalView } from './components/AdminPortalView';
import { BillingView } from './components/BillingView';
import { ClientPortalShell } from './components/ClientPortalShell';
import { CreateEntityModal, CreateModalKind } from './components/CreateEntityModal';
import {
  CompaniesDirectoryView,
  ContactsDirectoryView,
  IndividualsDirectoryView,
} from './components/DirectoryViews';
import { InteractionsView } from './components/InteractionsView';
import { OverviewView } from './components/OverviewView';
import { PipelineView } from './components/PipelineView';
import { RecordSheet } from './components/RecordSheet';
import { RecordTabsBar } from './components/RecordTabsBar';
import { Sidebar } from './components/Sidebar';
import { TasksView } from './components/TasksView';
import { billingRepository } from './services/billingRepository';
import { crmRepository } from './services/crmRepository';
import {
  CatalogItem,
  CreateCatalogItemInput,
  CreateInvoiceInput,
  CreateQuoteInput,
  Invoice,
  ManualPayment,
  OrganizationBillingSettings,
  Quote,
  QuoteStatus,
  RecordManualPaymentInput,
} from './types/billing';
import {
  ClientPortalAccount,
  ClientPortalSnapshot,
  Company,
  Contact,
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
  CrmNavSection,
  CrmTask,
  CrmUserRole,
  Individual,
  InteractionScope,
  Lead,
  LeadStatus,
  OpenRecordTab,
  Opportunity,
  OpportunityStage,
  Organization,
  PortalAccessStatus,
  PortalConfig,
  PortalMessage,
  RecordEntityType,
  TaskStatus,
  TeamMember,
} from './types/crm';

export default function App() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeOrganizationId, setActiveOrganizationId] = useState<string>('org_orvex_paris');

  const [companies, setCompanies] = useState<Company[]>([]);
  const [individuals, setIndividuals] = useState<Individual[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [links, setLinks] = useState<ContactCompanyLink[]>([]);
  const [interactions, setInteractions] = useState<CrmInteraction[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [portalConfig, setPortalConfig] = useState<PortalConfig | null>(null);
  const [portalAccounts, setPortalAccounts] = useState<ClientPortalAccount[]>([]);
  const [portalMessagesByAccount, setPortalMessagesByAccount] = useState<
    Record<string, PortalMessage[]>
  >({});
  const [billingSettings, setBillingSettings] =
    useState<OrganizationBillingSettings | null>(null);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<ManualPayment[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeUserId, setActiveUserId] = useState<string>('tm_dupont');
  const [viewMode, setViewMode] = useState<'crm' | 'client_portal'>(() =>
    typeof window !== 'undefined' && window.location.hash === '#/portail'
      ? 'client_portal'
      : 'crm'
  );
  const [activePortalAccountId, setActivePortalAccountId] = useState<string>('');
  const [portalSnapshot, setPortalSnapshot] = useState<ClientPortalSnapshot | null>(null);

  const [activeSection, setActiveSection] = useState<CrmNavSection>('overview');
  const [openTabs, setOpenTabs] = useState<OpenRecordTab[]>([]);
  const [activeTabKey, setActiveTabKey] = useState<string | null>(null);

  const [createModalKind, setCreateModalKind] = useState<CreateModalKind>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadOrganizationData = useCallback(async (orgId: string) => {
    setLoading(true);
    try {
      const [
        orgs,
        comps,
        inds,
        conts,
        lnks,
        ints,
        lds,
        opps,
        tsks,
        members,
        pConfig,
        pAccounts,
        bSettings,
        bCatalog,
        bQuotes,
        bInvoices,
        bPayments,
      ] = await Promise.all([
        crmRepository.listOrganizations(),
        crmRepository.listCompanies(orgId),
        crmRepository.listIndividuals(orgId),
        crmRepository.listContacts(orgId),
        crmRepository.listAllLinks(orgId),
        crmRepository.listInteractions(orgId),
        crmRepository.listLeads(orgId),
        crmRepository.listOpportunities(orgId),
        crmRepository.listTasks(orgId),
        crmRepository.listTeamMembers(orgId),
        crmRepository.getPortalConfig(orgId),
        crmRepository.listPortalAccounts(orgId),
        billingRepository.getBillingSettings(orgId),
        billingRepository.listCatalogItems(orgId),
        billingRepository.listQuotes(orgId),
        billingRepository.listInvoices(orgId),
        billingRepository.listPayments(orgId),
      ]);

      const messageEntries = await Promise.all(
        pAccounts.map(async (acc) => {
          const msgs = await crmRepository.listPortalMessages(orgId, acc.id);
          return [acc.id, msgs] as const;
        })
      );

      setOrganizations(orgs);
      setCompanies(comps);
      setIndividuals(inds);
      setContacts(conts);
      setLinks(lnks);
      setInteractions(ints);
      setLeads(lds);
      setOpportunities(opps);
      setTasks(tsks);
      setTeamMembers(members);
      setPortalConfig(pConfig);
      setPortalAccounts(pAccounts);
      setPortalMessagesByAccount(Object.fromEntries(messageEntries));
      setBillingSettings(bSettings);
      setCatalogItems(bCatalog);
      setQuotes(bQuotes);
      setInvoices(bInvoices);
      setPayments(bPayments);

      setActiveUserId((prev) => {
        if (members.some((m) => m.id === prev)) return prev;
        return members.find((m) => m.crmRole === 'Admin')?.id ?? members[0]?.id ?? '';
      });

      setActivePortalAccountId((prev) => {
        if (pAccounts.some((a) => a.id === prev)) return prev;
        return pAccounts[0]?.id ?? '';
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrganizationData(activeOrganizationId);
  }, [activeOrganizationId, loadOrganizationData]);

  useEffect(() => {
    let cancelled = false;
    async function loadSnapshot() {
      if (!activePortalAccountId) {
        if (!cancelled) setPortalSnapshot(null);
        return;
      }
      const snap = await crmRepository.getClientPortalSnapshot(
        activeOrganizationId,
        activePortalAccountId
      );
      if (!cancelled) {
        setPortalSnapshot(snap);
      }
    }
    void loadSnapshot();
    return () => {
      cancelled = true;
    };
  }, [
    activeOrganizationId,
    activePortalAccountId,
    portalConfig,
    portalAccounts,
    portalMessagesByAccount,
  ]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const targetHash = viewMode === 'client_portal' ? '#/portail' : '#/';
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    }
  }, [viewMode]);

  const currentUser: TeamMember =
    teamMembers.find((m) => m.id === activeUserId) ??
    teamMembers[0] ?? {
      id: 'tm_fallback',
      organizationId: activeOrganizationId,
      name: 'Équipe ORVEX',
      role: 'Administrateur',
      email: 'equipe@orvex.fr',
      crmRole: 'Admin',
    };

  const isPrivateView = currentUser.crmRole === 'Utilisateur';

  const visibleLeads = isPrivateView
    ? leads.filter((l) => l.ownerId === currentUser.id)
    : leads;
  const visibleOpportunities = isPrivateView
    ? opportunities.filter((o) => o.ownerId === currentUser.id)
    : opportunities;
  const visibleTasks = isPrivateView
    ? tasks.filter(
        (t) =>
          t.assigneeId === currentUser.id || t.observerIds.includes(currentUser.id)
      )
    : tasks;

  const handleSelectOrganization = (orgId: string) => {
    setActiveOrganizationId(orgId);
    // Clear open record tabs from the previous tenant to enforce organization isolation
    setOpenTabs([]);
    setActiveTabKey(null);
  };

  const handleSelectSection = (section: CrmNavSection) => {
    setActiveSection(section);
    setActiveTabKey(null);
  };

  const handleOpenRecord = (
    entityType: RecordEntityType,
    entityId: string,
    label: string,
    sublabel: string
  ) => {
    const key = `${entityType}:${entityId}`;
    setOpenTabs((prev) => {
      if (prev.some((t) => t.key === key)) {
        return prev;
      }
      return [...prev, { key, entityType, entityId, label, sublabel }];
    });
    setActiveTabKey(key);
  };

  const handleCloseTab = (key: string) => {
    setOpenTabs((prev) => {
      const idx = prev.findIndex((t) => t.key === key);
      const next = prev.filter((t) => t.key !== key);
      if (activeTabKey === key) {
        const fallback = next[idx] ?? next[idx - 1] ?? null;
        setActiveTabKey(fallback ? fallback.key : null);
      }
      return next;
    });
  };

  const handleCloseAllTabs = () => {
    setOpenTabs([]);
    setActiveTabKey(null);
  };

  const handleCreateCompany = async (input: CreateCompanyInput) => {
    const created = await crmRepository.createCompany(input);
    await loadOrganizationData(activeOrganizationId);
    handleOpenRecord('company', created.id, created.name, 'Entreprise');
  };

  const handleCreateIndividual = async (input: CreateIndividualInput) => {
    const created = await crmRepository.createIndividual(input);
    await loadOrganizationData(activeOrganizationId);
    handleOpenRecord(
      'individual',
      created.id,
      `${created.firstName} ${created.lastName}`,
      'Particulier'
    );
  };

  const handleCreateContact = async (input: CreateContactInput) => {
    const created = await crmRepository.createContact(input);
    await loadOrganizationData(activeOrganizationId);
    handleOpenRecord(
      'contact',
      created.id,
      `${created.firstName} ${created.lastName}`,
      'Contact'
    );
  };

  const handleLinkContactToCompany = async (input: CreateContactCompanyLinkInput) => {
    await crmRepository.linkContactToCompany(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleRemoveLink = async (linkId: string) => {
    await crmRepository.removeContactCompanyLink(activeOrganizationId, linkId);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateInteraction = async (input: CreateInteractionInput) => {
    await crmRepository.createInteraction(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateLead = async (input: CreateLeadInput) => {
    await crmRepository.createLead(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleUpdateLeadStatus = async (leadId: string, status: LeadStatus) => {
    await crmRepository.updateLeadStatus(activeOrganizationId, leadId, status);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleConvertLead = async (leadId: string) => {
    await crmRepository.convertLeadToOpportunity(activeOrganizationId, leadId);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateOpportunity = async (input: CreateOpportunityInput) => {
    await crmRepository.createOpportunity(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleUpdateOpportunityStage = async (
    opportunityId: string,
    stage: OpportunityStage
  ) => {
    await crmRepository.updateOpportunityStage(
      activeOrganizationId,
      opportunityId,
      stage
    );
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateTask = async (input: CreateTaskInput) => {
    await crmRepository.createTask(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleUpdateTaskStatus = async (taskId: string, status: TaskStatus) => {
    await crmRepository.updateTaskStatus(activeOrganizationId, taskId, status);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleSavePortalConfig = async (config: PortalConfig) => {
    await crmRepository.updatePortalConfig(
      activeOrganizationId,
      config,
      currentUser.id
    );
    await loadOrganizationData(activeOrganizationId);
  };

  const handleUpdatePortalAccountStatus = async (
    portalAccountId: string,
    status: PortalAccessStatus
  ) => {
    await crmRepository.updatePortalAccountStatus(
      activeOrganizationId,
      portalAccountId,
      status,
      currentUser.id
    );
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreatePortalAccount = async (params: {
    scope: InteractionScope;
    companyId?: string;
    contactId?: string;
    individualId?: string;
  }) => {
    const created = await crmRepository.createPortalAccount({
      organizationId: activeOrganizationId,
      ...params,
      actorMemberId: currentUser.id,
    });
    setActivePortalAccountId(created.id);
    await loadOrganizationData(activeOrganizationId);
  };

  const activeOrganization = organizations.find((o) => o.id === activeOrganizationId);

  const handleSendEnterpriseMessage = async (portalAccountId: string, body: string) => {
    await crmRepository.sendPortalMessage({
      organizationId: activeOrganizationId,
      portalAccountId,
      senderType: 'Entreprise',
      senderName: `${currentUser.name} (${activeOrganization?.name ?? 'ORVEX'})`,
      body,
    });
    await loadOrganizationData(activeOrganizationId);
  };

  const handleSendClientMessage = async (portalAccountId: string, body: string) => {
    const account = portalAccounts.find((a) => a.id === portalAccountId);
    await crmRepository.sendPortalMessage({
      organizationId: activeOrganizationId,
      portalAccountId,
      senderType: 'Client',
      senderName: account?.displayName ?? 'Client',
      body,
    });
    await loadOrganizationData(activeOrganizationId);
  };

  const handleUpdateMemberRole = async (memberId: string, role: CrmUserRole) => {
    await crmRepository.updateTeamMemberRole(
      activeOrganizationId,
      memberId,
      role,
      currentUser.id
    );
    await loadOrganizationData(activeOrganizationId);
  };

  const handleUpdateBillingSettings = async (next: OrganizationBillingSettings) => {
    await billingRepository.updateBillingSettings(activeOrganizationId, next);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateCatalogItem = async (input: CreateCatalogItemInput) => {
    await billingRepository.createCatalogItem(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleToggleCatalogItem = async (
    catalogItemId: string,
    isActive: boolean
  ) => {
    await billingRepository.toggleCatalogItemActive(
      activeOrganizationId,
      catalogItemId,
      isActive
    );
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateQuote = async (input: CreateQuoteInput) => {
    await billingRepository.createQuote(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateQuoteFromOpportunity = async (opportunityId: string) => {
    await billingRepository.createQuoteFromOpportunity({
      organizationId: activeOrganizationId,
      opportunityId,
    });
    await loadOrganizationData(activeOrganizationId);
  };

  const handleUpdateQuoteStatus = async (quoteId: string, status: QuoteStatus) => {
    await billingRepository.updateQuoteStatus(activeOrganizationId, quoteId, status);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleConvertQuoteToInvoice = async (quoteId: string) => {
    await billingRepository.convertQuoteToInvoice({
      organizationId: activeOrganizationId,
      quoteId,
    });
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateInvoice = async (input: CreateInvoiceInput) => {
    await billingRepository.createInvoice(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleUpdateInvoiceStatus = async (
    invoiceId: string,
    status: 'Brouillon' | 'Envoyée' | 'En retard'
  ) => {
    await billingRepository.updateInvoiceStatus(activeOrganizationId, invoiceId, status);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleRecordManualPayment = async (input: RecordManualPaymentInput) => {
    await billingRepository.recordManualPayment(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleOpenClientPortal = (portalAccountId?: string) => {
    if (portalAccountId) {
      setActivePortalAccountId(portalAccountId);
    }
    setViewMode('client_portal');
  };

  // Dedicated Client Portal layout & pages (completely separate from internal CRM)
  if (viewMode === 'client_portal') {
    return (
      <ClientPortalShell
        organizationName={activeOrganization?.name ?? 'ORVEX'}
        portalAccounts={portalAccounts}
        activePortalAccountId={activePortalAccountId}
        snapshot={portalSnapshot}
        onSelectPortalAccount={setActivePortalAccountId}
        onSendClientMessage={handleSendClientMessage}
        onExitPortal={() => setViewMode('crm')}
      />
    );
  }

  const activeTab = openTabs.find((t) => t.key === activeTabKey) ?? null;

  const sectionTitle: Record<CrmNavSection, string> = {
    overview: 'Tableau de bord',
    companies: 'Entreprises',
    individuals: 'Particuliers',
    contacts: 'Contacts',
    pipeline: 'Prospects & Pipeline',
    billing: 'Ventes & Facturation',
    interactions: 'Interactions',
    tasks: 'Tâches',
    admin: 'Portail & Permissions',
  };

  return (
    <div className="flex min-h-screen bg-[#F4F3EF] text-[#101827]">
      <Sidebar
        organizations={organizations}
        activeOrganizationId={activeOrganizationId}
        onSelectOrganization={handleSelectOrganization}
        teamMembers={teamMembers}
        activeUserId={currentUser.id}
        onSelectUser={setActiveUserId}
        activeSection={activeSection}
        hasActiveRecordTab={activeTab !== null}
        onSelectSection={handleSelectSection}
        onOpenClientPortal={() => handleOpenClientPortal()}
        counts={{
          companies: companies.length,
          individuals: individuals.length,
          contacts: contacts.length,
          opportunities: visibleOpportunities.length,
          interactions: interactions.length,
          tasks: visibleTasks.filter((t) => t.status !== 'Terminée').length,
          billing: quotes.length + invoices.length,
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Workspace Bar */}
        <header className="flex items-center justify-between gap-4 border-b border-[#E2E0D8] bg-white px-4 py-3.5 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu latéral"
              className="lg:hidden rounded-md border border-[#E2E0D8] p-2 text-[#101827] hover:bg-[#F4F3EF]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="font-semibold text-[#101827] truncate">
                {activeOrganization?.name ?? 'ORVEX'}
              </span>
              <span className="text-[#A9B1BE]" aria-hidden="true">
                /
              </span>
              <span className="text-[#525D70] truncate">
                {activeTab ? activeTab.label : sectionTitle[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-[#525D70] whitespace-nowrap">
              {currentUser.name} ·{' '}
              <strong className="font-medium text-[#101827]">
                {currentUser.crmRole} (simulé)
              </strong>
            </span>
            <span className="text-xs font-medium text-[#0E7C70] border border-[#32CDBB]/60 bg-[#32CDBB]/12 rounded-md px-2.5 py-1 whitespace-nowrap">
              Données d’exemple
            </span>
          </div>
        </header>

        {/* Workspace Open Record Tabs Strip */}
        <RecordTabsBar
          activeSection={activeSection}
          openTabs={openTabs}
          activeTabKey={activeTabKey}
          onSelectDirectory={() => setActiveTabKey(null)}
          onSelectTab={(key) => setActiveTabKey(key)}
          onCloseTab={handleCloseTab}
          onCloseAllTabs={handleCloseAllTabs}
        />

        {/* Main CRM Viewport */}
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-7">
          <div className="mx-auto max-w-[1220px]">
            {isPrivateView && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E0D8] bg-white px-4 py-2.5 text-xs text-[#525D70]">
                <div className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-[#0E7C70] shrink-0" />
                  <span>
                    <strong className="text-[#101827]">Vue privée active</strong> (
                    {currentUser.name} · Utilisateur) : seuls vos prospects, opportunités
                    et tâches (responsable ou observateur) sont affichés.
                  </span>
                </div>
                <span className="text-[#0E7C70] font-medium">
                  Permissions simulées (sans auth réelle)
                </span>
              </div>
            )}

            {loading && organizations.length === 0 ? (
              <div className="space-y-4">
                <div className="h-8 w-56 rounded-lg bg-[#E2E0D8]/60" />
                <div className="h-64 rounded-xl border border-[#E2E0D8] bg-white" />
              </div>
            ) : activeTab ? (
              <RecordSheet
                tab={activeTab}
                organizationId={activeOrganizationId}
                currentUser={currentUser}
                companies={companies}
                individuals={individuals}
                contacts={contacts}
                links={links}
                interactions={interactions}
                leads={visibleLeads}
                opportunities={visibleOpportunities}
                tasks={visibleTasks}
                teamMembers={teamMembers}
                portalAccounts={portalAccounts}
                portalMessagesByAccount={portalMessagesByAccount}
                quotes={quotes}
                invoices={invoices}
                payments={payments}
                onBackToList={() => setActiveTabKey(null)}
                onOpenRecord={handleOpenRecord}
                onLinkContactToCompany={handleLinkContactToCompany}
                onRemoveLink={handleRemoveLink}
                onCreateInteraction={handleCreateInteraction}
                onUpdateOpportunityStage={handleUpdateOpportunityStage}
                onConvertLead={handleConvertLead}
                onCreateTask={handleCreateTask}
                onUpdateTaskStatus={handleUpdateTaskStatus}
                onUpdatePortalAccountStatus={handleUpdatePortalAccountStatus}
                onCreatePortalAccount={handleCreatePortalAccount}
                onSendEnterpriseMessage={handleSendEnterpriseMessage}
                onOpenClientPortal={handleOpenClientPortal}
                onCreateQuoteFromOpportunity={handleCreateQuoteFromOpportunity}
                onConvertQuoteToInvoice={handleConvertQuoteToInvoice}
                onOpenBillingModule={() => handleSelectSection('billing')}
              />
            ) : activeSection === 'overview' && activeOrganization ? (
              <OverviewView
                organization={activeOrganization}
                companies={companies}
                individuals={individuals}
                contacts={contacts}
                links={links}
                leads={visibleLeads}
                opportunities={visibleOpportunities}
                interactions={interactions}
                tasks={visibleTasks}
                teamMembers={teamMembers}
                onNavigateSection={handleSelectSection}
                onOpenRecord={handleOpenRecord}
              />
            ) : activeSection === 'companies' ? (
              <CompaniesDirectoryView
                companies={companies}
                links={links}
                onOpenRecord={handleOpenRecord}
                onCreateClick={() => setCreateModalKind('company')}
              />
            ) : activeSection === 'individuals' ? (
              <IndividualsDirectoryView
                individuals={individuals}
                onOpenRecord={handleOpenRecord}
                onCreateClick={() => setCreateModalKind('individual')}
              />
            ) : activeSection === 'contacts' ? (
              <ContactsDirectoryView
                contacts={contacts}
                companies={companies}
                links={links}
                onOpenRecord={handleOpenRecord}
                onCreateClick={() => setCreateModalKind('contact')}
              />
            ) : activeSection === 'pipeline' ? (
              <PipelineView
                organizationId={activeOrganizationId}
                leads={visibleLeads}
                opportunities={visibleOpportunities}
                companies={companies}
                contacts={contacts}
                individuals={individuals}
                links={links}
                teamMembers={teamMembers}
                onOpenRecord={handleOpenRecord}
                onCreateLead={handleCreateLead}
                onUpdateLeadStatus={handleUpdateLeadStatus}
                onConvertLead={handleConvertLead}
                onCreateOpportunity={handleCreateOpportunity}
                onUpdateOpportunityStage={handleUpdateOpportunityStage}
                onCreateQuoteFromOpportunity={handleCreateQuoteFromOpportunity}
              />
            ) : activeSection === 'billing' && billingSettings ? (
              <BillingView
                organizationId={activeOrganizationId}
                organizationName={activeOrganization?.name ?? 'ORVEX'}
                settings={billingSettings}
                catalog={catalogItems}
                quotes={quotes}
                invoices={invoices}
                payments={payments}
                companies={companies}
                contacts={contacts}
                individuals={individuals}
                links={links}
                opportunities={visibleOpportunities}
                onOpenRecord={handleOpenRecord}
                onUpdateSettings={handleUpdateBillingSettings}
                onCreateCatalogItem={handleCreateCatalogItem}
                onToggleCatalogItem={handleToggleCatalogItem}
                onCreateQuote={handleCreateQuote}
                onCreateQuoteFromOpportunity={handleCreateQuoteFromOpportunity}
                onUpdateQuoteStatus={handleUpdateQuoteStatus}
                onConvertQuoteToInvoice={handleConvertQuoteToInvoice}
                onCreateInvoice={handleCreateInvoice}
                onUpdateInvoiceStatus={handleUpdateInvoiceStatus}
                onRecordManualPayment={handleRecordManualPayment}
              />
            ) : activeSection === 'interactions' ? (
              <InteractionsView
                organizationId={activeOrganizationId}
                interactions={interactions}
                companies={companies}
                contacts={contacts}
                individuals={individuals}
                links={links}
                onOpenRecord={handleOpenRecord}
                onCreateInteraction={handleCreateInteraction}
              />
            ) : activeSection === 'tasks' ? (
              <TasksView
                organizationId={activeOrganizationId}
                tasks={visibleTasks}
                teamMembers={teamMembers}
                companies={companies}
                individuals={individuals}
                contacts={contacts}
                onOpenRecord={handleOpenRecord}
                onCreateTask={handleCreateTask}
                onUpdateTaskStatus={handleUpdateTaskStatus}
              />
            ) : (
              portalConfig && (
                <AdminPortalView
                  organizationId={activeOrganizationId}
                  currentUser={currentUser}
                  teamMembers={teamMembers}
                  portalConfig={portalConfig}
                  portalAccounts={portalAccounts}
                  companies={companies}
                  contacts={contacts}
                  individuals={individuals}
                  links={links}
                  portalMessagesByAccount={portalMessagesByAccount}
                  onSavePortalConfig={handleSavePortalConfig}
                  onUpdatePortalAccountStatus={handleUpdatePortalAccountStatus}
                  onCreatePortalAccount={handleCreatePortalAccount}
                  onSendEnterpriseMessage={handleSendEnterpriseMessage}
                  onUpdateMemberRole={handleUpdateMemberRole}
                  onOpenClientPortal={handleOpenClientPortal}
                />
              )
            )}
          </div>
        </main>
      </div>

      <CreateEntityModal
        kind={createModalKind}
        organizationId={activeOrganizationId}
        companies={companies}
        onClose={() => setCreateModalKind(null)}
        onCreateCompany={handleCreateCompany}
        onCreateIndividual={handleCreateIndividual}
        onCreateContact={handleCreateContact}
      />
    </div>
  );
}
