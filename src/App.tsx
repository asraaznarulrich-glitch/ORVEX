import { useCallback, useEffect, useState } from 'react';
import { Lock, Menu } from 'lucide-react';
import { AdminPortalView } from './components/AdminPortalView';
import { AuthGateway, CreateOrganizationModal } from './components/AuthGateway';
import { AccountingView } from './components/AccountingView';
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
import { ProjectsView } from './components/ProjectsView';
import { RecordSheet } from './components/RecordSheet';
import { RecordTabsBar } from './components/RecordTabsBar';
import { Sidebar } from './components/Sidebar';
import { StatusAndLogsView } from './components/StatusAndLogsView';
import { TasksView } from './components/TasksView';
import { isSupabaseConfigured } from './lib/supabaseClient';
import { accountingRepository } from './services/accountingRepository';
import { authService } from './services/authService';
import { billingRepository } from './services/billingRepository';
import { crmRepository } from './services/crmRepository';
import { projectsRepository } from './services/projectsRepository';
import {
  AccountingAttachment,
  AccountingCategory,
  AccountingEntry,
  AccountingReconciliation,
  AccountingSettings,
  AccountingSupplier,
  CreateAccountingCategoryInput,
  CreateAccountingEntryInput,
  CreateAccountingSupplierInput,
  ReconcileEntryInput,
  UpdateDraftAccountingEntryInput,
  UploadAccountingAttachmentInput,
} from './types/accounting';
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
  AuditLogEntry,
  AuthUserSummary,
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
  OrganizationInvitation,
  PortalAccessStatus,
  PortalConfig,
  PortalMessage,
  RecordEntityType,
  TaskStatus,
  TeamMember,
} from './types/crm';
import {
  AssignProjectMemberInput,
  CreateMilestoneInput,
  CreateProjectFromQuoteInput,
  CreateProjectInput,
  CreateProjectTaskInput,
  LogTimeEntryInput,
  MilestoneStatus,
  Project,
  ProjectMilestone,
  ProjectStatus,
  ProjectTeamMember,
  TimeEntry,
} from './types/projects';

