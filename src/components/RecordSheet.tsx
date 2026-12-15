import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Link2,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { Invoice, ManualPayment, Quote } from '../types/billing';
import {
  ClientPortalAccount,
  Company,
  Contact,
  ContactCompanyLink,
  CreateContactCompanyLinkInput,
  CreateInteractionInput,
  CreateTaskInput,
  CrmInteraction,
  CrmTask,
  Individual,
  InteractionChannel,
  InteractionScope,
  Lead,
  OpenRecordTab,
  Opportunity,
  OpportunityStage,
  PortalAccessStatus,
  PortalMessage,
  RecordEntityType,
  TaskStatus,
  TeamMember,
} from '../types/crm';
import {
  Project,
  ProjectMilestone,
  ProjectTeamMember,
  TimeEntry,
} from '../types/projects';
import { EntityBillingTab } from './EntityBillingTab';
import { EntityProjectsTab } from './EntityProjectsTab';
import {
  EntityPipelineTab,
  EntityPortalTab,
  EntityTasksTab,
} from './EntityTabsExtras';
import {
  AlertBanner,
  Button,
  CardSectionHeader,
  EmptyState,
  FormField,
  SurfaceCard,
  inputBaseClass,
  selectBaseClass,
} from './ui/DesignSystem';

interface RecordSheetProps {
  tab: OpenRecordTab;
  organizationId: string;
  currentUser: TeamMember;
  companies: Company[];
  individuals: Individual[];
  contacts: Contact[];
  links: ContactCompanyLink[];
  interactions: CrmInteraction[];
  leads: Lead[];
  opportunities: Opportunity[];
  tasks: CrmTask[];
  teamMembers: TeamMember[];
  portalAccounts: ClientPortalAccount[];
  portalMessagesByAccount: Record<string, PortalMessage[]>;
  quotes: Quote[];
  invoices: Invoice[];
  payments: ManualPayment[];
  projects: Project[];
  projectMilestones: ProjectMilestone[];
  projectMembers: ProjectTeamMember[];
  timeEntries: TimeEntry[];
  onBackToList: () => void;
  onOpenRecord: (
    entityType: RecordEntityType,
    entityId: string,
    label: string,
    sublabel: string
  ) => void;
  onLinkContactToCompany: (input: CreateContactCompanyLinkInput) => Promise<void>;
  onRemoveLink: (linkId: string) => Promise<void>;
  onCreateInteraction: (input: CreateInteractionInput) => Promise<void>;
  onUpdateOpportunityStage: (
    opportunityId: string,
    stage: OpportunityStage
  ) => Promise<void>;
  onConvertLead: (leadId: string) => Promise<void>;
  onCreateTask: (input: CreateTaskInput) => Promise<void>;
  onUpdateTaskStatus: (taskId: string, status: TaskStatus) => Promise<void>;
  onUpdatePortalAccountStatus: (
    portalAccountId: string,
    status: PortalAccessStatus
  ) => Promise<void>;
  onCreatePortalAccount: (params: {
    scope: InteractionScope;
    companyId?: string;
    contactId?: string;
    individualId?: string;
  }) => Promise<void>;
  onSendEnterpriseMessage: (portalAccountId: string, body: string) => Promise<void>;
  onOpenClientPortal: (portalAccountId?: string) => void;
  onCreateQuoteFromOpportunity: (opportunityId: string) => Promise<void>;
  onConvertQuoteToInvoice: (quoteId: string) => Promise<void>;
  onOpenBillingModule: () => void;
  onOpenProjectsModule: (projectId?: string) => void;
}

type CompanySubTab =
  | 'overview'
  | 'contacts'
  | 'pipeline'
  | 'billing'
  | 'projects'
  | 'interactions'
  | 'tasks'
  | 'portal';
type IndividualSubTab =
  | 'overview'
  | 'pipeline'
  | 'billing'
  | 'projects'
  | 'interactions'
  | 'tasks'
  | 'portal';
type ContactSubTab = 'overview' | 'companies' | 'pipeline' | 'interactions' | 'tasks';

export function RecordSheet({
  tab,
  organizationId,
  currentUser,
  companies,
  individuals,
  contacts,
  links,
  interactions,
  leads,
  opportunities,
  tasks,
  teamMembers,
  portalAccounts,
  portalMessagesByAccount,
  quotes,
  invoices,
  payments,
  projects,
  projectMilestones,
  projectMembers,
  timeEntries,
  onBackToList,
  onOpenRecord,
  onLinkContactToCompany,
  onRemoveLink,
  onCreateInteraction,
  onUpdateOpportunityStage,
  onConvertLead,
  onCreateTask,
  onUpdateTaskStatus,
  onUpdatePortalAccountStatus,
  onCreatePortalAccount,
  onSendEnterpriseMessage,
  onOpenClientPortal,
  onCreateQuoteFromOpportunity,
  onConvertQuoteToInvoice,
  onOpenBillingModule,
  onOpenProjectsModule,
}: RecordSheetProps) {
  const [companySubTab, setCompanySubTab] = useState<CompanySubTab>('overview');
  const [individualSubTab, setIndividualSubTab] = useState<IndividualSubTab>('overview');
  const [contactSubTab, setContactSubTab] = useState<ContactSubTab>('overview');

  // Reset sub-tab when switching between different record tabs
  useEffect(() => {
    setCompanySubTab('overview');
    setIndividualSubTab('overview');
    setContactSubTab('overview');
  }, [tab.key]);

  if (tab.entityType === 'company') {
    const company = companies.find((c) => c.id === tab.entityId);
    if (!company) {
      return <MissingRecordState onBack={onBackToList} />;
    }
    return (
      <CompanyRecordView
        key={company.id}
        company={company}
        organizationId={organizationId}
        currentUser={currentUser}
        allContacts={contacts}
        links={links}
        interactions={interactions}
        leads={leads}
        opportunities={opportunities}
        tasks={tasks}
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
        subTab={companySubTab}
        onSelectSubTab={setCompanySubTab}
        onBackToList={onBackToList}
        onOpenRecord={onOpenRecord}
        onLinkContactToCompany={onLinkContactToCompany}
        onRemoveLink={onRemoveLink}
        onCreateInteraction={onCreateInteraction}
        onUpdateOpportunityStage={onUpdateOpportunityStage}
        onConvertLead={onConvertLead}
        onCreateTask={onCreateTask}
        onUpdateTaskStatus={onUpdateTaskStatus}
        onUpdatePortalAccountStatus={onUpdatePortalAccountStatus}
        onCreatePortalAccount={onCreatePortalAccount}
        onSendEnterpriseMessage={onSendEnterpriseMessage}
        onOpenClientPortal={onOpenClientPortal}
        onCreateQuoteFromOpportunity={onCreateQuoteFromOpportunity}
        onConvertQuoteToInvoice={onConvertQuoteToInvoice}
        onOpenBillingModule={onOpenBillingModule}
        onOpenProjectsModule={onOpenProjectsModule}
      />
    );
  }

  if (tab.entityType === 'individual') {
    const individual = individuals.find((i) => i.id === tab.entityId);
    if (!individual) {
      return <MissingRecordState onBack={onBackToList} />;
    }
    return (
      <IndividualRecordView
        key={individual.id}
        individual={individual}
        organizationId={organizationId}
        currentUser={currentUser}
        interactions={interactions}
        leads={leads}
        opportunities={opportunities}
        tasks={tasks}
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
        subTab={individualSubTab}
        onSelectSubTab={setIndividualSubTab}
        onBackToList={onBackToList}
        onCreateInteraction={onCreateInteraction}
        onUpdateOpportunityStage={onUpdateOpportunityStage}
        onConvertLead={onConvertLead}
        onCreateTask={onCreateTask}
        onUpdateTaskStatus={onUpdateTaskStatus}
        onUpdatePortalAccountStatus={onUpdatePortalAccountStatus}
        onCreatePortalAccount={onCreatePortalAccount}
        onSendEnterpriseMessage={onSendEnterpriseMessage}
        onOpenClientPortal={onOpenClientPortal}
        onCreateQuoteFromOpportunity={onCreateQuoteFromOpportunity}
        onConvertQuoteToInvoice={onConvertQuoteToInvoice}
        onOpenBillingModule={onOpenBillingModule}
        onOpenProjectsModule={onOpenProjectsModule}
      />
    );
  }

  const contact = contacts.find((c) => c.id === tab.entityId);
  if (!contact) {
    return <MissingRecordState onBack={onBackToList} />;
  }
  return (
    <ContactRecordView
      key={contact.id}
      contact={contact}
      organizationId={organizationId}
      allCompanies={companies}
      links={links}
      interactions={interactions}
      leads={leads}
      opportunities={opportunities}
      tasks={tasks}
      teamMembers={teamMembers}
      subTab={contactSubTab}
      onSelectSubTab={setContactSubTab}
      onBackToList={onBackToList}
      onOpenRecord={onOpenRecord}
      onLinkContactToCompany={onLinkContactToCompany}
      onRemoveLink={onRemoveLink}
      onUpdateOpportunityStage={onUpdateOpportunityStage}
      onConvertLead={onConvertLead}
      onCreateTask={onCreateTask}
      onUpdateTaskStatus={onUpdateTaskStatus}
      onCreateQuoteFromOpportunity={onCreateQuoteFromOpportunity}
    />
  );
}

