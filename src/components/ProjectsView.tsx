import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CheckSquare,
  Clock,
  CornerDownRight,
  Flag,
  FolderKanban,
  Plus,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  computeProjectProgressSummary,
  computeProjectsOverviewMetrics,
  computeTaskLoggedHours,
  formatHours,
} from '../services/projectMetrics';
import { Invoice, Quote } from '../types/billing';
import {
  Company,
  Contact,
  ContactCompanyLink,
  CrmTask,
  Individual,
  InteractionScope,
  RecordEntityType,
  TaskPriority,
  TaskStatus,
  TeamMember,
} from '../types/crm';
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
} from '../types/projects';
import {
  AlertBanner,
  Button,
  CardSectionHeader,
  EmptyState,
  FormField,
  ModalDialog,
  PageHeader,
  SegmentedControl,
  StatTile,
  SurfaceCard,
  compactSelectClass,
  inputBaseClass,
  selectBaseClass,
} from './ui/DesignSystem';

interface ProjectsViewProps {
  organizationId: string;
  organizationName: string;
  currentUser: TeamMember;
  projects: Project[];
  milestones: ProjectMilestone[];
  projectMembers: ProjectTeamMember[];
  tasks: CrmTask[];
  timeEntries: TimeEntry[];
  companies: Company[];
  contacts: Contact[];
  individuals: Individual[];
  links: ContactCompanyLink[];
  teamMembers: TeamMember[];
  quotes: Quote[];
  invoices: Invoice[];
  initialProjectId?: string | null;
  onConsumeInitialProjectId?: () => void;
  onOpenRecord: (
    entityType: RecordEntityType,
    entityId: string,
    label: string,
    sublabel: string
  ) => void;
  onOpenBillingModule: () => void;
  onCreateProject: (input: CreateProjectInput) => Promise<Project>;
  onCreateProjectFromQuote: (
    input: CreateProjectFromQuoteInput
  ) => Promise<Project>;
  onUpdateProjectStatus: (
    projectId: string,
    status: ProjectStatus
  ) => Promise<void>;
  onCreateMilestone: (input: CreateMilestoneInput) => Promise<void>;
  onUpdateMilestoneStatus: (
    milestoneId: string,
    status: MilestoneStatus
  ) => Promise<void>;
  onAssignProjectMember: (input: AssignProjectMemberInput) => Promise<void>;
  onRemoveProjectMember: (projectTeamMemberId: string) => Promise<void>;
  onCreateProjectTask: (input: CreateProjectTaskInput) => Promise<void>;
  onUpdateTaskStatus: (taskId: string, status: TaskStatus) => Promise<void>;
  onLogTimeEntry: (input: LogTimeEntryInput) => Promise<void>;
}

type ProjectsLayoutMode = 'list' | 'board';
type ProjectDetailTab = 'tasks' | 'milestones' | 'time' | 'team';
type TaskLayoutMode = 'list' | 'board';

const PROJECT_STATUSES: ProjectStatus[] = [
  'Planifié',
  'En cours',
  'En pause',
  'Terminé',
];
const TASK_STATUSES: TaskStatus[] = ['À faire', 'En cours', 'Terminée'];

const PROJECT_STATUS_TEXT_COLOR: Record<ProjectStatus, string> = {
  Planifié: 'text-[#525D70]',
  'En cours': 'text-[#0E7C70]',
  'En pause': 'text-amber-700',
  Terminé: 'text-[#101827]',
};

const MILESTONE_STATUS_TEXT_COLOR: Record<MilestoneStatus, string> = {
  'À venir': 'text-[#525D70]',
  'En cours': 'text-[#0E7C70]',
  Atteint: 'text-[#0E7C70]',
  'En retard': 'text-red-700',
};

