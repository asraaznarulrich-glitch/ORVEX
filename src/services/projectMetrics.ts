import { CrmTask } from '../types/crm';
import {
  Project,
  ProjectMilestone,
  ProjectProgressSummary,
  ProjectsOverviewMetrics,
  TimeEntry,
} from '../types/projects';

export function roundHours(hours: number): number {
  if (!Number.isFinite(hours)) return 0;
  return Math.round((hours + Number.EPSILON) * 100) / 100;
}

export function formatHours(hours: number): string {
  const safe = roundHours(Math.max(0, hours));
  return `${safe.toLocaleString('fr-FR', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })} h`;
}

export function computeTaskLoggedHours(
  taskId: string,
  projectTasks: CrmTask[],
  timeEntries: TimeEntry[]
): {
  directHours: number;
  subtasksHours: number;
  totalHours: number;
} {
  const directHours = roundHours(
    timeEntries
      .filter((entry) => entry.taskId === taskId)
      .reduce((sum, entry) => sum + Math.max(0, Number(entry.hours) || 0), 0)
  );
  const childIds = new Set(
    projectTasks.filter((t) => t.parentTaskId === taskId).map((t) => t.id)
  );
  const subtasksHours = roundHours(
    timeEntries
      .filter((entry) => childIds.has(entry.taskId))
      .reduce((sum, entry) => sum + Math.max(0, Number(entry.hours) || 0), 0)
  );
  return {
    directHours,
    subtasksHours,
    totalHours: roundHours(directHours + subtasksHours),
  };
}

export function computeProjectProgressSummary(params: {
  projectId: string;
  milestones: ProjectMilestone[];
  tasks: CrmTask[];
  timeEntries: TimeEntry[];
}): ProjectProgressSummary {
  const { projectId, milestones, tasks, timeEntries } = params;
  const projectMilestones = milestones.filter((m) => m.projectId === projectId);
  const projectTasks = tasks.filter((t) => t.projectId === projectId);
  const projectEntries = timeEntries.filter((e) => e.projectId === projectId);

  const totalTasks = projectTasks.length;
  const completedTasks = projectTasks.filter((t) => t.status === 'Terminée').length;
  const subtasksCount = projectTasks.filter((t) => Boolean(t.parentTaskId)).length;
  const milestonesTotal = projectMilestones.length;
  const milestonesReached = projectMilestones.filter((m) => m.status === 'Atteint').length;
  const totalHoursLogged = roundHours(
    projectEntries.reduce((sum, e) => sum + Math.max(0, Number(e.hours) || 0), 0)
  );
  const progressPct =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return {
    projectId,
    totalTasks,
    completedTasks,
    subtasksCount,
    milestonesTotal,
    milestonesReached,
    totalHoursLogged,
    progressPct,
  };
}

export function computeProjectsOverviewMetrics(params: {
  projects: Project[];
  milestones: ProjectMilestone[];
  tasks: CrmTask[];
  timeEntries: TimeEntry[];
}): ProjectsOverviewMetrics {
  const { projects, milestones, tasks, timeEntries } = params;
  const projectIds = new Set(projects.map((p) => p.id));
  const scopedTasks = tasks.filter((t) => t.projectId && projectIds.has(t.projectId));

  return {
    totalProjects: projects.length,
    activeProjectsCount: projects.filter((p) => p.status === 'En cours').length,
    completedProjectsCount: projects.filter((p) => p.status === 'Terminé').length,
    totalMilestones: milestones.length,
    reachedMilestones: milestones.filter((m) => m.status === 'Atteint').length,
    totalProjectTasks: scopedTasks.length,
    completedProjectTasks: scopedTasks.filter((t) => t.status === 'Terminée').length,
    totalHoursLogged: roundHours(
      timeEntries.reduce((sum, e) => sum + Math.max(0, Number(e.hours) || 0), 0)
    ),
  };
}