function MissingRecordState({ onBack }: { onBack: () => void }) {
  return (
    <SurfaceCard padded>
      <EmptyState
        title="Cette fiche n’est plus disponible dans l’organisation active."
        action={
          <Button variant="secondary" size="sm" onClick={onBack}>
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Retour à la liste</span>
          </Button>
        }
      />
    </SurfaceCard>
  );
}

/* ============================================================================
 * 1. FICHE ENTREPRISE (ONGLETS : APERÇU / CONTACTS / PIPELINE / B2B / TÂCHES / PORTAIL)
 * ========================================================================== */

interface CompanyRecordViewProps {
  company: Company;
  organizationId: string;
  currentUser: TeamMember;
  allContacts: Contact[];
  links: ContactCompanyLink[];
  interactions: CrmInteraction[];
  leads: Lead[];
  opportunities: Opportunity[];
  tasks: CrmTask[];
  teamMembers: TeamMember[];
  portalAccounts: ClientPortalAccount[];
  portalMessagesByAccount: Record<string, PortalMessage[]>;
  quotes: Quote[];
  invoices: Invoice[];
  payments: ManualPayment[];
  projects: Project[];
  projectMilestones: ProjectMilestone[];
  projectMembers: ProjectTeamMember[];
  timeEntries: TimeEntry[];
  subTab: CompanySubTab;
  onSelectSubTab: (tab: CompanySubTab) => void;
  onBackToList: () => void;
  onOpenRecord: RecordSheetProps['onOpenRecord'];
  onLinkContactToCompany: RecordSheetProps['onLinkContactToCompany'];
  onRemoveLink: RecordSheetProps['onRemoveLink'];
  onCreateInteraction: RecordSheetProps['onCreateInteraction'];
  onUpdateOpportunityStage: RecordSheetProps['onUpdateOpportunityStage'];
  onConvertLead: RecordSheetProps['onConvertLead'];
  onCreateTask: RecordSheetProps['onCreateTask'];
  onUpdateTaskStatus: RecordSheetProps['onUpdateTaskStatus'];
  onUpdatePortalAccountStatus: RecordSheetProps['onUpdatePortalAccountStatus'];
  onCreatePortalAccount: RecordSheetProps['onCreatePortalAccount'];
  onSendEnterpriseMessage: RecordSheetProps['onSendEnterpriseMessage'];
  onOpenClientPortal: RecordSheetProps['onOpenClientPortal'];
  onCreateQuoteFromOpportunity: RecordSheetProps['onCreateQuoteFromOpportunity'];
  onConvertQuoteToInvoice: RecordSheetProps['onConvertQuoteToInvoice'];
  onOpenBillingModule: RecordSheetProps['onOpenBillingModule'];
  onOpenProjectsModule: RecordSheetProps['onOpenProjectsModule'];
}