export function ProjectsView({
  organizationId,
  organizationName,
  currentUser,
  projects,
  milestones,
  projectMembers,
  tasks,
  timeEntries,
  companies,
  contacts,
  individuals,
  links,
  teamMembers,
  quotes,
  invoices,
  initialProjectId,
  onConsumeInitialProjectId,
  onOpenRecord,
  onOpenBillingModule,
  onCreateProject,
  onCreateProjectFromQuote,
  onUpdateProjectStatus,
  onCreateMilestone,
  onUpdateMilestoneStatus,
  onAssignProjectMember,
  onRemoveProjectMember,
  onCreateProjectTask,
  onUpdateTaskStatus,
  onLogTimeEntry,
}: ProjectsViewProps) {
  const [projectsLayout, setProjectsLayout] = useState<ProjectsLayoutMode>('list');
  const [statusFilter, setStatusFilter] = useState<'Tous' | ProjectStatus>('Tous');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    initialProjectId ?? null
  );
  const [detailTab, setDetailTab] = useState<ProjectDetailTab>('tasks');
  const [taskLayout, setTaskLayout] = useState<TaskLayoutMode>('list');

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Create Project Modal state
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projSegment, setProjSegment] = useState<InteractionScope>('B2B');
  const [projCompanyId, setProjCompanyId] = useState(companies[0]?.id ?? '');
  const [projContactId, setProjContactId] = useState('');
  const [projIndividualId, setProjIndividualId] = useState(individuals[0]?.id ?? '');
  const [projQuoteId, setProjQuoteId] = useState('');
  const [projInvoiceId, setProjInvoiceId] = useState('');
  const [projStartDate, setProjStartDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [projDueDate, setProjDueDate] = useState('');
  const [projLeadId, setProjLeadId] = useState(currentUser.id);
  const [projLeadRole, setProjLeadRole] = useState('Chef de projet');
  const [projError, setProjError] = useState<string | null>(null);

  // Create Task / Sub-task Modal state
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskParentId, setTaskParentId] = useState('');
  const [taskMilestoneId, setTaskMilestoneId] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('Normale');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskAssigneeId, setTaskAssigneeId] = useState(currentUser.id);
  const [taskObserverIds, setTaskObserverIds] = useState<string[]>([]);
  const [taskError, setTaskError] = useState<string | null>(null);

  // Create Milestone inline form
  const [msTitle, setMsTitle] = useState('');
  const [msDesc, setMsDesc] = useState('');
  const [msDueDate, setMsDueDate] = useState('');
  const [msStatus, setMsStatus] = useState<MilestoneStatus>('À venir');

  // Assign Project Member inline form
  const [pmMemberId, setPmMemberId] = useState(teamMembers[0]?.id ?? '');
  const [pmRole, setPmRole] = useState('');
  const [pmAllocation, setPmAllocation] = useState('40');

  // Manual Time Entry form
  const [timeTaskId, setTimeTaskId] = useState('');
  const [timeMemberId, setTimeMemberId] = useState(currentUser.id);
  const [timeDate, setTimeDate] = useState(new Date().toISOString().slice(0, 10));
  const [timeHours, setTimeHours] = useState('1.5');
  const [timeNote, setTimeNote] = useState('');

  // Quick Time Modal (opened from a specific task/sub-task row)
  const [quickTimeTaskId, setQuickTimeTaskId] = useState<string | null>(null);

  useEffect(() => {
    if (initialProjectId && projects.some((p) => p.id === initialProjectId)) {
      setSelectedProjectId(initialProjectId);
      setDetailTab('tasks');
      onConsumeInitialProjectId?.();
    }
  }, [initialProjectId, projects, onConsumeInitialProjectId]);

  useEffect(() => {
    setActionError(null);
    setActionSuccess(null);
    setSelectedProjectId((prev) =>
      prev && projects.some((p) => p.id === prev) ? prev : null
    );
  }, [organizationId, projects]);

  useEffect(() => {
    if (!teamMembers.some((m) => m.id === projLeadId)) {
      setProjLeadId(teamMembers[0]?.id ?? '');
    }
    if (!teamMembers.some((m) => m.id === taskAssigneeId)) {
      setTaskAssigneeId(teamMembers[0]?.id ?? '');
    }
    if (!teamMembers.some((m) => m.id === pmMemberId)) {
      setPmMemberId(teamMembers[0]?.id ?? '');
    }
    if (!teamMembers.some((m) => m.id === timeMemberId)) {
      setTimeMemberId(teamMembers[0]?.id ?? '');
    }
  }, [teamMembers, projLeadId, taskAssigneeId, pmMemberId, timeMemberId]);

  const acceptedQuotes = useMemo(
    () => quotes.filter((q) => q.status === 'Accepté'),
    [quotes]
  );

  const metrics = useMemo(
    () =>
      computeProjectsOverviewMetrics({
        projects,
        milestones,
        tasks,
        timeEntries,
      }),
    [projects, milestones, tasks, timeEntries]
  );

  const filteredProjects = useMemo(() => {
    return projects.filter(
      (p) => statusFilter === 'Tous' || p.status === statusFilter
    );
  }, [projects, statusFilter]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  const projectTasks = useMemo(
    () =>
      selectedProject
        ? tasks.filter((t) => t.projectId === selectedProject.id)
        : [],
    [selectedProject, tasks]
  );

  const parentTasks = useMemo(
    () => projectTasks.filter((t) => !t.parentTaskId),
    [projectTasks]
  );

  const orphanSubtasks = useMemo(() => {
    const parentIds = new Set(parentTasks.map((t) => t.id));
    return projectTasks.filter(
      (t) => Boolean(t.parentTaskId) && !parentIds.has(t.parentTaskId!)
    );
  }, [projectTasks, parentTasks]);

  const projectMilestones = useMemo(
    () =>
      selectedProject
        ? milestones.filter((m) => m.projectId === selectedProject.id)
        : [],
    [selectedProject, milestones]
  );

  const selectedProjectMembers = useMemo(
    () =>
      selectedProject
        ? projectMembers.filter((pm) => pm.projectId === selectedProject.id)
        : [],
    [selectedProject, projectMembers]
  );

  const projectTimeEntries = useMemo(
    () =>
      selectedProject
        ? timeEntries.filter((e) => e.projectId === selectedProject.id)
        : [],
    [selectedProject, timeEntries]
  );

  useEffect(() => {
    if (projectTasks.length > 0 && !projectTasks.some((t) => t.id === timeTaskId)) {
      setTimeTaskId(projectTasks[0].id);
    } else if (projectTasks.length === 0) {
      setTimeTaskId('');
    }
  }, [projectTasks, timeTaskId]);

  const getCompanyName = (id?: string) =>
    companies.find((c) => c.id === id)?.name ?? 'Entreprise';
  const getContactName = (id?: string) => {
    const c = contacts.find((item) => item.id === id);
    return c ? `${c.firstName} ${c.lastName}` : '';
  };
  const getIndividualName = (id?: string) => {
    const ind = individuals.find((item) => item.id === id);
    return ind ? `${ind.firstName} ${ind.lastName}` : 'Particulier';
  };
  const getMemberName = (id?: string) =>
    teamMembers.find((m) => m.id === id)?.name ?? 'Membre';
  const getMemberCrmRole = (id?: string) =>
    teamMembers.find((m) => m.id === id)?.role ?? '';

  const companyLinkedContacts = useMemo(() => {
    const linkedIds = links
      .filter((l) => l.companyId === projCompanyId)
      .map((l) => l.contactId);
    return contacts.filter((c) => linkedIds.includes(c.id));
  }, [links, projCompanyId, contacts]);

  const eligibleClientQuotes = useMemo(() => {
    return quotes.filter((q) =>
      projSegment === 'B2B'
        ? q.segment === 'B2B' && q.companyId === projCompanyId
        : q.segment === 'B2C' && q.individualId === projIndividualId
    );
  }, [quotes, projSegment, projCompanyId, projIndividualId]);

  const eligibleClientInvoices = useMemo(() => {
    return invoices.filter((inv) =>
      projSegment === 'B2B'
        ? inv.segment === 'B2B' && inv.companyId === projCompanyId
        : inv.segment === 'B2C' && inv.individualId === projIndividualId
    );
  }, [invoices, projSegment, projCompanyId, projIndividualId]);

  const addDaysIso = (iso: string, days: number) => {
    const dt = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(dt.getTime())) return iso;
    dt.setUTCDate(dt.getUTCDate() + days);
    return dt.toISOString().slice(0, 10);
  };

  const openNewProjectModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    const comp = companies[0]?.id ?? '';
    setProjError(null);
    setProjName('');
    setProjDesc('');
    setProjSegment('B2B');
    setProjCompanyId(comp);
    setProjContactId(links.find((l) => l.companyId === comp)?.contactId ?? '');
    setProjIndividualId(individuals[0]?.id ?? '');
    setProjQuoteId('');
    setProjInvoiceId('');
    setProjStartDate(today);
    setProjDueDate(addDaysIso(today, 30));
    setProjLeadId(currentUser.id || teamMembers[0]?.id || '');
    setProjLeadRole('Chef de projet');
    setProjectModalOpen(true);
  };

  const openTaskModal = (parentId = '') => {
    if (!selectedProject) return;
    setTaskError(null);
    setTaskParentId(parentId);
    const parentTask = parentId
      ? projectTasks.find((t) => t.id === parentId)
      : undefined;
    setTaskMilestoneId(
      parentTask?.milestoneId ?? projectMilestones[0]?.id ?? ''
    );
    setTaskTitle('');
    setTaskDesc('');
    setTaskPriority('Normale');
    setTaskDueDate(
      parentTask?.dueDate ||
        selectedProject.dueDate ||
        new Date().toISOString().slice(0, 10)
    );
    setTaskAssigneeId(currentUser.id || teamMembers[0]?.id || '');
    setTaskObserverIds([]);
    setTaskModalOpen(true);
  };

  const handleCreateProjectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setProjError(null);
    setActionError(null);
    setActionSuccess(null);
    try {
      const created = await onCreateProject({
        organizationId,
        name: projName,
        description: projDesc,
        status: 'Planifié',
        startDate: projStartDate,
        dueDate: projDueDate,
        segment: projSegment,
        companyId: projSegment === 'B2B' ? projCompanyId : undefined,
        contactId: projSegment === 'B2B' && projContactId ? projContactId : undefined,
        individualId: projSegment === 'B2C' ? projIndividualId : undefined,
        quoteId: projQuoteId || undefined,
        invoiceId: projInvoiceId || undefined,
        leadMemberId: projLeadId || undefined,
        leadProjectRole: projLeadRole,
      });
      setProjectModalOpen(false);
      setSelectedProjectId(created.id);
      setDetailTab('tasks');
      setActionSuccess(`Projet ${created.code} créé et rattaché au client CRM.`);
    } catch (err) {
      setProjError(
        err instanceof Error ? err.message : 'Impossible de créer le projet.'
      );
    }
  };

  const handleCreateFromQuoteSelect = async (quoteId: string) => {
    if (!quoteId) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      const created = await onCreateProjectFromQuote({
        organizationId,
        quoteId,
        leadMemberId: currentUser.id,
      });
      setSelectedProjectId(created.id);
      setDetailTab('tasks');
      setActionSuccess(
        `Projet ${created.code} généré depuis le devis accepté avec jalon de lancement et tâches CRM.`
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Impossible de générer le projet depuis ce devis.'
      );
    }
  };

  const handleProjectStatusChange = async (
    projectId: string,
    status: ProjectStatus
  ) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await onUpdateProjectStatus(projectId, status);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erreur de mise à jour du projet.'
      );
    }
  };

  const handleCreateTaskSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    setTaskError(null);
    setActionError(null);
    setActionSuccess(null);
    try {
      await onCreateProjectTask({
        organizationId,
        projectId: selectedProject.id,
        milestoneId: taskMilestoneId || undefined,
        parentTaskId: taskParentId || undefined,
        title: taskTitle,
        description: taskDesc,
        status: 'À faire',
        priority: taskPriority,
        dueDate: taskDueDate,
        assigneeId: taskAssigneeId,
        observerIds: taskObserverIds.filter((id) => id !== taskAssigneeId),
      });
      setTaskModalOpen(false);
      setActionSuccess(
        taskParentId
          ? 'Sous-tâche créée dans le système de tâches CRM.'
          : 'Tâche créée dans le système de tâches CRM.'
      );
    } catch (err) {
      setTaskError(
        err instanceof Error ? err.message : 'Erreur lors de la création de la tâche.'
      );
    }
  };

  const handleCreateMilestoneSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await onCreateMilestone({
        organizationId,
        projectId: selectedProject.id,
        title: msTitle,
        description: msDesc,
        dueDate: msDueDate || selectedProject.dueDate,
        status: msStatus,
      });
      setMsTitle('');
      setMsDesc('');
      setActionSuccess('Jalon ajouté au projet.');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Impossible d’ajouter ce jalon.'
      );
    }
  };

  const handleAssignMemberSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await onAssignProjectMember({
        organizationId,
        projectId: selectedProject.id,
        memberId: pmMemberId,
        projectRole: pmRole,
        allocationPct: Number(pmAllocation),
      });
      setPmRole('');
      setActionSuccess('Rôle projet enregistré pour ce collaborateur.');
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Impossible d’affecter ce membre au projet.'
      );
    }
  };

  const handleLogTimeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    const targetTaskId = quickTimeTaskId ?? timeTaskId;
    setActionError(null);
    setActionSuccess(null);
    try {
      await onLogTimeEntry({
        organizationId,
        projectId: selectedProject.id,
        taskId: targetTaskId,
        memberId: timeMemberId,
        loggedDate: timeDate,
        hours: Number(timeHours),
        note: timeNote,
      });
      setTimeNote('');
      setQuickTimeTaskId(null);
      setActionSuccess('Temps saisi à la main enregistré sur la tâche.');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erreur lors de la saisie du temps.'
      );
    }
  };

  const renderClientLink = (project: Project) => {
    if (project.segment === 'B2B' && project.companyId) {
      return (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-[#0E7C70]" />
            <button
              type="button"
              onClick={() =>
                onOpenRecord(
                  'company',
                  project.companyId!,
                  getCompanyName(project.companyId),
                  'Entreprise'
                )
              }
              className="font-semibold text-[#101827] hover:text-[#0E7C70] hover:underline truncate text-left"
            >
              {getCompanyName(project.companyId)}
            </button>
          </div>
          {project.contactId && (
            <button
              type="button"
              onClick={() =>
                onOpenRecord(
                  'contact',
                  project.contactId!,
                  getContactName(project.contactId),
                  'Contact'
                )
              }
              className="mt-0.5 block text-[11px] text-[#525D70] hover:text-[#0E7C70] hover:underline truncate text-left"
            >
              B2B · {getContactName(project.contactId)}
            </button>
          )}
        </div>
      );
    }
    if (project.individualId) {
      return (
        <div className="flex items-center gap-1.5 text-xs min-w-0">
          <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#0E7C70]" />
          <button
            type="button"
            onClick={() =>
              onOpenRecord(
                'individual',
                project.individualId!,
                getIndividualName(project.individualId),
                'Particulier'
              )
            }
            className="font-semibold text-[#101827] hover:text-[#0E7C70] hover:underline truncate text-left"
          >
            {getIndividualName(project.individualId)}
          </button>
        </div>
      );
    }
    return <span className="text-xs text-[#525D70]">—</span>;
  };

  /* ==========================================================================
   * VUE DÉTAILLÉE D'UN PROJET SÉLECTIONNÉ
   * ======================================================================== */
  if (selectedProject) {
    const summary = computeProjectProgressSummary({
      projectId: selectedProject.id,
      milestones: projectMilestones,
      tasks: projectTasks,
      timeEntries: projectTimeEntries,
    });
    const linkedQuote = selectedProject.quoteId
      ? quotes.find((q) => q.id === selectedProject.quoteId)
      : undefined;
    const linkedInvoice = selectedProject.invoiceId
      ? invoices.find((inv) => inv.id === selectedProject.invoiceId)
      : undefined;

    return (
      <div className="space-y-6">
        <SurfaceCard padded>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 space-y-2">
              <button
                type="button"
                onClick={() => setSelectedProjectId(null)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525D70] hover:text-[#101827] transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Retour aux projets ({organizationName})
              </button>

              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#0E7C70]">
                <FolderKanban className="h-4 w-4" />
                <span className="font-mono tabular-nums">{selectedProject.code}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedProject.segment}</span>
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-[#101827]">
                {selectedProject.name}
              </h1>

              {selectedProject.description && (
                <p className="max-w-3xl text-sm text-[#525D70]">
                  {selectedProject.description}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-[#525D70]">
                <div>{renderClientLink(selectedProject)}</div>
                {linkedQuote && (
                  <button
                    type="button"
                    onClick={onOpenBillingModule}
                    className="inline-flex items-center gap-1 font-mono text-[#0E7C70] hover:underline"
                  >
                    Devis {linkedQuote.number}
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
                {linkedInvoice && (
                  <button
                    type="button"
                    onClick={onOpenBillingModule}
                    className="inline-flex items-center gap-1 font-mono text-[#0E7C70] hover:underline"
                  >
                    Facture {linkedInvoice.number}
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col items-start sm:items-end gap-2 shrink-0">
              <select
                aria-label={`Statut du projet ${selectedProject.name}`}
                value={selectedProject.status}
                onChange={(e) =>
                  void handleProjectStatusChange(
                    selectedProject.id,
                    e.target.value as ProjectStatus
                  )
                }
                className={`${compactSelectClass} ${PROJECT_STATUS_TEXT_COLOR[selectedProject.status]}`}
              >
                {PROJECT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <div className="font-mono text-xs text-[#525D70] tabular-nums">
                {selectedProject.startDate} → {selectedProject.dueDate}
              </div>
              <div className="font-mono text-xs font-semibold text-[#101827] tabular-nums">
                {summary.completedTasks}/{summary.totalTasks} tâches ·{' '}
                {formatHours(summary.totalHoursLogged)}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E0D8] pt-4">
            <SegmentedControl
              ariaLabel="Onglets du projet"
              value={detailTab}
              options={[
                { value: 'tasks', label: `Tâches & Sous-tâches (${projectTasks.length})` },
                { value: 'milestones', label: `Jalons (${projectMilestones.length})` },
                { value: 'time', label: `Temps saisi (${formatHours(summary.totalHoursLogged)})` },
                { value: 'team', label: `Équipe projet (${selectedProjectMembers.length})` },
              ]}
              onChange={setDetailTab}
            />

            {detailTab === 'tasks' && (
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  ariaLabel="Affichage des tâches"
                  value={taskLayout}
                  options={[
                    { value: 'list', label: 'Vue liste' },
                    { value: 'board', label: 'Vue tableau' },
                  ]}
                  onChange={setTaskLayout}
                />
                <Button variant="primary" size="sm" onClick={() => openTaskModal('')}>
                  <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
                  <span>Nouvelle tâche</span>
                </Button>
              </div>
            )}
          </div>
        </SurfaceCard>

        {actionError && <AlertBanner tone="error">{actionError}</AlertBanner>}
        {actionSuccess && <AlertBanner tone="success">{actionSuccess}</AlertBanner>}

        {/* ONGLET 1 : TÂCHES & SOUS-TÂCHES (RÉUTILISANT CrmTask) */}
        {detailTab === 'tasks' && (
          <>
            {projectTasks.length === 0 ? (
              <SurfaceCard>
                <EmptyState
                  title="Aucune tâche planifiée sur ce projet."
                  description="Les tâches et sous-tâches créées ici utilisent directement le référentiel des tâches CRM (1 responsable unique, plusieurs observateurs)."
                  action={
                    <Button variant="primary" size="sm" onClick={() => openTaskModal('')}>
                      <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
                      <span>Créer la première tâche</span>
                    </Button>
                  }
                />
              </SurfaceCard>
            ) : taskLayout === 'list' ? (
              <SurfaceCard>
                <CardSectionHeader
                  icon={CheckSquare}
                  title="Tâches et sous-tâches du projet (système unifié CRM)"
                  description="Chaque tâche ou sous-tâche comporte exactement 1 responsable et 0 à N observateurs."
                />

                <div className="divide-y divide-[#E2E0D8]">
                  {parentTasks.map((task) => {
                    const subtasks = projectTasks.filter(
                      (sub) => sub.parentTaskId === task.id
                    );
                    const milestone = projectMilestones.find(
                      (m) => m.id === task.milestoneId
                    );
                    const logged = computeTaskLoggedHours(
                      task.id,
                      projectTasks,
                      projectTimeEntries
                    );

                    return (
                      <div key={task.id} className="px-6 py-4 space-y-3">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#525D70]">
                              <span className="font-medium text-[#0E7C70]">
                                Priorité {task.priority}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                Échéance : {task.dueDate}
                              </span>
                              {milestone && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Jalon : {milestone.title}</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-medium text-[#101827] tabular-nums">
                                Temps : {formatHours(logged.totalHours)}
                              </span>
                            </div>

                            <h3
                              className={`text-sm font-semibold ${
                                task.status === 'Terminée'
                                  ? 'line-through text-[#525D70]'
                                  : 'text-[#101827]'
                              }`}
                            >
                              {task.title}
                            </h3>

                            {task.description && (
                              <p className="text-xs text-[#525D70]">
                                {task.description}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#525D70]">
                              <span>
                                Responsable :{' '}
                                <strong className="font-medium text-[#101827]">
                                  {getMemberName(task.assigneeId)}
                                </strong>
                              </span>
                              <span>
                                Observateurs :{' '}
                                {task.observerIds.length > 0
                                  ? task.observerIds.map(getMemberName).join(', ')
                                  : 'Aucun'}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openTaskModal(task.id)}
                            >
                              + Sous-tâche
                            </Button>
                            <Button
                              variant="outline-accent"
                              size="sm"
                              onClick={() => setQuickTimeTaskId(task.id)}
                            >
                              <Clock className="h-3.5 w-3.5" />
                              <span>Temps</span>
                            </Button>
                            <select
                              aria-label={`Statut tâche ${task.title}`}
                              value={task.status}
                              onChange={(e) =>
                                void onUpdateTaskStatus(
                                  task.id,
                                  e.target.value as TaskStatus
                                )
                              }
                              className={compactSelectClass}
                            >
                              {TASK_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Sous-tâches rattachées */}
                        {subtasks.length > 0 && (
                          <div className="ml-2 sm:ml-6 divide-y divide-[#E2E0D8] rounded-lg border border-[#E2E0D8] bg-[#FAF9F6]">
                            {subtasks.map((sub) => {
                              const subHours = computeTaskLoggedHours(
                                sub.id,
                                projectTasks,
                                projectTimeEntries
                              );
                              return (
                                <div
                                  key={sub.id}
                                  className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex items-center gap-2">
                                      <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-[#0E7C70]" />
                                      <span
                                        className={`text-xs font-semibold ${
                                          sub.status === 'Terminée'
                                            ? 'line-through text-[#525D70]'
                                            : 'text-[#101827]'
                                        }`}
                                      >
                                        {sub.title}
                                      </span>
                                    </div>
                                    <div className="pl-5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#525D70]">
                                      <span className="font-mono tabular-nums">
                                        Éch. {sub.dueDate}
                                      </span>
                                      <span>
                                        Resp. : {getMemberName(sub.assigneeId)}
                                      </span>
                                      <span>
                                        Obs. :{' '}
                                        {sub.observerIds.length > 0
                                          ? sub.observerIds.map(getMemberName).join(', ')
                                          : 'Aucun'}
                                      </span>
                                      <span className="font-mono text-[#101827] tabular-nums">
                                        {formatHours(subHours.directHours)}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 pl-5 sm:pl-0 shrink-0">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setQuickTimeTaskId(sub.id)}
                                    >
                                      <Clock className="h-3 w-3" />
                                      <span>+ Temps</span>
                                    </Button>
                                    <select
                                      aria-label={`Statut sous-tâche ${sub.title}`}
                                      value={sub.status}
                                      onChange={(e) =>
                                        void onUpdateTaskStatus(
                                          sub.id,
                                          e.target.value as TaskStatus
                                        )
                                      }
                                      className={compactSelectClass}
                                    >
                                      {TASK_STATUSES.map((st) => (
                                        <option key={st} value={st}>
                                          {st}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {orphanSubtasks.map((sub) => {
                    const subHours = computeTaskLoggedHours(
                      sub.id,
                      projectTasks,
                      projectTimeEntries
                    );
                    return (
                      <div
                        key={sub.id}
                        className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-start sm:justify-between bg-[#FAF9F6]"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#525D70]">
                            <span className="font-medium text-[#0E7C70]">
                              Sous-tâche (vue privée)
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Échéance : {sub.dueDate}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#101827] tabular-nums">
                              {formatHours(subHours.directHours)}
                            </span>
                          </div>
                          <h3
                            className={`text-sm font-semibold ${
                              sub.status === 'Terminée'
                                ? 'line-through text-[#525D70]'
                                : 'text-[#101827]'
                            }`}
                          >
                            {sub.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#525D70]">
                            <span>
                              Responsable :{' '}
                              <strong className="font-medium text-[#101827]">
                                {getMemberName(sub.assigneeId)}
                              </strong>
                            </span>
                            <span>
                              Observateurs :{' '}
                              {sub.observerIds.length > 0
                                ? sub.observerIds.map(getMemberName).join(', ')
                                : 'Aucun'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            variant="outline-accent"
                            size="sm"
                            onClick={() => setQuickTimeTaskId(sub.id)}
                          >
                            <Clock className="h-3.5 w-3.5" />
                            <span>Temps</span>
                          </Button>
                          <select
                            aria-label={`Statut sous-tâche ${sub.title}`}
                            value={sub.status}
                            onChange={(e) =>
                              void onUpdateTaskStatus(
                                sub.id,
                                e.target.value as TaskStatus
                              )
                            }
                            className={compactSelectClass}
                          >
                            {TASK_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </SurfaceCard>
            ) : (
              /* VUE TABLEAU PAR STATUT DES TÂCHES */
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {TASK_STATUSES.map((statusCol) => {
                  const colTasks = projectTasks.filter((t) => t.status === statusCol);
                  return (
                    <div
                      key={statusCol}
                      className="flex flex-col rounded-xl border border-[#E2E0D8] bg-[#FAF9F6]"
                    >
                      <div className="flex items-center justify-between border-b border-[#E2E0D8] bg-white px-4 py-3 rounded-t-xl">
                        <h3 className="text-sm font-semibold text-[#101827]">
                          {statusCol}
                        </h3>
                        <span className="font-mono text-xs font-medium text-[#525D70] tabular-nums">
                          {colTasks.length}
                        </span>
                      </div>

                      <div className="space-y-3 p-3 flex-1">
                        {colTasks.length === 0 ? (
                          <p className="py-6 text-center text-xs text-[#525D70]">
                            Aucune tâche
                          </p>
                        ) : (
                          colTasks.map((t) => {
                            const parent = t.parentTaskId
                              ? projectTasks.find((p) => p.id === t.parentTaskId)
                              : undefined;
                            const logged = computeTaskLoggedHours(
                              t.id,
                              projectTasks,
                              projectTimeEntries
                            );
                            return (
                              <div
                                key={t.id}
                                className="rounded-lg border border-[#E2E0D8] bg-white p-3.5 space-y-2.5"
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px] text-[#525D70]">
                                  <span className="font-medium text-[#0E7C70]">
                                    {parent ? 'Sous-tâche' : `Priorité ${t.priority}`}
                                  </span>
                                  <span className="font-mono tabular-nums">
                                    {t.dueDate}
                                  </span>
                                </div>
                                {parent && (
                                  <p className="text-[11px] text-[#525D70] truncate">
                                    Parent : {parent.title}
                                  </p>
                                )}
                                <p className="text-sm font-semibold text-[#101827]">
                                  {t.title}
                                </p>
                                <div className="text-xs text-[#525D70] space-y-0.5">
                                  <p>
                                    Resp. :{' '}
                                    <strong className="font-medium text-[#101827]">
                                      {getMemberName(t.assigneeId)}
                                    </strong>
                                  </p>
                                  <p className="font-mono tabular-nums">
                                    Temps : {formatHours(logged.totalHours)}
                                  </p>
                                </div>
                                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E0D8]">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setQuickTimeTaskId(t.id)}
                                  >
                                    <Clock className="h-3 w-3" />
                                    <span>+ Temps</span>
                                  </Button>
                                  <select
                                    aria-label={`Colonne tâche ${t.title}`}
                                    value={t.status}
                                    onChange={(e) =>
                                      void onUpdateTaskStatus(
                                        t.id,
                                        e.target.value as TaskStatus
                                      )
                                    }
                                    className={compactSelectClass}
                                  >
                                    {TASK_STATUSES.map((st) => (
                                      <option key={st} value={st}>
                                        {st}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ONGLET 2 : JALONS */}
        {detailTab === 'milestones' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <SurfaceCard className="lg:col-span-2">
              <CardSectionHeader
                icon={Flag}
                title={`Jalons du projet (${projectMilestones.length})`}
                description="Échéances clés et suivi d’avancement des tâches rattachées."
              />

              {projectMilestones.length === 0 ? (
                <EmptyState title="Aucun jalon défini pour ce projet." />
              ) : (
                <div className="divide-y divide-[#E2E0D8]">
                  {projectMilestones.map((ms) => {
                    const msTasks = projectTasks.filter((t) => t.milestoneId === ms.id);
                    const msDone = msTasks.filter(
                      (t) => t.status === 'Terminée'
                    ).length;
                    return (
                      <div
                        key={ms.id}
                        className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono text-[#0E7C70] font-semibold tabular-nums">
                              Jalon #{ms.order}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#525D70] tabular-nums">
                              Échéance : {ms.dueDate}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#525D70] tabular-nums">
                              {msDone}/{msTasks.length} tâche(s) terminée(s)
                            </span>
                          </div>
                          <h3 className="text-sm font-semibold text-[#101827]">
                            {ms.title}
                          </h3>
                          {ms.description && (
                            <p className="text-xs text-[#525D70]">{ms.description}</p>
                          )}
                        </div>

                        <select
                          aria-label={`Statut jalon ${ms.title}`}
                          value={ms.status}
                          onChange={(e) =>
                            void onUpdateMilestoneStatus(
                              ms.id,
                              e.target.value as MilestoneStatus
                            )
                          }
                          className={`${compactSelectClass} ${MILESTONE_STATUS_TEXT_COLOR[ms.status]} self-start sm:self-auto`}
                        >
                          <option value="À venir">À venir</option>
                          <option value="En cours">En cours</option>
                          <option value="Atteint">Atteint</option>
                          <option value="En retard">En retard</option>
                        </select>
                      </div>
                    );
                  })}
                </div>
              )}
            </SurfaceCard>

            <SurfaceCard padded className="self-start">
              <form onSubmit={handleCreateMilestoneSubmit} className="space-y-4">
                <div className="flex items-center gap-2">
                  <Flag className="h-4 w-4 text-[#0E7C70]" />
                  <h3 className="text-sm font-semibold text-[#101827]">
                    Ajouter un jalon
                  </h3>
                </div>
                <FormField label="Intitulé du jalon" required>
                  <input
                    required
                    value={msTitle}
                    onChange={(e) => setMsTitle(e.target.value)}
                    placeholder="Ex. Recette fonctionnelle"
                    className={inputBaseClass}
                  />
                </FormField>
                <FormField label="Description">
                  <textarea
                    rows={2}
                    value={msDesc}
                    onChange={(e) => setMsDesc(e.target.value)}
                    placeholder="Critères de validation..."
                    className={inputBaseClass}
                  />
                </FormField>
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Échéance" required>
                    <input
                      required
                      type="date"
                      value={msDueDate || selectedProject.dueDate}
                      onChange={(e) => setMsDueDate(e.target.value)}
                      className={`${inputBaseClass} font-mono text-xs`}
                    />
                  </FormField>
                  <FormField label="Statut">
                    <select
                      value={msStatus}
                      onChange={(e) =>
                        setMsStatus(e.target.value as MilestoneStatus)
                      }
                      className={selectBaseClass}
                    >
                      <option value="À venir">À venir</option>
                      <option value="En cours">En cours</option>
                      <option value="Atteint">Atteint</option>
                      <option value="En retard">En retard</option>
                    </select>
                  </FormField>
                </div>
                <Button type="submit" className="w-full">
                  <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
                  <span>Créer le jalon</span>
                </Button>
              </form>
            </SurfaceCard>
          </div>
        )}

        {/* ONGLET 3 : SUIVI DU TEMPS SAISI À LA MAIN */}
        {detailTab === 'time' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <SurfaceCard className="lg:col-span-2">
              <CardSectionHeader
                icon={Clock}
                title={`Journal du temps saisi (${formatHours(summary.totalHoursLogged)})`}
                description="Saisie manuelle par tâche ou sous-tâche, sans chronomètre automatisé."
              />

              {projectTimeEntries.length === 0 ? (
                <EmptyState title="Aucune heure saisie sur ce projet." />
              ) : (
                <div className="overflow-x-auto orvex-scroll">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E2E0D8] bg-[#FAF9F6] text-[12px] font-medium text-[#525D70]">
                        <th className="py-2.5 pl-5 pr-4">Date</th>
                        <th className="py-2.5 px-4">Tâche CRM</th>
                        <th className="py-2.5 px-4">Collaborateur</th>
                        <th className="py-2.5 px-4">Note</th>
                        <th className="py-2.5 pl-4 pr-5 text-right">Durée</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E0D8] text-sm">
                      {projectTimeEntries.map((entry) => {
                        const task = projectTasks.find((t) => t.id === entry.taskId);
                        return (
                          <tr key={entry.id} className="hover:bg-[#FAF9F6]">
                            <td className="py-3 pl-5 pr-4 font-mono text-xs text-[#525D70] tabular-nums whitespace-nowrap">
                              {entry.loggedDate}
                            </td>
                            <td className="py-3 px-4">
                              <span className="text-xs font-semibold text-[#101827]">
                                {task?.title ?? 'Tâche CRM'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-xs text-[#525D70] whitespace-nowrap">
                              {getMemberName(entry.memberId)}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#525D70]">
                              {entry.note || '—'}
                            </td>
                            <td className="py-3 pl-4 pr-5 text-right font-mono text-xs font-semibold text-[#0E7C70] tabular-nums whitespace-nowrap">
                              {formatHours(entry.hours)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </SurfaceCard>

            <SurfaceCard padded className="self-start">
              <form onSubmit={handleLogTimeSubmit} className="space-y-4">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#0E7C70]" />
                  <h3 className="text-sm font-semibold text-[#101827]">
                    Saisir du temps manuellement
                  </h3>
                </div>
                {projectTasks.length === 0 ? (
                  <AlertBanner tone="info">
                    Créez d’abord au moins une tâche dans le projet pour pouvoir imputer
                    des heures.
                  </AlertBanner>
                ) : (
                  <>
                    <FormField label="Tâche ou sous-tâche" required>
                      <select
                        required
                        value={timeTaskId}
                        onChange={(e) => setTimeTaskId(e.target.value)}
                        className={selectBaseClass}
                      >
                        {projectTasks.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.parentTaskId ? '↳ ' : ''}
                            {t.title}
                          </option>
                        ))}
                      </select>
                    </FormField>
                    <FormField label="Collaborateur" required>
                      <select
                        required
                        value={timeMemberId}
                        onChange={(e) => setTimeMemberId(e.target.value)}
                        className={selectBaseClass}
                      >
                        {teamMembers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </FormField>
                    <div className="grid grid-cols-2 gap-3">
                      <FormField label="Date" required>
                        <input
                          required
                          type="date"
                          value={timeDate}
                          onChange={(e) => setTimeDate(e.target.value)}
                          className={`${inputBaseClass} font-mono text-xs`}
                        />
                      </FormField>
                      <FormField label="Heures (0.25–24)" required>
                        <input
                          required
                          type="number"
                          min="0.25"
                          max="24"
                          step="0.25"
                          value={timeHours}
                          onChange={(e) => setTimeHours(e.target.value)}
                          className={`${inputBaseClass} font-mono text-xs`}
                        />
                      </FormField>
                    </div>
                    <FormField label="Commentaire">
                      <input
                        value={timeNote}
                        onChange={(e) => setTimeNote(e.target.value)}
                        placeholder="Travail réalisé..."
                        className={inputBaseClass}
                      />
                    </FormField>
                    <Button type="submit" className="w-full">
                      Enregistrer la saisie
                    </Button>
                  </>
                )}
              </form>
            </SurfaceCard>
          </div>
        )}

        {/* ONGLET 4 : ÉQUIPE PROJET AVEC RÔLES PROPRES AU PROJET */}
        {detailTab === 'team' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <SurfaceCard className="lg:col-span-2">
              <CardSectionHeader
                icon={Users}
                title={`Équipe affectée (${selectedProjectMembers.length})`}
                description="Les membres sont référencés depuis le CRM sans duplication ; chaque membre porte un rôle spécifique à ce projet."
              />

              {selectedProjectMembers.length === 0 ? (
                <EmptyState title="Aucun collaborateur affecté à ce projet." />
              ) : (
                <div className="divide-y divide-[#E2E0D8]">
                  {selectedProjectMembers.map((pm) => {
                    const memberHours = projectTimeEntries
                      .filter((e) => e.memberId === pm.memberId)
                      .reduce((sum, e) => sum + e.hours, 0);
                    return (
                      <div
                        key={pm.id}
                        className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#101827]">
                              {getMemberName(pm.memberId)}
                            </span>
                            <span className="text-xs font-medium text-[#0E7C70]">
                              · {pm.projectRole}
                            </span>
                          </div>
                          <p className="text-xs text-[#525D70]">
                            Fonction CRM : {getMemberCrmRole(pm.memberId)} · Charge :{' '}
                            <span className="font-mono tabular-nums">
                              {pm.allocationPct}%
                            </span>{' '}
                            · Temps saisi :{' '}
                            <span className="font-mono tabular-nums">
                              {formatHours(memberHours)}
                            </span>
                          </p>
                        </div>

                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => void onRemoveProjectMember(pm.id)}
                          className="self-start sm:self-auto"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Retirer</span>
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </SurfaceCard>

            <SurfaceCard padded className="self-start">
              <form onSubmit={handleAssignMemberSubmit} className="space-y-4">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#0E7C70]" />
                  <h3 className="text-sm font-semibold text-[#101827]">
                    Affecter / modifier un rôle projet
                  </h3>
                </div>
                <FormField label="Collaborateur CRM" required>
                  <select
                    required
                    value={pmMemberId}
                    onChange={(e) => setPmMemberId(e.target.value)}
                    className={selectBaseClass}
                  >
                    {teamMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.role})
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField
                  label="Rôle propre au projet"
                  required
                  hint="Distinct du rôle CRM général."
                >
                  <input
                    required
                    value={pmRole}
                    onChange={(e) => setPmRole(e.target.value)}
                    placeholder="Ex. Référent recette, Architecte terrain"
                    className={inputBaseClass}
                  />
                </FormField>
                <FormField label="Allocation (%)">
                  <input
                    type="number"
                    min="5"
                    max="100"
                    step="5"
                    value={pmAllocation}
                    onChange={(e) => setPmAllocation(e.target.value)}
                    className={`${inputBaseClass} font-mono text-xs`}
                  />
                </FormField>
                <Button type="submit" className="w-full">
                  Enregistrer le rôle projet
                </Button>
              </form>
            </SurfaceCard>
          </div>
        )}

        {/* MODALE CRÉATION TÂCHE / SOUS-TÂCHE */}
        <ModalDialog
          open={taskModalOpen}
          title={
            taskParentId
              ? 'Nouvelle sous-tâche (système CRM)'
              : 'Nouvelle tâche projet (système CRM)'
          }
          subtitle={selectedProject.name}
          onClose={() => setTaskModalOpen(false)}
        >
          <form onSubmit={handleCreateTaskSubmit} className="space-y-4">
            {taskParentId ? (
              <AlertBanner tone="info">
                Sous-tâche rattachée à :{' '}
                <strong>
                  {projectTasks.find((t) => t.id === taskParentId)?.title}
                </strong>
              </AlertBanner>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Jalon associé (optionnel)">
                  <select
                    value={taskMilestoneId}
                    onChange={(e) => setTaskMilestoneId(e.target.value)}
                    className={selectBaseClass}
                  >
                    <option value="">Aucun jalon</option>
                    {projectMilestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Tâche parente (optionnel)">
                  <select
                    value={taskParentId}
                    onChange={(e) => setTaskParentId(e.target.value)}
                    className={selectBaseClass}
                  >
                    <option value="">Tâche principale</option>
                    {parentTasks.map((pt) => (
                      <option key={pt.id} value={pt.id}>
                        {pt.title}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
            )}

            <FormField label="Intitulé" required>
              <input
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Ex. Tests de charge passerelle"
                className={inputBaseClass}
              />
            </FormField>

            <FormField label="Description">
              <textarea
                rows={2}
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Priorité">
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                  className={selectBaseClass}
                >
                  <option value="Basse">Basse</option>
                  <option value="Normale">Normale</option>
                  <option value="Haute">Haute</option>
                </select>
              </FormField>
              <FormField label="Échéance" required>
                <input
                  required
                  type="date"
                  value={taskDueDate}
                  onChange={(e) => setTaskDueDate(e.target.value)}
                  className={`${inputBaseClass} font-mono text-xs`}
                />
              </FormField>
            </div>

            <FormField label="Responsable unique" required>
              <select
                required
                value={taskAssigneeId}
                onChange={(e) => {
                  const next = e.target.value;
                  setTaskAssigneeId(next);
                  setTaskObserverIds((prev) => prev.filter((id) => id !== next));
                }}
                className={selectBaseClass}
              >
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — {m.role}
                  </option>
                ))}
              </select>
            </FormField>

            <div>
              <span className="block text-xs font-medium text-[#101827] mb-1.5">
                Observateurs (plusieurs choix possibles)
              </span>
              <div className="space-y-1.5 rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-3">
                {teamMembers
                  .filter((m) => m.id !== taskAssigneeId)
                  .map((member) => (
                    <label
                      key={member.id}
                      className="flex items-center gap-2 text-xs text-[#101827] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={taskObserverIds.includes(member.id)}
                        onChange={() =>
                          setTaskObserverIds((prev) =>
                            prev.includes(member.id)
                              ? prev.filter((id) => id !== member.id)
                              : [...prev, member.id]
                          )
                        }
                        className="rounded border-[#E2E0D8] accent-[#0E7C70]"
                      />
                      <span>{member.name}</span>
                    </label>
                  ))}
              </div>
            </div>

            {taskError && <AlertBanner tone="error">{taskError}</AlertBanner>}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setTaskModalOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" variant="primary">
                Créer dans les tâches CRM
              </Button>
            </div>
          </form>
        </ModalDialog>

        {/* MODALE SAISIE RAPIDE DE TEMPS SUR UNE TÂCHE */}
        <ModalDialog
          open={quickTimeTaskId !== null}
          title="Saisie manuelle du temps"
          subtitle={
            projectTasks.find((t) => t.id === quickTimeTaskId)?.title ?? ''
          }
          onClose={() => setQuickTimeTaskId(null)}
        >
          <form onSubmit={handleLogTimeSubmit} className="space-y-4">
            <FormField label="Collaborateur" required>
              <select
                required
                value={timeMemberId}
                onChange={(e) => setTimeMemberId(e.target.value)}
                className={selectBaseClass}
              >
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Date" required>
                <input
                  required
                  type="date"
                  value={timeDate}
                  onChange={(e) => setTimeDate(e.target.value)}
                  className={`${inputBaseClass} font-mono text-xs`}
                />
              </FormField>
              <FormField label="Durée en heures" required>
                <input
                  required
                  type="number"
                  min="0.25"
                  max="24"
                  step="0.25"
                  value={timeHours}
                  onChange={(e) => setTimeHours(e.target.value)}
                  className={`${inputBaseClass} font-mono text-xs`}
                />
              </FormField>
            </div>
            <FormField label="Note d’activité">
              <input
                value={timeNote}
                onChange={(e) => setTimeNote(e.target.value)}
                placeholder="Ex. Paramétrage et tests"
                className={inputBaseClass}
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setQuickTimeTaskId(null)}>
                Annuler
              </Button>
              <Button type="submit" variant="primary">
                Enregistrer
              </Button>
            </div>
          </form>
        </ModalDialog>
      </div>
    );
  }

  /* ==========================================================================
   * VUE PRINCIPALE DU PORTEFEUILLE PROJETS (VUE LISTE & VUE TABLEAU)
   * ======================================================================== */
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Projets & Tâches · ${organizationName}`}
        title="Projets clients, jalons, tâches et suivi du temps"
        description="Projets adossés aux clients du CRM, aux devis/factures et au système unique de tâches CRM sans duplication."
        actions={
          <>
            {acceptedQuotes.length > 0 && (
              <select
                aria-label="Créer un projet à partir d’un devis accepté"
                defaultValue=""
                onChange={(e) => {
                  const quoteId = e.target.value;
                  e.target.value = '';
                  if (quoteId) void handleCreateFromQuoteSelect(quoteId);
                }}
                className={compactSelectClass}
              >
                <option value="">+ Depuis un devis accepté...</option>
                {acceptedQuotes.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.number} — {q.title}
                  </option>
                ))}
              </select>
            )}
            <Button variant="primary" onClick={openNewProjectModal}>
              <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
              <span>Nouveau projet</span>
            </Button>
          </>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Projets actifs"
          value={metrics.activeProjectsCount}
          sublabel={`${metrics.totalProjects} projet(s) au total dans l’espace`}
          icon={FolderKanban}
        />
        <StatTile
          label="Jalons atteints"
          value={`${metrics.reachedMilestones}/${metrics.totalMilestones}`}
          sublabel="Jalons validés sur l’ensemble des projets"
          icon={Flag}
        />
        <StatTile
          label="Tâches projet (CRM)"
          value={`${metrics.completedProjectTasks}/${metrics.totalProjectTasks}`}
          sublabel="Tâches & sous-tâches issues du module CRM"
          icon={CheckSquare}
        />
        <StatTile
          label="Temps saisi total"
          value={formatHours(metrics.totalHoursLogged)}
          sublabel="Heures saisies manuellement par tâche"
          icon={Clock}
        />
      </div>

      {/* Contrôles Vue Liste / Vue Tableau & Filtres */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl
          ariaLabel="Mode d’affichage des projets"
          value={projectsLayout}
          options={[
            { value: 'list', label: 'Vue liste' },
            { value: 'board', label: 'Vue tableau (statuts)' },
          ]}
          onChange={setProjectsLayout}
        />

        {projectsLayout === 'list' && (
          <SegmentedControl
            ariaLabel="Filtrer les projets par statut"
            value={statusFilter}
            options={[
              { value: 'Tous', label: `Tous (${projects.length})` },
              { value: 'Planifié', label: 'Planifiés' },
              { value: 'En cours', label: 'En cours' },
              { value: 'En pause', label: 'En pause' },
              { value: 'Terminé', label: 'Terminés' },
            ]}
            onChange={setStatusFilter}
          />
        )}
      </div>

      {actionError && <AlertBanner tone="error">{actionError}</AlertBanner>}
      {actionSuccess && <AlertBanner tone="success">{actionSuccess}</AlertBanner>}

      {projectsLayout === 'list' ? (
        <SurfaceCard>
          <CardSectionHeader
            title="Portefeuille projets"
            description="Sélectionnez un projet pour gérer ses jalons, tâches, sous-tâches, équipe et saisies de temps."
          />

          {filteredProjects.length === 0 ? (
            <EmptyState
              title="Aucun projet dans cette vue."
              description="Créez un projet rattaché à un client CRM ou générez-le depuis un devis accepté."
              action={
                <Button onClick={openNewProjectModal}>
                  <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
                  <span>Nouveau projet</span>
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto orvex-scroll">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E0D8] bg-[#FAF9F6] text-[12px] font-medium text-[#525D70]">
                    <th className="py-2.5 pl-5 pr-4">Projet</th>
                    <th className="py-2.5 px-4">Client CRM</th>
                    <th className="py-2.5 px-4">Devis / Facture</th>
                    <th className="py-2.5 px-4">Avancement</th>
                    <th className="py-2.5 px-4 text-right">Temps</th>
                    <th className="py-2.5 px-4">Statut</th>
                    <th className="py-2.5 pl-4 pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0D8] text-sm">
                  {filteredProjects.map((project) => {
                    const summary = computeProjectProgressSummary({
                      projectId: project.id,
                      milestones,
                      tasks,
                      timeEntries,
                    });
                    const quote = project.quoteId
                      ? quotes.find((q) => q.id === project.quoteId)
                      : undefined;
                    const invoice = project.invoiceId
                      ? invoices.find((inv) => inv.id === project.invoiceId)
                      : undefined;
                    return (
                      <tr
                        key={project.id}
                        className="hover:bg-[#FAF9F6] transition-colors"
                      >
                        <td className="py-3.5 pl-5 pr-4">
                          <div className="font-mono text-xs font-semibold text-[#0E7C70] tabular-nums">
                            {project.code}
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedProjectId(project.id)}
                            className="font-semibold text-[#101827] hover:text-[#0E7C70] text-left"
                          >
                            {project.name}
                          </button>
                          <div className="mt-0.5 font-mono text-[11px] text-[#525D70] tabular-nums">
                            Échéance : {project.dueDate}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">{renderClientLink(project)}</td>
                        <td className="py-3.5 px-4 font-mono text-xs text-[#525D70] whitespace-nowrap">
                          {quote || invoice ? (
                            <div className="space-y-0.5">
                              {quote && <div>Devis {quote.number}</div>}
                              {invoice && <div>Facture {invoice.number}</div>}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#525D70] font-mono tabular-nums whitespace-nowrap">
                          <div>
                            {summary.completedTasks}/{summary.totalTasks} tâches (
                            {summary.progressPct}%)
                          </div>
                          <div className="text-[11px]">
                            Jalons : {summary.milestonesReached}/{summary.milestonesTotal}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-[#101827] tabular-nums whitespace-nowrap">
                          {formatHours(summary.totalHoursLogged)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <select
                            aria-label={`Statut du projet ${project.name}`}
                            value={project.status}
                            onChange={(e) =>
                              void handleProjectStatusChange(
                                project.id,
                                e.target.value as ProjectStatus
                              )
                            }
                            className={`${compactSelectClass} ${PROJECT_STATUS_TEXT_COLOR[project.status]}`}
                          >
                            {PROJECT_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                          <Button
                            variant="outline-accent"
                            size="sm"
                            onClick={() => setSelectedProjectId(project.id)}
                          >
                            Ouvrir
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SurfaceCard>
      ) : (
        /* VUE TABLEAU PROJETS (COLONNES PAR STATUT) */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {PROJECT_STATUSES.map((statusCol) => {
            const colProjects = projects.filter((p) => p.status === statusCol);
            return (
              <div
                key={statusCol}
                className="flex flex-col rounded-xl border border-[#E2E0D8] bg-[#FAF9F6]"
              >
                <div className="flex items-center justify-between border-b border-[#E2E0D8] bg-white px-4 py-3 rounded-t-xl">
                  <h2 className="text-sm font-semibold text-[#101827]">
                    {statusCol}
                  </h2>
                  <span className="font-mono text-xs font-medium text-[#525D70] tabular-nums">
                    {colProjects.length}
                  </span>
                </div>

                <div className="space-y-3 p-3 flex-1">
                  {colProjects.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#525D70]">
                      Aucun projet
                    </p>
                  ) : (
                    colProjects.map((project) => {
                      const summary = computeProjectProgressSummary({
                        projectId: project.id,
                        milestones,
                        tasks,
                        timeEntries,
                      });
                      return (
                        <div
                          key={project.id}
                          className="rounded-lg border border-[#E2E0D8] bg-white p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                            <span className="font-semibold text-[#0E7C70]">
                              {project.code}
                            </span>
                            <span className="text-[#525D70] tabular-nums">
                              {project.dueDate}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedProjectId(project.id)}
                            className="block text-left text-sm font-semibold text-[#101827] hover:text-[#0E7C70]"
                          >
                            {project.name}
                          </button>
                          <div>{renderClientLink(project)}</div>
                          <div className="flex items-center justify-between text-[11px] font-mono text-[#525D70] tabular-nums">
                            <span>
                              Tâches : {summary.completedTasks}/{summary.totalTasks}
                            </span>
                            <span>{formatHours(summary.totalHoursLogged)}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E0D8]">
                            <select
                              aria-label={`Statut carte ${project.name}`}
                              value={project.status}
                              onChange={(e) =>
                                void handleProjectStatusChange(
                                  project.id,
                                  e.target.value as ProjectStatus
                                )
                              }
                              className={compactSelectClass}
                            >
                              {PROJECT_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setSelectedProjectId(project.id)}
                            >
                              Ouvrir
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODALE NOUVEAU PROJET */}
      <ModalDialog
        open={projectModalOpen}
        title="Nouveau projet client"
        subtitle={`${organizationName} — sans duplication des fiches CRM`}
        onClose={() => setProjectModalOpen(false)}
      >
        <form onSubmit={handleCreateProjectSubmit} className="space-y-4">
          <FormField label="Nom du projet" required>
            <input
              required
              value={projName}
              onChange={(e) => setProjName(e.target.value)}
              placeholder="Ex. Déploiement télémétrie site Sud"
              className={inputBaseClass}
            />
          </FormField>

          <FormField label="Description">
            <textarea
              rows={2}
              value={projDesc}
              onChange={(e) => setProjDesc(e.target.value)}
              placeholder="Objectifs et périmètre..."
              className={inputBaseClass}
            />
          </FormField>

          <FormField label="Périmètre client CRM">
            <SegmentedControl
              ariaLabel="Segment client du projet"
              value={projSegment}
              fullWidthOnGrid
              options={[
                { value: 'B2B', label: 'Client B2B (Entreprise)' },
                { value: 'B2C', label: 'Client B2C (Particulier)' },
              ]}
              onChange={(next) => {
                setProjSegment(next);
                setProjQuoteId('');
                setProjInvoiceId('');
              }}
            />
          </FormField>

          {projSegment === 'B2B' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Entreprise CRM" required>
                <select
                  required
                  value={projCompanyId}
                  onChange={(e) => {
                    const compId = e.target.value;
                    setProjCompanyId(compId);
                    setProjContactId(
                      links.find((l) => l.companyId === compId)?.contactId ?? ''
                    );
                    setProjQuoteId('');
                    setProjInvoiceId('');
                  }}
                  className={selectBaseClass}
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Contact associé (optionnel)">
                <select
                  value={projContactId}
                  onChange={(e) => setProjContactId(e.target.value)}
                  className={selectBaseClass}
                >
                  <option value="">Aucun contact spécifique</option>
                  {companyLinkedContacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.firstName} {c.lastName}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
          ) : (
            <FormField label="Particulier CRM" required>
              <select
                required
                value={projIndividualId}
                onChange={(e) => {
                  setProjIndividualId(e.target.value);
                  setProjQuoteId('');
                  setProjInvoiceId('');
                }}
                className={selectBaseClass}
              >
                {individuals.map((ind) => (
                  <option key={ind.id} value={ind.id}>
                    {ind.firstName} {ind.lastName}
                  </option>
                ))}
              </select>
            </FormField>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Devis lié (optionnel)">
              <select
                value={projQuoteId}
                onChange={(e) => setProjQuoteId(e.target.value)}
                className={selectBaseClass}
              >
                <option value="">Aucun devis</option>
                {eligibleClientQuotes.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.number} ({q.status})
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Facture liée (optionnel)">
              <select
                value={projInvoiceId}
                onChange={(e) => setProjInvoiceId(e.target.value)}
                className={selectBaseClass}
              >
                <option value="">Aucune facture</option>
                {eligibleClientInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.number} ({inv.status})
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Date de début" required>
              <input
                required
                type="date"
                value={projStartDate}
                onChange={(e) => setProjStartDate(e.target.value)}
                className={`${inputBaseClass} font-mono text-xs`}
              />
            </FormField>
            <FormField label="Échéance" required>
              <input
                required
                type="date"
                value={projDueDate}
                onChange={(e) => setProjDueDate(e.target.value)}
                className={`${inputBaseClass} font-mono text-xs`}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Chef de projet (optionnel)">
              <select
                value={projLeadId}
                onChange={(e) => setProjLeadId(e.target.value)}
                className={selectBaseClass}
              >
                <option value="">Affecter plus tard</option>
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Rôle dans le projet">
              <input
                value={projLeadRole}
                onChange={(e) => setProjLeadRole(e.target.value)}
                placeholder="Chef de projet"
                className={inputBaseClass}
              />
            </FormField>
          </div>

          {projError && <AlertBanner tone="error">{projError}</AlertBanner>}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setProjectModalOpen(false)}
            >
              Annuler
            </Button>
            <Button type="submit" variant="primary">
              Créer le projet
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