export default function App() {
  const isSupabaseMode = isSupabaseConfigured;

  const [authReady, setAuthReady] = useState<boolean>(!isSupabaseMode);
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [passwordRecovery, setPasswordRecovery] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.location.hash === '#/reset-password'
  );
  const [initialInviteToken] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('invite') ?? '';
  });
  const [createOrgModalOpen, setCreateOrgModalOpen] = useState(false);

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeOrganizationId, setActiveOrganizationId] = useState<string>(
    isSupabaseMode ? '' : 'org_orvex_paris'
  );
  const [claimedPortalAccounts, setClaimedPortalAccounts] = useState<
    ClientPortalAccount[]
  >([]);

  const [companies, setCompanies] = useState<Company[]>([]);
  const [individuals, setIndividuals] = useState<Individual[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [links, setLinks] = useState<ContactCompanyLink[]>([]);
  const [interactions, setInteractions] = useState<CrmInteraction[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitation[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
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
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectMilestones, setProjectMilestones] = useState<ProjectMilestone[]>([]);
  const [projectMembers, setProjectMembers] = useState<ProjectTeamMember[]>([]);
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [accountingSettings, setAccountingSettings] =
    useState<AccountingSettings | null>(null);
  const [accountingCategories, setAccountingCategories] = useState<
    AccountingCategory[]
  >([]);
  const [accountingSuppliers, setAccountingSuppliers] = useState<
    AccountingSupplier[]
  >([]);
  const [accountingEntries, setAccountingEntries] = useState<AccountingEntry[]>(
    []
  );
  const [accountingAttachments, setAccountingAttachments] = useState<
    AccountingAttachment[]
  >([]);
  const [accountingReconciliations, setAccountingReconciliations] = useState<
    AccountingReconciliation[]
  >([]);
  const [accountingAuditLogs, setAccountingAuditLogs] = useState<AuditLogEntry[]>(
    []
  );
  const [pendingProjectId, setPendingProjectId] = useState<string | null>(null);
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
  const [publicStatusView, setPublicStatusView] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    (window.location.hash === '#/statut' || window.location.pathname === '/statut')
  );

  const bootstrapSupabaseAccess = useCallback(async () => {
    if (!isSupabaseMode) return;
    setLoading(true);
    try {
      const { user } = await authService.getSession();
      setAuthUser(user);
      if (!user) {
        setOrganizations([]);
        setActiveOrganizationId('');
        setClaimedPortalAccounts([]);
        return;
      }

      if (initialInviteToken) {
        try {
          const joined = await authService.acceptInvitation(initialInviteToken);
          if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', window.location.pathname + window.location.hash);
          }
          setActiveOrganizationId(joined.organizationId);
        } catch {
          // L'utilisateur peut encore saisir ou corriger le jeton manuellement
        }
      }

      const [orgs, claimed] = await Promise.all([
        crmRepository.listOrganizations(),
        authService.claimAndListClientPortalAccounts().catch(() => []),
      ]);
      setOrganizations(orgs);
      setClaimedPortalAccounts(claimed);

      if (orgs.length > 0) {
        setActiveOrganizationId((prev) =>
          orgs.some((o) => o.id === prev) ? prev : orgs[0].id
        );
      } else {
        setActiveOrganizationId('');
        if (claimed.length > 0) {
          setViewMode('client_portal');
          setActivePortalAccountId((prev) =>
            claimed.some((a) => a.id === prev) ? prev : claimed[0].id
          );
        }
      }
    } finally {
      setAuthReady(true);
      setLoading(false);
    }
  }, [initialInviteToken, isSupabaseMode]);

  useEffect(() => {
    if (!isSupabaseMode) return;
    void bootstrapSupabaseAccess();
    const unsubscribe = authService.onAuthStateChange((event, user) => {
      setAuthUser(user);
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true);
      } else if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        setPasswordRecovery(false);
        void bootstrapSupabaseAccess();
      } else if (event === 'SIGNED_OUT') {
        setPasswordRecovery(false);
        setOrganizations([]);
        setActiveOrganizationId('');
        setClaimedPortalAccounts([]);
        setPortalSnapshot(null);
      }
    });
    return unsubscribe;
  }, [bootstrapSupabaseAccess, isSupabaseMode]);

  const loadOrganizationData = useCallback(
    async (orgId: string) => {
      if (!orgId) {
        setLoading(false);
        return;
      }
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
          pProjects,
          pMilestones,
          pMembers,
          pTimeEntries,
          aSettings,
          aCategories,
          aSuppliers,
          aEntries,
          aAttachments,
          aReconciliations,
          aAuditLogs,
          orgInvs,
          orgAudits,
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
          projectsRepository.listProjects(orgId),
          projectsRepository.listMilestones(orgId),
          projectsRepository.listProjectTeamMembers(orgId),
          projectsRepository.listTimeEntries(orgId),
          accountingRepository.getSettings(orgId),
          accountingRepository.listCategories(orgId),
          accountingRepository.listSuppliers(orgId),
          accountingRepository.listEntries(orgId),
          accountingRepository.listAttachments(orgId),
          accountingRepository.listReconciliations(orgId),
          accountingRepository.listAccountingAuditLogs(orgId),
          isSupabaseMode ? authService.listInvitations(orgId).catch(() => []) : Promise.resolve([]),
          isSupabaseMode ? authService.listAuditLogs(orgId).catch(() => []) : Promise.resolve([]),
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
        setInvitations(orgInvs);
        setAuditLogs(orgAudits);
        setPortalConfig(pConfig);
        setPortalAccounts(pAccounts);
        setPortalMessagesByAccount(Object.fromEntries(messageEntries));
        setBillingSettings(bSettings);
        setCatalogItems(bCatalog);
        setQuotes(bQuotes);
        setInvoices(bInvoices);
        setPayments(bPayments);
        setProjects(pProjects);
        setProjectMilestones(pMilestones);
        setProjectMembers(pMembers);
        setTimeEntries(pTimeEntries);
        setAccountingSettings(aSettings);
        setAccountingCategories(aCategories);
        setAccountingSuppliers(aSuppliers);
        setAccountingEntries(aEntries);
        setAccountingAttachments(aAttachments);
        setAccountingReconciliations(aReconciliations);
        setAccountingAuditLogs(aAuditLogs);

        setActiveUserId((prev) => {
          if (isSupabaseMode && authUser) {
            const matched = members.find((m) => m.userId === authUser.id);
            if (matched) return matched.id;
          }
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
    },
    [authUser, isSupabaseMode]
  );

  useEffect(() => {
    if (isSupabaseMode && (!authReady || !authUser || !activeOrganizationId)) {
      return;
    }
    void loadOrganizationData(activeOrganizationId);
  }, [activeOrganizationId, authReady, authUser, isSupabaseMode, loadOrganizationData]);

  useEffect(() => {
    let cancelled = false;
    async function loadSnapshot() {
      const targetList =
        isSupabaseMode && organizations.length === 0
          ? claimedPortalAccounts
          : portalAccounts;
      const targetAcc = targetList.find((a) => a.id === activePortalAccountId);
      const targetOrgId = targetAcc?.organizationId || activeOrganizationId;

      if (!activePortalAccountId || !targetOrgId) {
        if (!cancelled) setPortalSnapshot(null);
        return;
      }
      const snap = await crmRepository.getClientPortalSnapshot(
        targetOrgId,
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
    claimedPortalAccounts,
    isSupabaseMode,
    organizations.length,
    portalConfig,
    portalAccounts,
    portalMessagesByAccount,
  ]);

  useEffect(() => {
    if (typeof window !== 'undefined' && !passwordRecovery) {
      const targetHash = publicStatusView
        ? '#/statut'
        : viewMode === 'client_portal'
          ? '#/portail'
          : '#/';
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    }
  }, [passwordRecovery, publicStatusView, viewMode]);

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
    const allAccounts =
      isSupabaseMode && organizations.length === 0
        ? claimedPortalAccounts
        : portalAccounts;
    const account = allAccounts.find((a) => a.id === portalAccountId);
    const targetOrgId = account?.organizationId || activeOrganizationId;
    await crmRepository.sendPortalMessage({
      organizationId: targetOrgId,
      portalAccountId,
      senderType: 'Client',
      senderName: account?.displayName ?? 'Client',
      body,
    });
    if (isSupabaseMode && organizations.length === 0) {
      const snap = await crmRepository.getClientPortalSnapshot(
        targetOrgId,
        portalAccountId
      );
      setPortalSnapshot(snap);
    } else {
      await loadOrganizationData(activeOrganizationId);
    }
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

  const handleCreateInvitation = async (params: {
    email: string;
    roleTitle: string;
    crmRole: CrmUserRole;
  }) => {
    await authService.createInvitation({
      organizationId: activeOrganizationId,
      ...params,
    });
    await loadOrganizationData(activeOrganizationId);
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    await authService.revokeInvitation(activeOrganizationId, invitationId);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleSignOut = async () => {
    await authService.signOut();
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

  const handleCreateProject = async (input: CreateProjectInput): Promise<Project> => {
    const created = await projectsRepository.createProject(input);
    await loadOrganizationData(activeOrganizationId);
    return created;
  };

  const handleCreateProjectFromQuote = async (
    input: CreateProjectFromQuoteInput
  ): Promise<Project> => {
    const created = await projectsRepository.createProjectFromAcceptedQuote(input);
    await loadOrganizationData(activeOrganizationId);
    return created;
  };

  const handleCreateProjectFromBillingQuote = async (quoteId: string) => {
    const created = await handleCreateProjectFromQuote({
      organizationId: activeOrganizationId,
      quoteId,
      leadMemberId: currentUser.id,
    });
    setPendingProjectId(created.id);
    setActiveSection('projects');
    setActiveTabKey(null);
  };

  const handleUpdateProjectStatus = async (
    projectId: string,
    status: ProjectStatus
  ) => {
    await projectsRepository.updateProjectStatus(
      activeOrganizationId,
      projectId,
      status
    );
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateMilestone = async (input: CreateMilestoneInput) => {
    await projectsRepository.createMilestone(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleUpdateMilestoneStatus = async (
    milestoneId: string,
    status: MilestoneStatus
  ) => {
    await projectsRepository.updateMilestoneStatus(
      activeOrganizationId,
      milestoneId,
      status
    );
    await loadOrganizationData(activeOrganizationId);
  };

  const handleAssignProjectMember = async (input: AssignProjectMemberInput) => {
    await projectsRepository.assignProjectMember(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleRemoveProjectMember = async (projectTeamMemberId: string) => {
    await projectsRepository.removeProjectMember(
      activeOrganizationId,
      projectTeamMemberId
    );
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateProjectTask = async (input: CreateProjectTaskInput) => {
    await projectsRepository.createProjectTask(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleUpdateProjectTaskStatus = async (
    taskId: string,
    status: TaskStatus
  ) => {
    await projectsRepository.updateProjectTaskStatus(
      activeOrganizationId,
      taskId,
      status
    );
    await loadOrganizationData(activeOrganizationId);
  };

  const handleLogTimeEntry = async (input: LogTimeEntryInput) => {
    await projectsRepository.logTimeEntry(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleUpdateAccountingSettings = async (next: AccountingSettings) => {
    await accountingRepository.updateSettings(activeOrganizationId, next);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateAccountingCategory = async (
    input: CreateAccountingCategoryInput
  ) => {
    await accountingRepository.createCategory(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleToggleAccountingCategory = async (
    categoryId: string,
    isActive: boolean
  ) => {
    await accountingRepository.toggleCategoryActive(
      activeOrganizationId,
      categoryId,
      isActive
    );
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateAccountingSupplier = async (
    input: CreateAccountingSupplierInput
  ) => {
    await accountingRepository.createSupplier(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateAccountingEntry = async (
    input: CreateAccountingEntryInput,
    pendingFile?: File | null
  ) => {
    if (pendingFile) {
      const draft = await accountingRepository.createEntry({
        ...input,
        status: 'Brouillon',
      });
      await accountingRepository.addAttachment({
        organizationId: input.organizationId,
        entryId: draft.id,
        fileName: pendingFile.name,
        mimeType: pendingFile.type || 'application/octet-stream',
        fileSizeBytes: pendingFile.size,
        file: pendingFile,
        uploadedByMemberId: input.validatedByMemberId ?? currentUser.id,
      });
      if (input.status === 'Validée') {
        await accountingRepository.validateEntry(
          input.organizationId,
          draft.id,
          input.validatedByMemberId ?? currentUser.id
        );
      }
    } else {
      await accountingRepository.createEntry({
        ...input,
        validatedByMemberId:
          input.status === 'Validée'
            ? input.validatedByMemberId ?? currentUser.id
            : undefined,
      });
    }
    await loadOrganizationData(activeOrganizationId);
  };

  const handleUpdateAccountingDraftEntry = async (
    input: UpdateDraftAccountingEntryInput
  ) => {
    await accountingRepository.updateDraftEntry(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleValidateAccountingEntry = async (entryId: string) => {
    await accountingRepository.validateEntry(
      activeOrganizationId,
      entryId,
      currentUser.id
    );
    await loadOrganizationData(activeOrganizationId);
  };

  const handleReverseAccountingEntry = async (entryId: string, reason: string) => {
    await accountingRepository.reverseEntry({
      organizationId: activeOrganizationId,
      entryId,
      reason,
      memberId: currentUser.id,
    });
    await loadOrganizationData(activeOrganizationId);
  };

  const handleAddAccountingAttachment = async (
    input: UploadAccountingAttachmentInput
  ) => {
    await accountingRepository.addAttachment(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleDeleteAccountingAttachment = async (attachmentId: string) => {
    await accountingRepository.deleteAttachment(activeOrganizationId, attachmentId);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleOpenAccountingAttachment = async (
    attachment: AccountingAttachment
  ) => {
    const url = await accountingRepository.getAttachmentAccessUrl(
      activeOrganizationId,
      attachment
    );
    if (!url || typeof document === 'undefined') {
      throw new Error(
        'Aucune URL signée ou fichier local disponible pour cette pièce justificative (donnée d’exemple sans fichier binaire).'
      );
    }
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = attachment.fileName;
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  const handleReconcileAccountingEntry = async (input: ReconcileEntryInput) => {
    await accountingRepository.reconcileEntry(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleUnreconcileAccountingEntry = async (entryId: string) => {
    await accountingRepository.unreconcileEntry(activeOrganizationId, entryId);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleOpenProjectsModule = (projectId?: string) => {
    setPendingProjectId(projectId ?? null);
    setActiveSection('projects');
    setActiveTabKey(null);
  };

  const handleOpenClientPortal = (portalAccountId?: string) => {
    if (portalAccountId) {
      setActivePortalAccountId(portalAccountId);
    }
    setViewMode('client_portal');
  };

  if (publicStatusView) {
    return (
      <StatusAndLogsView
        standalone
        isSupabaseMode={isSupabaseMode}
        onExitStandalone={() => setPublicStatusView(false)}
      />
    );
  }

  // Supabase Auth Gate (login, signup, email confirmation, password recovery, first org bootstrap)
  if (isSupabaseMode) {
    if (!authReady) {
      return (
        <div className="min-h-screen bg-[#F4F3EF] flex items-center justify-center p-6 text-sm text-[#525D70]">
          Chargement de la session ORVEX...
        </div>
      );
    }

    if (passwordRecovery) {
      return (
        <AuthGateway
          mode="password_recovery"
          authUser={authUser}
          onAuthenticated={bootstrapSupabaseAccess}
          onOrganizationCreated={async (org) => {
            setActiveOrganizationId(org.id);
            await bootstrapSupabaseAccess();
          }}
          onInvitationAccepted={async (orgId) => {
            setActiveOrganizationId(orgId);
            await bootstrapSupabaseAccess();
          }}
          onOpenStatusPage={() => setPublicStatusView(true)}
        />
      );
    }

    if (!authUser) {
      return (
        <AuthGateway
          mode="auth"
          portalIntent={viewMode === 'client_portal'}
          authUser={null}
          initialInviteToken={initialInviteToken}
          onAuthenticated={bootstrapSupabaseAccess}
          onOrganizationCreated={async (org) => {
            setActiveOrganizationId(org.id);
            await bootstrapSupabaseAccess();
          }}
          onInvitationAccepted={async (orgId) => {
            setActiveOrganizationId(orgId);
            await bootstrapSupabaseAccess();
          }}
          onSwitchToPortalLogin={() => setViewMode('client_portal')}
          onSwitchToInternalLogin={() => setViewMode('crm')}
          onOpenStatusPage={() => setPublicStatusView(true)}
        />
      );
    }

    if (organizations.length === 0) {
      if (viewMode === 'client_portal' || claimedPortalAccounts.length > 0) {
        return (
          <ClientPortalShell
            isSupabaseMode
            isEnterprisePreview={false}
            organizationName={portalSnapshot?.organizationName ?? 'ORVEX'}
            portalAccounts={claimedPortalAccounts}
            activePortalAccountId={activePortalAccountId}
            snapshot={portalSnapshot}
            onSelectPortalAccount={setActivePortalAccountId}
            onSendClientMessage={handleSendClientMessage}
            onSignOut={() => void handleSignOut()}
          />
        );
      }
      return (
        <AuthGateway
          mode="create_org"
          authUser={authUser}
          initialInviteToken={initialInviteToken}
          onAuthenticated={bootstrapSupabaseAccess}
          onOrganizationCreated={async (org) => {
            setActiveOrganizationId(org.id);
            await bootstrapSupabaseAccess();
          }}
          onInvitationAccepted={async (orgId) => {
            setActiveOrganizationId(orgId);
            await bootstrapSupabaseAccess();
          }}
          onOpenStatusPage={() => setPublicStatusView(true)}
        />
      );
    }
  }

  // Dedicated Client Portal layout & pages (completely separate from internal CRM)
  if (viewMode === 'client_portal') {
    const portalList =
      isSupabaseMode && organizations.length === 0
        ? claimedPortalAccounts
        : portalAccounts;
    return (
      <ClientPortalShell
        isSupabaseMode={isSupabaseMode}
        isEnterprisePreview={organizations.length > 0}
        organizationName={activeOrganization?.name ?? portalSnapshot?.organizationName ?? 'ORVEX'}
        portalAccounts={portalList}
        activePortalAccountId={activePortalAccountId}
        snapshot={portalSnapshot}
        onSelectPortalAccount={setActivePortalAccountId}
        onSendClientMessage={handleSendClientMessage}
        onExitPortal={() => setViewMode('crm')}
        onSignOut={isSupabaseMode ? () => void handleSignOut() : undefined}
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
    accounting: 'Comptabilité simple',
    projects: 'Projets & Tâches',
    interactions: 'Interactions',
    tasks: 'Tâches',
    admin: 'Portail & Permissions',
    status: 'État & Journaux',
  };

  return (
    <div className="flex min-h-screen bg-[#F4F3EF] text-[#101827]">
      <Sidebar
        isSupabaseMode={isSupabaseMode}
        authEmail={authUser?.email}
        organizations={organizations}
        activeOrganizationId={activeOrganizationId}
        onSelectOrganization={handleSelectOrganization}
        onCreateOrganization={
          isSupabaseMode ? () => setCreateOrgModalOpen(true) : undefined
        }
        onSignOut={isSupabaseMode ? () => void handleSignOut() : undefined}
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
          accounting: accountingEntries.length,
          projects: projects.length,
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
                {isSupabaseMode
                  ? currentUser.crmRole
                  : `${currentUser.crmRole} (simulé)`}
              </strong>
            </span>
            <span className="text-xs font-medium text-[#0E7C70] border border-[#32CDBB]/60 bg-[#32CDBB]/12 rounded-md px-2.5 py-1 whitespace-nowrap">
              {isSupabaseMode ? 'Supabase connecté' : 'Données d’exemple'}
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
                  {isSupabaseMode
                    ? 'Rôle Utilisateur (PostgreSQL RLS)'
                    : 'Permissions simulées (sans auth réelle)'}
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
                projects={projects}
                projectMilestones={projectMilestones}
                projectMembers={projectMembers}
                timeEntries={timeEntries}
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
                onOpenProjectsModule={handleOpenProjectsModule}
              />
            ) : activeSection === 'overview' && activeOrganization ? (
              <OverviewView
                isSupabaseMode={isSupabaseMode}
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
                onCreateProjectFromQuote={handleCreateProjectFromBillingQuote}
              />
            ) : activeSection === 'accounting' && accountingSettings ? (
              <AccountingView
                organizationId={activeOrganizationId}
                organizationName={activeOrganization?.name ?? 'ORVEX'}
                currentUser={currentUser}
                settings={accountingSettings}
                categories={accountingCategories}
                suppliers={accountingSuppliers}
                entries={accountingEntries}
                attachments={accountingAttachments}
                reconciliations={accountingReconciliations}
                auditLogs={accountingAuditLogs}
                companies={companies}
                contacts={contacts}
                links={links}
                onOpenRecord={handleOpenRecord}
                onUpdateSettings={handleUpdateAccountingSettings}
                onCreateCategory={handleCreateAccountingCategory}
                onToggleCategoryActive={handleToggleAccountingCategory}
                onCreateSupplier={handleCreateAccountingSupplier}
                onCreateEntry={handleCreateAccountingEntry}
                onUpdateDraftEntry={handleUpdateAccountingDraftEntry}
                onValidateEntry={handleValidateAccountingEntry}
                onReverseEntry={handleReverseAccountingEntry}
                onAddAttachment={handleAddAccountingAttachment}
                onDeleteAttachment={handleDeleteAccountingAttachment}
                onOpenAttachment={handleOpenAccountingAttachment}
                onReconcileEntry={handleReconcileAccountingEntry}
                onUnreconcileEntry={handleUnreconcileAccountingEntry}
              />
            ) : activeSection === 'projects' ? (
              <ProjectsView
                organizationId={activeOrganizationId}
                organizationName={activeOrganization?.name ?? 'ORVEX'}
                currentUser={currentUser}
                projects={projects}
                milestones={projectMilestones}
                projectMembers={projectMembers}
                tasks={visibleTasks}
                timeEntries={timeEntries}
                companies={companies}
                contacts={contacts}
                individuals={individuals}
                links={links}
                teamMembers={teamMembers}
                quotes={quotes}
                invoices={invoices}
                initialProjectId={pendingProjectId}
                onConsumeInitialProjectId={() => setPendingProjectId(null)}
                onOpenRecord={handleOpenRecord}
                onOpenBillingModule={() => handleSelectSection('billing')}
                onCreateProject={handleCreateProject}
                onCreateProjectFromQuote={handleCreateProjectFromQuote}
                onUpdateProjectStatus={handleUpdateProjectStatus}
                onCreateMilestone={handleCreateMilestone}
                onUpdateMilestoneStatus={handleUpdateMilestoneStatus}
                onAssignProjectMember={handleAssignProjectMember}
                onRemoveProjectMember={handleRemoveProjectMember}
                onCreateProjectTask={handleCreateProjectTask}
                onUpdateTaskStatus={handleUpdateProjectTaskStatus}
                onLogTimeEntry={handleLogTimeEntry}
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
            ) : activeSection === 'status' ? (
              <StatusAndLogsView
                organizationId={activeOrganizationId}
                isSupabaseMode={isSupabaseMode}
                currentUserRole={currentUser.crmRole}
              />
            ) : (
              portalConfig && (
                <AdminPortalView
                  organizationId={activeOrganizationId}
                  isSupabaseMode={isSupabaseMode}
                  currentUser={currentUser}
                  teamMembers={teamMembers}
                  invitations={invitations}
                  auditLogs={auditLogs}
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
                  onCreateInvitation={
                    isSupabaseMode ? handleCreateInvitation : undefined
                  }
                  onRevokeInvitation={
                    isSupabaseMode ? handleRevokeInvitation : undefined
                  }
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

      {isSupabaseMode && (
        <CreateOrganizationModal
          open={createOrgModalOpen}
          ownerName={authUser?.fullName}
          onClose={() => setCreateOrgModalOpen(false)}
          onCreated={async (org) => {
            setActiveOrganizationId(org.id);
            await bootstrapSupabaseAccess();
          }}
          onAcceptedInvite={async (orgId) => {
            setActiveOrganizationId(orgId);
            await bootstrapSupabaseAccess();
          }}
        />
      )}
    </div>
  );
}