function CompanyRecordView({
  company,
  organizationId,
  currentUser,
  allContacts,
  links,
  interactions,
  leads,
  opportunities,
  tasks,
  teamMembers,
  portalAccounts,
  portalMessagesByAccount,
  quotes,
  invoices,
  payments,
  projects,
  projectMilestones,
  projectMembers,
  timeEntries,
  subTab,
  onSelectSubTab,
  onBackToList,
  onOpenRecord,
  onLinkContactToCompany,
  onRemoveLink,
  onCreateInteraction,
  onUpdateOpportunityStage,
  onConvertLead,
  onCreateTask,
  onUpdateTaskStatus,
  onUpdatePortalAccountStatus,
  onCreatePortalAccount,
  onSendEnterpriseMessage,
  onOpenClientPortal,
  onCreateQuoteFromOpportunity,
  onConvertQuoteToInvoice,
  onOpenBillingModule,
  onOpenProjectsModule,
}: CompanyRecordViewProps) {
  const companyLinks = links.filter((l) => l.companyId === company.id);
  const linkedContacts = companyLinks
    .map((link) => {
      const contact = allContacts.find((c) => c.id === link.contactId);
      return contact ? { link, contact } : null;
    })
    .filter((item): item is { link: ContactCompanyLink; contact: Contact } => item !== null);

  const availableContacts = allContacts.filter(
    (c) => !companyLinks.some((l) => l.contactId === c.id)
  );

  const companyInteractions = interactions.filter(
    (i) => i.scope === 'B2B' && i.companyId === company.id
  );
  const companyLeads = leads.filter(
    (l) => l.segment === 'B2B' && l.companyId === company.id
  );
  const companyOpportunities = opportunities.filter(
    (o) => o.segment === 'B2B' && o.companyId === company.id
  );
  const companyTasks = tasks.filter(
    (t) => t.linkedEntityType === 'company' && t.linkedEntityId === company.id
  );
  const companyQuotes = quotes.filter(
    (q) => q.segment === 'B2B' && q.companyId === company.id
  );
  const companyInvoices = invoices.filter(
    (inv) => inv.segment === 'B2B' && inv.companyId === company.id
  );
  const companyProjects = projects.filter(
    (p) => p.segment === 'B2B' && p.companyId === company.id
  );

  // Link contact form
  const [selectedContactId, setSelectedContactId] = useState(availableContacts[0]?.id ?? '');
  const [roleInput, setRoleInput] = useState('');
  const [deptInput, setDeptInput] = useState('');
  const [isPrimaryInput, setIsPrimaryInput] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  // Interaction B2B form
  const [b2bContactId, setB2bContactId] = useState(linkedContacts[0]?.contact.id ?? '');
  const [b2bChannel, setB2bChannel] = useState<InteractionChannel>('Email');
  const [b2bSubject, setB2bSubject] = useState('');
  const [b2bSummary, setB2bSummary] = useState('');
  const [b2bError, setB2bError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedContactId(availableContacts[0]?.id ?? '');
  }, [company.id, availableContacts.length]);

  useEffect(() => {
    if (!linkedContacts.some((lc) => lc.contact.id === b2bContactId)) {
      setB2bContactId(linkedContacts[0]?.contact.id ?? '');
    }
  }, [company.id, linkedContacts.length, b2bContactId]);

  const handleAddContactLink = async (e: FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    if (!selectedContactId || !roleInput.trim()) {
      setLinkError('Veuillez sélectionner un contact et saisir son rôle dans cette entreprise.');
      return;
    }
    try {
      await onLinkContactToCompany({
        organizationId,
        companyId: company.id,
        contactId: selectedContactId,
        role: roleInput.trim(),
        department: deptInput.trim() || 'Général',
        isPrimary: isPrimaryInput,
      });
      setRoleInput('');
      setDeptInput('');
      setIsPrimaryInput(false);
    } catch (err) {
      setLinkError(
        err instanceof Error ? err.message : 'Erreur lors du rattachement du contact.'
      );
    }
  };

  const handleDetachContact = async (linkId: string) => {
    setLinkError(null);
    try {
      await onRemoveLink(linkId);
    } catch (err) {
      setLinkError(
        err instanceof Error ? err.message : 'Impossible de détacher ce contact.'
      );
    }
  };

  const handleAddB2BInteraction = async (e: FormEvent) => {
    e.preventDefault();
    setB2bError(null);
    if (!b2bContactId) {
      setB2bError(
        'Erreur B2B : vous devez sélectionner un contact associé à cette entreprise.'
      );
      return;
    }
    try {
      await onCreateInteraction({
        organizationId,
        scope: 'B2B',
        companyId: company.id,
        contactId: b2bContactId,
        channel: b2bChannel,
        subject: b2bSubject.trim(),
        summary: b2bSummary.trim(),
        occurredAt: new Date().toISOString().slice(0, 10),
        authorName: currentUser.name || 'Équipe ORVEX',
      });
      setB2bSubject('');
      setB2bSummary('');
    } catch (err) {
      setB2bError(
        err instanceof Error
          ? err.message
          : 'Erreur B2B lors de l’enregistrement de l’interaction.'
      );
    }
  };

  const formatRevenue = (amount: number) =>
    new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(amount);

  return (
    <div className="space-y-6">
      {/* Record Header */}
      <SurfaceCard padded>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={onBackToList}
              className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#525D70] hover:text-[#101827] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Retour à la liste
            </button>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#0E7C70] font-medium">
              <Building2 className="h-4 w-4" />
              <span>Fiche Entreprise (B2B)</span>
              <span aria-hidden="true">·</span>
              <span>{company.status}</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#101827]">
              {company.name}
            </h1>
            <p className="mt-1 text-sm text-[#525D70]">
              {company.legalName} <span aria-hidden="true">·</span> {company.industry}{' '}
              <span aria-hidden="true">·</span> {company.city}
            </p>
          </div>

          <div className="text-left sm:text-right space-y-1 font-mono text-xs text-[#525D70] tabular-nums">
            <div>SIRET : {company.siret}</div>
            <div>Effectif : {company.employeeCount} pers.</div>
            <div>CA annuel : {formatRevenue(company.annualRevenueEur)}</div>
          </div>
        </div>

        {/* Internal sheet tabs */}
        <div
          role="tablist"
          aria-label="Onglets de la fiche entreprise"
          className="mt-6 flex items-center gap-1 border-t border-[#E2E0D8] pt-4 overflow-x-auto orvex-scroll"
        >
          <SheetTabButton
            active={subTab === 'overview'}
            onClick={() => onSelectSubTab('overview')}
            label="Aperçu"
          />
          <SheetTabButton
            active={subTab === 'contacts'}
            onClick={() => onSelectSubTab('contacts')}
            label={`Contacts associés (${linkedContacts.length})`}
          />
          <SheetTabButton
            active={subTab === 'pipeline'}
            onClick={() => onSelectSubTab('pipeline')}
            label={`Pipeline & Prospects (${companyOpportunities.length + companyLeads.length})`}
          />
          <SheetTabButton
            active={subTab === 'billing'}
            onClick={() => onSelectSubTab('billing')}
            label={`Ventes & Facturation (${companyQuotes.length + companyInvoices.length})`}
          />
          <SheetTabButton
            active={subTab === 'projects'}
            onClick={() => onSelectSubTab('projects')}
            label={`Projets (${companyProjects.length})`}
          />
          <SheetTabButton
            active={subTab === 'interactions'}
            onClick={() => onSelectSubTab('interactions')}
            label={`Interactions B2B (${companyInteractions.length})`}
          />
          <SheetTabButton
            active={subTab === 'tasks'}
            onClick={() => onSelectSubTab('tasks')}
            label={`Tâches (${companyTasks.length})`}
          />
          <SheetTabButton
            active={subTab === 'portal'}
            onClick={() => onSelectSubTab('portal')}
            label={`Portail & Accès (${
              portalAccounts.filter(
                (a) => a.scope === 'B2B' && a.companyId === company.id
              ).length
            })`}
          />
        </div>
      </SurfaceCard>

      {/* Sub-tab Content */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <SurfaceCard padded className="lg:col-span-2 space-y-5">
            <h2 className="text-base font-semibold text-[#101827]">
              Informations générales
            </h2>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#E2E0D8] pt-4 text-sm">
              <div>
                <dt className="text-xs text-[#525D70]">Raison sociale</dt>
                <dd className="mt-1 font-medium text-[#101827]">{company.legalName}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">SIRET</dt>
                <dd className="mt-1 font-mono text-[#101827] tabular-nums">
                  {company.siret}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Secteur</dt>
                <dd className="mt-1 text-[#101827]">{company.industry}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Localisation</dt>
                <dd className="mt-1 text-[#101827]">
                  {company.city}, {company.country}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Email général</dt>
                <dd className="mt-1 text-[#101827] break-all">{company.email || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Téléphone standard</dt>
                <dd className="mt-1 font-mono text-[#101827] tabular-nums">
                  {company.phone || '—'}
                </dd>
              </div>
            </dl>
            <div className="border-t border-[#E2E0D8] pt-4">
              <h3 className="text-xs font-medium text-[#525D70]">Notes internes de compte</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#101827]">
                {company.notes || 'Aucune note saisie.'}
              </p>
            </div>
          </SurfaceCard>

          <SurfaceCard padded className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#101827]">
                Interlocuteurs clés
              </h2>
              <button
                type="button"
                onClick={() => onSelectSubTab('contacts')}
                className="text-xs font-medium text-[#0E7C70] hover:underline"
              >
                Gérer
              </button>
            </div>
            {linkedContacts.length === 0 ? (
              <p className="text-sm text-[#525D70]">
                Aucun contact rattaché à cette entreprise.
              </p>
            ) : (
              <ul className="divide-y divide-[#E2E0D8]">
                {linkedContacts.map(({ link, contact }) => (
                  <li key={link.id} className="py-3 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenRecord(
                          'contact',
                          contact.id,
                          `${contact.firstName} ${contact.lastName}`,
                          'Contact'
                        )
                      }
                      className="text-sm font-semibold text-[#101827] hover:text-[#0E7C70] transition-colors text-left"
                    >
                      {contact.firstName} {contact.lastName}
                    </button>
                    <p className="text-xs text-[#525D70]">
                      {link.role} <span aria-hidden="true">·</span> {link.department}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </SurfaceCard>
        </div>
      )}

      {subTab === 'contacts' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <SurfaceCard className="lg:col-span-2">
            <CardSectionHeader
              title={`Contacts rattachés et rôles dans ${company.name}`}
              description="Un contact peut également exercer d’autres rôles dans d’autres entreprises."
            />

            {linkError && (
              <div className="px-6 pt-4">
                <AlertBanner tone="error">{linkError}</AlertBanner>
              </div>
            )}

            {linkedContacts.length === 0 ? (
              <EmptyState
                title="Aucun contact associé pour le moment."
                description="Utilisez le formulaire ci-contre pour en rattacher un."
              />
            ) : (
              <div className="divide-y divide-[#E2E0D8]">
                {linkedContacts.map(({ link, contact }) => (
                  <div
                    key={link.id}
                    className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[#FAF9F6] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenRecord(
                              'contact',
                              contact.id,
                              `${contact.firstName} ${contact.lastName}`,
                              'Contact'
                            )
                          }
                          className="inline-flex items-center gap-1 text-sm font-semibold text-[#101827] hover:text-[#0E7C70]"
                        >
                          {contact.firstName} {contact.lastName}
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                        {link.isPrimary && (
                          <span className="text-[11px] font-medium text-[#0E7C70]">
                            · Référent principal
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#101827] font-medium">
                        {link.role}{' '}
                        <span className="font-normal text-[#525D70]">
                          · {link.department} · depuis {link.since}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-[#525D70] font-mono tabular-nums break-all">
                        {contact.email} · {contact.phone}
                      </p>
                    </div>

                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => void handleDetachContact(link.id)}
                      className="self-start sm:self-auto"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Détacher</span>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          {/* Associate existing contact form */}
          <SurfaceCard padded className="self-start">
            <form onSubmit={handleAddContactLink} className="space-y-4">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-[#0E7C70]" />
                <h3 className="text-sm font-semibold text-[#101827]">
                  Associer un contact
                </h3>
              </div>
              {availableContacts.length === 0 ? (
                <p className="text-xs text-[#525D70]">
                  Tous les contacts de cette organisation sont déjà associés à {company.name}.
                </p>
              ) : (
                <>
                  <FormField label="Contact existant" required>
                    <select
                      required
                      value={selectedContactId}
                      onChange={(e) => setSelectedContactId(e.target.value)}
                      className={selectBaseClass}
                    >
                      {availableContacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.firstName} {c.lastName}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField label={`Rôle dans ${company.name}`} required>
                    <input
                      required
                      value={roleInput}
                      onChange={(e) => setRoleInput(e.target.value)}
                      placeholder="Ex. Directeur financier"
                      className={inputBaseClass}
                    />
                  </FormField>
                  <FormField label="Département">
                    <input
                      value={deptInput}
                      onChange={(e) => setDeptInput(e.target.value)}
                      placeholder="Ex. Finance & Achats"
                      className={inputBaseClass}
                    />
                  </FormField>
                  <label className="flex items-center gap-2 text-xs text-[#101827] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPrimaryInput}
                      onChange={(e) => setIsPrimaryInput(e.target.checked)}
                      className="rounded border-[#E2E0D8] accent-[#0E7C70]"
                    />
                    Définir comme interlocuteur principal
                  </label>
                  <Button type="submit" className="w-full">
                    Associer avec ce rôle
                  </Button>
                </>
              )}
            </form>
          </SurfaceCard>
        </div>
      )}

      {subTab === 'interactions' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <SurfaceCard className="lg:col-span-2">
            <CardSectionHeader
              title={`Interactions B2B — ${company.name}`}
              description={`Règle B2B active : chaque interaction lie obligatoirement ${company.name} et un contact associé à cette entreprise.`}
            />

            {companyInteractions.length === 0 ? (
              <EmptyState title="Aucune interaction B2B enregistrée pour cette entreprise." />
            ) : (
              <div className="divide-y divide-[#E2E0D8]">
                {companyInteractions.map((interaction) => {
                  const linked = linkedContacts.find(
                    (lc) =>
                      interaction.scope === 'B2B' &&
                      lc.contact.id === interaction.contactId
                  );
                  return (
                    <div key={interaction.id} className="px-6 py-4 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#101827]">
                          {interaction.subject}
                        </span>
                        <span className="font-mono text-xs text-[#525D70] tabular-nums">
                          {interaction.channel} · {interaction.occurredAt}
                        </span>
                      </div>
                      <p className="text-sm text-[#525D70]">{interaction.summary}</p>
                      <div className="pt-1 text-xs text-[#0E7C70]">
                        Couple B2B : {company.name} +{' '}
                        {linked ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenRecord(
                                'contact',
                                linked.contact.id,
                                `${linked.contact.firstName} ${linked.contact.lastName}`,
                                'Contact'
                              )
                            }
                            className="font-medium underline hover:text-[#101827]"
                          >
                            {linked.contact.firstName} {linked.contact.lastName} (
                            {linked.link.role})
                          </button>
                        ) : (
                          <span>Contact associé</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard padded className="self-start">
            <form onSubmit={handleAddB2BInteraction} className="space-y-4">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="h-4 w-4 text-[#0E7C70]" />
                <h3 className="text-sm font-semibold text-[#101827]">
                  Nouvelle interaction B2B
                </h3>
              </div>
              <p className="text-xs text-[#525D70]">
                Entreprise cible : <strong className="text-[#101827]">{company.name}</strong>
              </p>

              {linkedContacts.length === 0 ? (
                <AlertBanner tone="info">
                  Aucun contact associé à cette entreprise. Associez d’abord un contact dans
                  l’onglet « Contacts associés » pour respecter la règle B2B.
                </AlertBanner>
              ) : (
                <>
                  <FormField label="Contact associé obligatoire" required>
                    <select
                      required
                      value={b2bContactId}
                      onChange={(e) => setB2bContactId(e.target.value)}
                      className={selectBaseClass}
                    >
                      {linkedContacts.map(({ contact, link }) => (
                        <option key={contact.id} value={contact.id}>
                          {contact.firstName} {contact.lastName} — {link.role}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField label="Canal">
                    <select
                      value={b2bChannel}
                      onChange={(e) =>
                        setB2bChannel(e.target.value as InteractionChannel)
                      }
                      className={selectBaseClass}
                    >
                      <option value="Email">Email</option>
                      <option value="Téléphone">Téléphone</option>
                      <option value="Réunion">Réunion</option>
                      <option value="Note interne">Note interne</option>
                    </select>
                  </FormField>

                  <FormField label="Objet" required>
                    <input
                      required
                      value={b2bSubject}
                      onChange={(e) => setB2bSubject(e.target.value)}
                      placeholder="Ex. Point contrat annuel"
                      className={inputBaseClass}
                    />
                  </FormField>

                  <FormField label="Résumé" required>
                    <textarea
                      required
                      rows={3}
                      value={b2bSummary}
                      onChange={(e) => setB2bSummary(e.target.value)}
                      placeholder="Compte rendu de l'échange..."
                      className={inputBaseClass}
                    />
                  </FormField>

                  {b2bError && <AlertBanner tone="error">{b2bError}</AlertBanner>}

                  <Button type="submit" className="w-full">
                    Enregistrer en exemple B2B
                  </Button>
                </>
              )}
            </form>
          </SurfaceCard>
        </div>
      )}

      {subTab === 'pipeline' && (
        <EntityPipelineTab
          leads={companyLeads}
          opportunities={companyOpportunities}
          teamMembers={teamMembers}
          emptyMessage={`Aucune opportunité rattachée à ${company.name}.`}
          onUpdateOpportunityStage={onUpdateOpportunityStage}
          onConvertLead={onConvertLead}
          onCreateQuoteFromOpportunity={onCreateQuoteFromOpportunity}
        />
      )}

      {subTab === 'billing' && (
        <EntityBillingTab
          entityLabel={company.name}
          quotes={companyQuotes}
          invoices={companyInvoices}
          payments={payments}
          opportunities={companyOpportunities}
          onCreateQuoteFromOpportunity={onCreateQuoteFromOpportunity}
          onConvertQuoteToInvoice={onConvertQuoteToInvoice}
          onOpenBillingModule={onOpenBillingModule}
        />
      )}

      {subTab === 'projects' && (
        <EntityProjectsTab
          entityLabel={company.name}
          projects={companyProjects}
          milestones={projectMilestones}
          tasks={tasks}
          projectMembers={projectMembers}
          timeEntries={timeEntries}
          quotes={companyQuotes}
          invoices={companyInvoices}
          onOpenProjectsModule={onOpenProjectsModule}
        />
      )}

      {subTab === 'tasks' && (
        <EntityTasksTab
          organizationId={organizationId}
          entityType="company"
          entityId={company.id}
          entityLabel={company.name}
          tasks={companyTasks}
          teamMembers={teamMembers}
          onCreateTask={onCreateTask}
          onUpdateTaskStatus={onUpdateTaskStatus}
        />
      )}

      {subTab === 'portal' && (
        <EntityPortalTab
          scope="B2B"
          entityId={company.id}
          entityLabel={company.name}
          currentUser={currentUser}
          linkedContacts={linkedContacts.map((lc) => lc.contact)}
          portalAccounts={portalAccounts.filter(
            (a) => a.scope === 'B2B' && a.companyId === company.id
          )}
          portalMessagesByAccount={portalMessagesByAccount}
          onUpdatePortalAccountStatus={onUpdatePortalAccountStatus}
          onCreatePortalAccount={onCreatePortalAccount}
          onSendEnterpriseMessage={onSendEnterpriseMessage}
          onOpenClientPortal={onOpenClientPortal}
        />
      )}
    </div>
  );
}

/* ============================================================================
 * 2. FICHE PARTICULIER (ONGLETS : APERÇU / PIPELINE / B2C / TÂCHES / PORTAIL)
 * ========================================================================== */

interface IndividualRecordViewProps {
  individual: Individual;
  organizationId: string;
  currentUser: TeamMember;
  interactions: CrmInteraction[];
  leads: Lead[];
  opportunities: Opportunity[];
  tasks: CrmTask[];
  teamMembers: TeamMember[];
  portalAccounts: ClientPortalAccount[];
  portalMessagesByAccount: Record<string, PortalMessage[]>;
  quotes: Quote[];
  invoices: Invoice[];
  payments: ManualPayment[];
  projects: Project[];
  projectMilestones: ProjectMilestone[];
  projectMembers: ProjectTeamMember[];
  timeEntries: TimeEntry[];
  subTab: IndividualSubTab;
  onSelectSubTab: (tab: IndividualSubTab) => void;
  onBackToList: () => void;
  onCreateInteraction: RecordSheetProps['onCreateInteraction'];
  onUpdateOpportunityStage: RecordSheetProps['onUpdateOpportunityStage'];
  onConvertLead: RecordSheetProps['onConvertLead'];
  onCreateTask: RecordSheetProps['onCreateTask'];
  onUpdateTaskStatus: RecordSheetProps['onUpdateTaskStatus'];
  onUpdatePortalAccountStatus: RecordSheetProps['onUpdatePortalAccountStatus'];
  onCreatePortalAccount: RecordSheetProps['onCreatePortalAccount'];
  onSendEnterpriseMessage: RecordSheetProps['onSendEnterpriseMessage'];
  onOpenClientPortal: RecordSheetProps['onOpenClientPortal'];
  onCreateQuoteFromOpportunity: RecordSheetProps['onCreateQuoteFromOpportunity'];
  onConvertQuoteToInvoice: RecordSheetProps['onConvertQuoteToInvoice'];
  onOpenBillingModule: RecordSheetProps['onOpenBillingModule'];
  onOpenProjectsModule: RecordSheetProps['onOpenProjectsModule'];
}

function IndividualRecordView({
  individual,
  organizationId,
  currentUser,
  interactions,
  leads,
  opportunities,
  tasks,
  teamMembers,
  portalAccounts,
  portalMessagesByAccount,
  quotes,
  invoices,
  payments,
  projects,
  projectMilestones,
  projectMembers,
  timeEntries,
  subTab,
  onSelectSubTab,
  onBackToList,
  onCreateInteraction,
  onUpdateOpportunityStage,
  onConvertLead,
  onCreateTask,
  onUpdateTaskStatus,
  onUpdatePortalAccountStatus,
  onCreatePortalAccount,
  onSendEnterpriseMessage,
  onOpenClientPortal,
  onCreateQuoteFromOpportunity,
  onConvertQuoteToInvoice,
  onOpenBillingModule,
  onOpenProjectsModule,
}: IndividualRecordViewProps) {
  const b2cInteractions = interactions.filter(
    (i) => i.scope === 'B2C' && i.individualId === individual.id
  );
  const individualLeads = leads.filter(
    (l) => l.segment === 'B2C' && l.individualId === individual.id
  );
  const individualOpportunities = opportunities.filter(
    (o) => o.segment === 'B2C' && o.individualId === individual.id
  );
  const individualTasks = tasks.filter(
    (t) => t.linkedEntityType === 'individual' && t.linkedEntityId === individual.id
  );
  const individualQuotes = quotes.filter(
    (q) => q.segment === 'B2C' && q.individualId === individual.id
  );
  const individualInvoices = invoices.filter(
    (inv) => inv.segment === 'B2C' && inv.individualId === individual.id
  );
  const individualProjects = projects.filter(
    (p) => p.segment === 'B2C' && p.individualId === individual.id
  );

  const [channel, setChannel] = useState<InteractionChannel>('Téléphone');
  const [subject, setSubject] = useState('');
  const [summary, setSummary] = useState('');
  const [b2cError, setB2cError] = useState<string | null>(null);

  const handleAddB2C = async (e: FormEvent) => {
    e.preventDefault();
    setB2cError(null);
    try {
      await onCreateInteraction({
        organizationId,
        scope: 'B2C',
        individualId: individual.id,
        channel,
        subject: subject.trim(),
        summary: summary.trim(),
        occurredAt: new Date().toISOString().slice(0, 10),
        authorName: currentUser.name || 'Équipe ORVEX',
      });
      setSubject('');
      setSummary('');
    } catch (err) {
      setB2cError(
        err instanceof Error
          ? err.message
          : 'Erreur B2C lors de l’enregistrement de l’interaction.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <SurfaceCard padded>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={onBackToList}
              className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#525D70] hover:text-[#101827] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Retour à la liste
            </button>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#0E7C70] font-medium">
              <UserCheck className="h-4 w-4" />
              <span>Fiche Particulier (B2C)</span>
              <span aria-hidden="true">·</span>
              <span>{individual.segment}</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#101827]">
              {individual.firstName} {individual.lastName}
            </h1>
            <p className="mt-1 text-sm text-[#525D70]">{individual.city}</p>
          </div>

          <div className="space-y-1 text-left sm:text-right text-xs text-[#525D70]">
            <div className="flex items-center sm:justify-end gap-1.5">
              <Mail className="h-3.5 w-3.5" />
              <span className="break-all">{individual.email}</span>
            </div>
            <div className="flex items-center sm:justify-end gap-1.5 font-mono tabular-nums">
              <Phone className="h-3.5 w-3.5" />
              <span>{individual.phone || '—'}</span>
            </div>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Onglets de la fiche particulier"
          className="mt-6 flex items-center gap-1 border-t border-[#E2E0D8] pt-4 overflow-x-auto orvex-scroll"
        >
          <SheetTabButton
            active={subTab === 'overview'}
            onClick={() => onSelectSubTab('overview')}
            label="Aperçu"
          />
          <SheetTabButton
            active={subTab === 'pipeline'}
            onClick={() => onSelectSubTab('pipeline')}
            label={`Pipeline & Prospects (${individualOpportunities.length + individualLeads.length})`}
          />
          <SheetTabButton
            active={subTab === 'billing'}
            onClick={() => onSelectSubTab('billing')}
            label={`Ventes & Facturation (${individualQuotes.length + individualInvoices.length})`}
          />
          <SheetTabButton
            active={subTab === 'projects'}
            onClick={() => onSelectSubTab('projects')}
            label={`Projets (${individualProjects.length})`}
          />
          <SheetTabButton
            active={subTab === 'interactions'}
            onClick={() => onSelectSubTab('interactions')}
            label={`Interactions B2C (${b2cInteractions.length})`}
          />
          <SheetTabButton
            active={subTab === 'tasks'}
            onClick={() => onSelectSubTab('tasks')}
            label={`Tâches (${individualTasks.length})`}
          />
          <SheetTabButton
            active={subTab === 'portal'}
            onClick={() => onSelectSubTab('portal')}
            label={`Portail & Accès (${
              portalAccounts.filter(
                (a) => a.scope === 'B2C' && a.individualId === individual.id
              ).length
            })`}
          />
        </div>
      </SurfaceCard>

      {subTab === 'overview' && (
        <SurfaceCard padded className="space-y-5">
          <h2 className="text-base font-semibold text-[#101827]">
            Coordonnées du particulier
          </h2>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#E2E0D8] pt-4 text-sm">
            <div>
              <dt className="text-xs text-[#525D70]">Nom complet</dt>
              <dd className="mt-1 font-medium text-[#101827]">
                {individual.firstName} {individual.lastName}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#525D70]">Segment</dt>
              <dd className="mt-1 text-[#101827]">{individual.segment}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#525D70]">Email</dt>
              <dd className="mt-1 text-[#101827] break-all">{individual.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#525D70]">Téléphone</dt>
              <dd className="mt-1 font-mono text-[#101827] tabular-nums">
                {individual.phone || '—'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[#525D70]">Adresse postale</dt>
              <dd className="mt-1 flex items-center gap-1.5 text-[#101827]">
                <MapPin className="h-3.5 w-3.5 text-[#525D70]" />
                <span>{individual.address || individual.city}</span>
              </dd>
            </div>
          </dl>
          <div className="border-t border-[#E2E0D8] pt-4">
            <h3 className="text-xs font-medium text-[#525D70]">Notes internes</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#101827]">
              {individual.notes || 'Aucune note saisie.'}
            </p>
          </div>
        </SurfaceCard>
      )}

      {subTab === 'interactions' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <SurfaceCard className="lg:col-span-2">
            <CardSectionHeader
              title={`Interactions B2C — ${individual.firstName} ${individual.lastName}`}
              description="Règle B2C active : l’interaction concerne le particulier seul, sans rattachement à une entreprise ni contact B2B."
            />

            {b2cInteractions.length === 0 ? (
              <EmptyState title="Aucune interaction B2C enregistrée pour ce particulier." />
            ) : (
              <div className="divide-y divide-[#E2E0D8]">
                {b2cInteractions.map((interaction) => (
                  <div key={interaction.id} className="px-6 py-4 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#101827]">
                        {interaction.subject}
                      </span>
                      <span className="font-mono text-xs text-[#525D70] tabular-nums">
                        {interaction.channel} · {interaction.occurredAt}
                      </span>
                    </div>
                    <p className="text-sm text-[#525D70]">{interaction.summary}</p>
                    <p className="pt-1 text-xs text-[#0E7C70]">
                      Cible B2C directe : {individual.firstName} {individual.lastName}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard padded className="self-start">
            <form onSubmit={handleAddB2C} className="space-y-4">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="h-4 w-4 text-[#0E7C70]" />
                <h3 className="text-sm font-semibold text-[#101827]">
                  Nouvelle interaction B2C
                </h3>
              </div>
              <p className="text-xs text-[#525D70]">
                Particulier seul :{' '}
                <strong className="text-[#101827]">
                  {individual.firstName} {individual.lastName}
                </strong>
              </p>
              <FormField label="Canal">
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as InteractionChannel)}
                  className={selectBaseClass}
                >
                  <option value="Téléphone">Téléphone</option>
                  <option value="Email">Email</option>
                  <option value="Réunion">Réunion</option>
                  <option value="Note interne">Note interne</option>
                </select>
              </FormField>
              <FormField label="Objet" required>
                <input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ex. Confirmation rendez-vous"
                  className={inputBaseClass}
                />
              </FormField>
              <FormField label="Résumé" required>
                <textarea
                  required
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Détails de l’échange B2C..."
                  className={inputBaseClass}
                />
              </FormField>

              {b2cError && <AlertBanner tone="error">{b2cError}</AlertBanner>}

              <Button type="submit" className="w-full">
                Enregistrer en exemple B2C
              </Button>
            </form>
          </SurfaceCard>
        </div>
      )}

      {subTab === 'pipeline' && (
        <EntityPipelineTab
          leads={individualLeads}
          opportunities={individualOpportunities}
          teamMembers={teamMembers}
          emptyMessage={`Aucune opportunité B2C rattachée à ${individual.firstName} ${individual.lastName}.`}
          onUpdateOpportunityStage={onUpdateOpportunityStage}
          onConvertLead={onConvertLead}
          onCreateQuoteFromOpportunity={onCreateQuoteFromOpportunity}
        />
      )}

      {subTab === 'billing' && (
        <EntityBillingTab
          entityLabel={`${individual.firstName} ${individual.lastName}`}
          quotes={individualQuotes}
          invoices={individualInvoices}
          payments={payments}
          opportunities={individualOpportunities}
          onCreateQuoteFromOpportunity={onCreateQuoteFromOpportunity}
          onConvertQuoteToInvoice={onConvertQuoteToInvoice}
          onOpenBillingModule={onOpenBillingModule}
        />
      )}

      {subTab === 'projects' && (
        <EntityProjectsTab
          entityLabel={`${individual.firstName} ${individual.lastName}`}
          projects={individualProjects}
          milestones={projectMilestones}
          tasks={tasks}
          projectMembers={projectMembers}
          timeEntries={timeEntries}
          quotes={individualQuotes}
          invoices={individualInvoices}
          onOpenProjectsModule={onOpenProjectsModule}
        />
      )}

      {subTab === 'tasks' && (
        <EntityTasksTab
          organizationId={organizationId}
          entityType="individual"
          entityId={individual.id}
          entityLabel={`${individual.firstName} ${individual.lastName}`}
          tasks={individualTasks}
          teamMembers={teamMembers}
          onCreateTask={onCreateTask}
          onUpdateTaskStatus={onUpdateTaskStatus}
        />
      )}

      {subTab === 'portal' && (
        <EntityPortalTab
          scope="B2C"
          entityId={individual.id}
          entityLabel={`${individual.firstName} ${individual.lastName}`}
          currentUser={currentUser}
          portalAccounts={portalAccounts.filter(
            (a) => a.scope === 'B2C' && a.individualId === individual.id
          )}
          portalMessagesByAccount={portalMessagesByAccount}
          onUpdatePortalAccountStatus={onUpdatePortalAccountStatus}
          onCreatePortalAccount={onCreatePortalAccount}
          onSendEnterpriseMessage={onSendEnterpriseMessage}
          onOpenClientPortal={onOpenClientPortal}
        />
      )}
    </div>
  );
}

/* ============================================================================
 * 3. FICHE CONTACT (ONGLETS : APERÇU / ENTREPRISES & RÔLES / PIPELINE / B2B / TÂCHES)
 * ========================================================================== */

interface ContactRecordViewProps {
  contact: Contact;
  organizationId: string;
  allCompanies: Company[];
  links: ContactCompanyLink[];
  interactions: CrmInteraction[];
  leads: Lead[];
  opportunities: Opportunity[];
  tasks: CrmTask[];
  teamMembers: TeamMember[];
  subTab: ContactSubTab;
  onSelectSubTab: (tab: ContactSubTab) => void;
  onBackToList: () => void;
  onOpenRecord: RecordSheetProps['onOpenRecord'];
  onLinkContactToCompany: RecordSheetProps['onLinkContactToCompany'];
  onRemoveLink: RecordSheetProps['onRemoveLink'];
  onUpdateOpportunityStage: RecordSheetProps['onUpdateOpportunityStage'];
  onConvertLead: RecordSheetProps['onConvertLead'];
  onCreateTask: RecordSheetProps['onCreateTask'];
  onUpdateTaskStatus: RecordSheetProps['onUpdateTaskStatus'];
  onCreateQuoteFromOpportunity: RecordSheetProps['onCreateQuoteFromOpportunity'];
}

function ContactRecordView({
  contact,
  organizationId,
  allCompanies,
  links,
  interactions,
  leads,
  opportunities,
  tasks,
  teamMembers,
  subTab,
  onSelectSubTab,
  onBackToList,
  onOpenRecord,
  onLinkContactToCompany,
  onRemoveLink,
  onUpdateOpportunityStage,
  onConvertLead,
  onCreateTask,
  onUpdateTaskStatus,
  onCreateQuoteFromOpportunity,
}: ContactRecordViewProps) {
  const contactLinks = links.filter((l) => l.contactId === contact.id);
  const affiliations = contactLinks
    .map((link) => {
      const company = allCompanies.find((c) => c.id === link.companyId);
      return company ? { link, company } : null;
    })
    .filter((item): item is { link: ContactCompanyLink; company: Company } => item !== null);

  const availableCompanies = allCompanies.filter(
    (c) => !contactLinks.some((l) => l.companyId === c.id)
  );

  const contactInteractions = interactions.filter(
    (i) => i.scope === 'B2B' && i.contactId === contact.id
  );
  const contactLeads = leads.filter(
    (l) => l.segment === 'B2B' && l.contactId === contact.id
  );
  const contactOpportunities = opportunities.filter(
    (o) => o.segment === 'B2B' && o.contactId === contact.id
  );
  const contactTasks = tasks.filter(
    (t) => t.linkedEntityType === 'contact' && t.linkedEntityId === contact.id
  );

  const [selectedCompanyId, setSelectedCompanyId] = useState(
    availableCompanies[0]?.id ?? ''
  );
  const [roleInput, setRoleInput] = useState('');
  const [deptInput, setDeptInput] = useState('');
  const [isPrimaryInput, setIsPrimaryInput] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedCompanyId(availableCompanies[0]?.id ?? '');
  }, [contact.id, availableCompanies.length]);

  const handleAttachCompany = async (e: FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    if (!selectedCompanyId || !roleInput.trim()) {
      setLinkError('Veuillez sélectionner une entreprise et indiquer le rôle exercé.');
      return;
    }
    try {
      await onLinkContactToCompany({
        organizationId,
        contactId: contact.id,
        companyId: selectedCompanyId,
        role: roleInput.trim(),
        department: deptInput.trim() || 'Général',
        isPrimary: isPrimaryInput,
      });
      setRoleInput('');
      setDeptInput('');
      setIsPrimaryInput(false);
    } catch (err) {
      setLinkError(
        err instanceof Error ? err.message : 'Erreur lors du rattachement à l’entreprise.'
      );
    }
  };

  const handleDetachCompany = async (linkId: string) => {
    setLinkError(null);
    try {
      await onRemoveLink(linkId);
    } catch (err) {
      setLinkError(
        err instanceof Error ? err.message : 'Impossible de détacher cette entreprise.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <SurfaceCard padded>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={onBackToList}
              className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#525D70] hover:text-[#101827] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Retour à la liste
            </button>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#0E7C70] font-medium">
              <Users className="h-4 w-4" />
              <span>Fiche Contact B2B</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {affiliations.length}{' '}
                {affiliations.length > 1 ? 'entreprises associées' : 'entreprise associée'}
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#101827]">
              {contact.firstName} {contact.lastName}
            </h1>
            <p className="mt-1 text-sm text-[#525D70]">
              Canal privilégié : {contact.preferredChannel}
            </p>
          </div>

          <div className="space-y-1 text-left sm:text-right text-xs text-[#525D70]">
            <div className="flex items-center sm:justify-end gap-1.5">
              <Mail className="h-3.5 w-3.5" />
              <span className="break-all">{contact.email}</span>
            </div>
            <div className="flex items-center sm:justify-end gap-1.5 font-mono tabular-nums">
              <Phone className="h-3.5 w-3.5" />
              <span>{contact.phone || '—'}</span>
            </div>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Onglets de la fiche contact"
          className="mt-6 flex items-center gap-1 border-t border-[#E2E0D8] pt-4 overflow-x-auto orvex-scroll"
        >
          <SheetTabButton
            active={subTab === 'overview'}
            onClick={() => onSelectSubTab('overview')}
            label="Aperçu"
          />
          <SheetTabButton
            active={subTab === 'companies'}
            onClick={() => onSelectSubTab('companies')}
            label={`Entreprises & rôles (${affiliations.length})`}
          />
          <SheetTabButton
            active={subTab === 'pipeline'}
            onClick={() => onSelectSubTab('pipeline')}
            label={`Pipeline & Prospects (${contactOpportunities.length + contactLeads.length})`}
          />
          <SheetTabButton
            active={subTab === 'interactions'}
            onClick={() => onSelectSubTab('interactions')}
            label={`Interactions B2B (${contactInteractions.length})`}
          />
          <SheetTabButton
            active={subTab === 'tasks'}
            onClick={() => onSelectSubTab('tasks')}
            label={`Tâches (${contactTasks.length})`}
          />
        </div>
      </SurfaceCard>

      {subTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <SurfaceCard padded className="lg:col-span-2 space-y-5">
            <h2 className="text-base font-semibold text-[#101827]">Profil du contact</h2>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#E2E0D8] pt-4 text-sm">
              <div>
                <dt className="text-xs text-[#525D70]">Prénom &amp; Nom</dt>
                <dd className="mt-1 font-medium text-[#101827]">
                  {contact.firstName} {contact.lastName}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Canal privilégié</dt>
                <dd className="mt-1 text-[#101827]">{contact.preferredChannel}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Email direct</dt>
                <dd className="mt-1 text-[#101827] break-all">{contact.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Téléphone direct</dt>
                <dd className="mt-1 font-mono text-[#101827] tabular-nums">
                  {contact.phone || '—'}
                </dd>
              </div>
            </dl>
            <div className="border-t border-[#E2E0D8] pt-4">
              <h3 className="text-xs font-medium text-[#525D70]">Notes internes</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#101827]">
                {contact.notes || 'Aucune note saisie.'}
              </p>
            </div>
          </SurfaceCard>

          <SurfaceCard padded className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#101827]">
                Mandats actuels
              </h2>
              <button
                type="button"
                onClick={() => onSelectSubTab('companies')}
                className="text-xs font-medium text-[#0E7C70] hover:underline"
              >
                Gérer
              </button>
            </div>
            {affiliations.length === 0 ? (
              <p className="text-sm text-[#525D70]">Aucune entreprise associée.</p>
            ) : (
              <ul className="divide-y divide-[#E2E0D8]">
                {affiliations.map(({ link, company }) => (
                  <li key={link.id} className="py-3 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenRecord('company', company.id, company.name, 'Entreprise')
                      }
                      className="text-sm font-semibold text-[#101827] hover:text-[#0E7C70] transition-colors text-left"
                    >
                      {company.name}
                    </button>
                    <p className="text-xs text-[#525D70]">{link.role}</p>
                  </li>
                ))}
              </ul>
            )}
          </SurfaceCard>
        </div>
      )}

      {subTab === 'companies' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <SurfaceCard className="lg:col-span-2">
            <CardSectionHeader
              title="Entreprises rattachées et rôles exercés"
              description={`${contact.firstName} ${contact.lastName} peut être rattaché(e) à plusieurs entreprises avec une fonction distincte dans chacune.`}
            />

            {linkError && (
              <div className="px-6 pt-4">
                <AlertBanner tone="error">{linkError}</AlertBanner>
              </div>
            )}

            {affiliations.length === 0 ? (
              <EmptyState title="Ce contact n’est rattaché à aucune entreprise pour le moment." />
            ) : (
              <div className="divide-y divide-[#E2E0D8]">
                {affiliations.map(({ link, company }) => (
                  <div
                    key={link.id}
                    className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[#FAF9F6] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenRecord('company', company.id, company.name, 'Entreprise')
                          }
                          className="inline-flex items-center gap-1 text-sm font-semibold text-[#101827] hover:text-[#0E7C70]"
                        >
                          {company.name}
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                        {link.isPrimary && (
                          <span className="text-[11px] font-medium text-[#0E7C70]">
                            · Rattachement principal
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-[#101827]">
                        Rôle : {link.role}{' '}
                        <span className="font-normal text-[#525D70]">
                          · {link.department} · depuis {link.since}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-[#525D70]">
                        {company.industry} · {company.city}
                      </p>
                    </div>

                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => void handleDetachCompany(link.id)}
                      className="self-start sm:self-auto"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Détacher</span>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard padded className="self-start">
            <form onSubmit={handleAttachCompany} className="space-y-4">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-[#0E7C70]" />
                <h3 className="text-sm font-semibold text-[#101827]">
                  Associer à une entreprise
                </h3>
              </div>

              {availableCompanies.length === 0 ? (
                <p className="text-xs text-[#525D70]">
                  Ce contact est déjà rattaché à toutes les entreprises de l’organisation.
                </p>
              ) : (
                <>
                  <FormField label="Entreprise" required>
                    <select
                      required
                      value={selectedCompanyId}
                      onChange={(e) => setSelectedCompanyId(e.target.value)}
                      className={selectBaseClass}
                    >
                      {availableCompanies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField label="Rôle dans cette entreprise" required>
                    <input
                      required
                      value={roleInput}
                      onChange={(e) => setRoleInput(e.target.value)}
                      placeholder="Ex. Conseiller technique"
                      className={inputBaseClass}
                    />
                  </FormField>
                  <FormField label="Département">
                    <input
                      value={deptInput}
                      onChange={(e) => setDeptInput(e.target.value)}
                      placeholder="Ex. Direction"
                      className={inputBaseClass}
                    />
                  </FormField>
                  <label className="flex items-center gap-2 text-xs text-[#101827] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPrimaryInput}
                      onChange={(e) => setIsPrimaryInput(e.target.checked)}
                      className="rounded border-[#E2E0D8] accent-[#0E7C70]"
                    />
                    Rattachement principal
                  </label>
                  <Button type="submit" className="w-full">
                    Ajouter ce mandat
                  </Button>
                </>
              )}
            </form>
          </SurfaceCard>
        </div>
      )}

      {subTab === 'interactions' && (
        <SurfaceCard>
          <CardSectionHeader
            title={`Interactions B2B impliquant ${contact.firstName} ${contact.lastName}`}
            description="Chaque interaction B2B associe explicitement une entreprise et ce contact."
          />

          {contactInteractions.length === 0 ? (
            <EmptyState
              title="Aucune interaction B2B enregistrée pour ce contact."
              description="Ouvrez l’une de ses entreprises associées pour consigner un échange B2B."
            />
          ) : (
            <div className="divide-y divide-[#E2E0D8]">
              {contactInteractions.map((interaction) => {
                if (interaction.scope !== 'B2B') return null;
                const comp = allCompanies.find((c) => c.id === interaction.companyId);
                const roleLink = contactLinks.find(
                  (l) => l.companyId === interaction.companyId
                );
                return (
                  <div key={interaction.id} className="px-6 py-4 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#101827]">
                        {interaction.subject}
                      </span>
                      <span className="font-mono text-xs text-[#525D70] tabular-nums">
                        {interaction.channel} · {interaction.occurredAt}
                      </span>
                    </div>
                    <p className="text-sm text-[#525D70]">{interaction.summary}</p>
                    {comp && (
                      <div className="pt-1 text-xs text-[#0E7C70]">
                        Entreprise :{' '}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenRecord('company', comp.id, comp.name, 'Entreprise')
                          }
                          className="font-medium underline hover:text-[#101827]"
                        >
                          {comp.name}
                        </button>
                        {roleLink ? ` (en qualité de : ${roleLink.role})` : ''}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </SurfaceCard>
      )}

      {subTab === 'pipeline' && (
        <EntityPipelineTab
          leads={contactLeads}
          opportunities={contactOpportunities}
          teamMembers={teamMembers}
          emptyMessage={`Aucune opportunité B2B rattachée à ${contact.firstName} ${contact.lastName}.`}
          onUpdateOpportunityStage={onUpdateOpportunityStage}
          onConvertLead={onConvertLead}
          onCreateQuoteFromOpportunity={onCreateQuoteFromOpportunity}
        />
      )}

      {subTab === 'tasks' && (
        <EntityTasksTab
          organizationId={organizationId}
          entityType="contact"
          entityId={contact.id}
          entityLabel={`${contact.firstName} ${contact.lastName}`}
          tasks={contactTasks}
          teamMembers={teamMembers}
          onCreateTask={onCreateTask}
          onUpdateTaskStatus={onUpdateTaskStatus}
        />
      )}
    </div>
  );
}

function SheetTabButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
        active
          ? 'bg-[#101827] text-white'
          : 'text-[#525D70] hover:bg-[#F4F3EF] hover:text-[#101827]'
      }`}
    >
      {label}
    </button>
  );
}
