import {
  InteractionScope,
  TaskPriority,
  TaskStatus,
  TenantScoped,
} from './crm';

export type ProjectStatus = 'Planifié' | 'En cours' | 'En pause' | 'Terminé';

export type MilestoneStatus = 'À venir' | 'En cours' | 'Atteint' | 'En retard';

/**
 * Projet rattaché à un client du CRM (B2B ou B2C) et éventuellement
 * à un devis ou une facture du module Ventes & Facturation, sans duplication.
 */
export interface Project extends TenantScoped {
  id: string;
  code: string;
  name: string;
  description: string;
  status: ProjectStatus;
  startDate: string;
  dueDate: string;
  /** Référence client CRM sans duplication */
  segment: InteractionScope;
  companyId?: string;
  contactId?: string;
  individualId?: string;
  /** Liens optionnels vers un devis accepté et/ou une facture */
  quoteId?: string;
  invoiceId?: string;
  createdAt: string;
}

export interface ProjectMilestone extends TenantScoped {
  id: string;
  projectId: string;
  title: string;
  description: string;
  dueDate: string;
  status: MilestoneStatus;
  order: number;
}

/**
 * Membre assigné au projet avec un rôle propre au projet
 * (référence `memberId` du CRM sans dupliquer nom/email).
 */
export interface ProjectTeamMember extends TenantScoped {
  id: string;
  projectId: string;
  memberId: string;
  projectRole: string;
  allocationPct: number;
  joinedAt: string;
}

/**
 * Saisie manuelle de temps passé sur une tâche (ou sous-tâche) CRM rattachée au projet.
 */
export interface TimeEntry extends TenantScoped {
  id: string;
  projectId: string;
  taskId: string;
  memberId: string;
  loggedDate: string;
  hours: number;
  note: string;
}

export interface CreateProjectInput {
  organizationId: string;
  name: string;
  description: string;
  status?: ProjectStatus;
  startDate: string;
  dueDate: string;
  segment: InteractionScope;
  companyId?: string;
  contactId?: string;
  individualId?: string;
  quoteId?: string;
  invoiceId?: string;
  leadMemberId?: string;
  leadProjectRole?: string;
}

export interface CreateProjectFromQuoteInput {
  organizationId: string;
  quoteId: string;
  name?: string;
  startDate?: string;
  dueDate?: string;
  leadMemberId?: string;
  leadProjectRole?: string;
}

export interface CreateMilestoneInput {
  organizationId: string;
  projectId: string;
  title: string;
  description: string;
  dueDate: string;
  status?: MilestoneStatus;
}

export interface AssignProjectMemberInput {
  organizationId: string;
  projectId: string;
  memberId: string;
  projectRole: string;
  allocationPct?: number;
}

export interface CreateProjectTaskInput {
  organizationId: string;
  projectId: string;
  milestoneId?: string;
  parentTaskId?: string;
  title: string;
  description: string;
  status?: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  assigneeId: string;
  observerIds: string[];
}

export interface LogTimeEntryInput {
  organizationId: string;
  projectId: string;
  taskId: string;
  memberId: string;
  loggedDate: string;
  hours: number;
  note: string;
}

export interface ProjectProgressSummary {
  projectId: string;
  totalTasks: number;
  completedTasks: number;
  subtasksCount: number;
  milestonesTotal: number;
  milestonesReached: number;
  totalHoursLogged: number;
  progressPct: number;
}

export interface ProjectsOverviewMetrics {
  totalProjects: number;
  activeProjectsCount: number;
  completedProjectsCount: number;
  totalMilestones: number;
  reachedMilestones: number;
  totalProjectTasks: number;
  completedProjectTasks: number;
  totalHoursLogged: number;
}
