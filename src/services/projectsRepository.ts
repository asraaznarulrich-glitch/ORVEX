import {
  SAMPLE_PROJECTS,
  SAMPLE_PROJECT_MILESTONES,
  SAMPLE_PROJECT_TEAM_MEMBERS,
  SAMPLE_TIME_ENTRIES,
} from '../data/mockProjectsData';
import { CrmTask, InteractionScope, TaskStatus } from '../types/crm';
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
  IBillingModuleGateway,
  ICrmModuleGateway,
  billingModuleGateway,
  crmModuleGateway,
} from './moduleContracts';
import { roundHours } from './projectMetrics';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import { SupabaseProjectsRepository } from './supabaseProjectsRepository';

/**
 * Contrat d'accès aux données du module Projets & Tâches ORVEX.
 * Communique avec le CRM et Ventes & Facturation uniquement via leurs interfaces
 * (`ICrmModuleGateway` et `IBillingModuleGateway`), sans modifier directement
 * leurs structures internes ni dupliquer les clients, devis, factures ou tâches.
 */
export interface IProjectsRepository {
  listProjects(organizationId: string): Promise<Project[]>;
  getProjectById(organizationId: string, projectId: string): Promise<Project | null>;
  createProject(input: CreateProjectInput): Promise<Project>;
  createProjectFromAcceptedQuote(input: CreateProjectFromQuoteInput): Promise<Project>;
  updateProjectStatus(
    organizationId: string,
    projectId: string,
    status: ProjectStatus
  ): Promise<Project>;

  listMilestones(organizationId: string, projectId?: string): Promise<ProjectMilestone[]>;
  createMilestone(input: CreateMilestoneInput): Promise<ProjectMilestone>;
  updateMilestoneStatus(
    organizationId: string,
    milestoneId: string,
    status: MilestoneStatus
  ): Promise<ProjectMilestone>;

  listProjectTeamMembers(
    organizationId: string,
    projectId?: string
  ): Promise<ProjectTeamMember[]>;
  assignProjectMember(input: AssignProjectMemberInput): Promise<ProjectTeamMember>;
  removeProjectMember(
    organizationId: string,
    projectTeamMemberId: string
  ): Promise<void>;

  /** Réutilise strictement les tâches CRM via ICrmModuleGateway */
  listProjectTasks(organizationId: string, projectId?: string): Promise<CrmTask[]>;
  createProjectTask(input: CreateProjectTaskInput): Promise<CrmTask>;
  updateProjectTaskStatus(
    organizationId: string,
    taskId: string,
    status: TaskStatus
  ): Promise<CrmTask>;

  listTimeEntries(organizationId: string, projectId?: string): Promise<TimeEntry[]>;
  logTimeEntry(input: LogTimeEntryInput): Promise<TimeEntry>;
}

export class LocalSampleProjectsRepository implements IProjectsRepository {
  private projects: Project[] = [...SAMPLE_PROJECTS];
  private milestones: ProjectMilestone[] = [...SAMPLE_PROJECT_MILESTONES];
  private projectMembers: ProjectTeamMember[] = [...SAMPLE_PROJECT_TEAM_MEMBERS];
  private timeEntries: TimeEntry[] = [...SAMPLE_TIME_ENTRIES];

  constructor(
    private readonly crmGateway: ICrmModuleGateway,
    private readonly billingGateway: IBillingModuleGateway
  ) {}

  private addDaysIso(isoDate: string, days: number): string {
    const base = new Date(`${isoDate}T00:00:00Z`);
    if (Number.isNaN(base.getTime())) {
      return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    }
    base.setUTCDate(base.getUTCDate() + days);
    return base.toISOString().slice(0, 10);
  }

  private async validateCrmClientTarget(params: {
    organizationId: string;
    segment: InteractionScope;
    companyId?: string;
    contactId?: string;
    individualId?: string;
  }): Promise<void> {
    if (params.segment === 'B2B') {
      if (params.individualId) {
        throw new Error(
          'Erreur projet B2B : un projet B2B ne peut pas cibler un particulier.'
        );
      }
      if (!params.companyId) {
        throw new Error(
          'Erreur projet B2B : sélectionnez une entreprise cliente du CRM.'
        );
      }
      const company = await this.crmGateway.getCompany(
        params.organizationId,
        params.companyId
      );
      if (!company) {
        throw new Error(
          'Erreur projet B2B : l’entreprise sélectionnée est introuvable dans cette organisation.'
        );
      }
      if (params.contactId) {
        const linked = await this.crmGateway.isContactLinkedToCompany(
          params.organizationId,
          params.companyId,
          params.contactId
        );
        if (!linked) {
          throw new Error(
            'Erreur projet B2B : le contact sélectionné doit être associé à cette entreprise dans le CRM.'
          );
        }
      }
    } else {
      if (params.companyId || params.contactId) {
        throw new Error(
          'Erreur projet B2C : un projet B2C concerne un particulier seul, sans entreprise ni contact B2B.'
        );
      }
      if (!params.individualId) {
        throw new Error(
          'Erreur projet B2C : sélectionnez un particulier client du CRM.'
        );
      }
      const individual = await this.crmGateway.getIndividual(
        params.organizationId,
        params.individualId
      );
      if (!individual) {
        throw new Error(
          'Erreur projet B2C : le particulier sélectionné est introuvable dans cette organisation.'
        );
      }
    }
  }

  private generateNextProjectCode(organizationId: string, year: string): string {
    const prefix = organizationId === 'org_atelier_nord' ? 'PRJ-AN' : 'PRJ';
    const pattern = `${prefix}-${year}-`;
    const maxSeq = this.projects
      .filter((p) => p.organizationId === organizationId && p.code.startsWith(pattern))
      .reduce((max, p) => {
        const tail = Number(p.code.slice(pattern.length));
        return Number.isFinite(tail) ? Math.max(max, tail) : max;
      }, 0);
    return `${pattern}${String(maxSeq + 1).padStart(3, '0')}`;
  }

  async listProjects(organizationId: string): Promise<Project[]> {
    return this.projects
      .filter((p) => p.organizationId === organizationId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.code.localeCompare(a.code))
      .map((p) => ({ ...p }));
  }

  async getProjectById(
    organizationId: string,
    projectId: string
  ): Promise<Project | null> {
    const found = this.projects.find(
      (p) => p.organizationId === organizationId && p.id === projectId
    );
    return found ? { ...found } : null;
  }

  async createProject(input: CreateProjectInput): Promise<Project> {
    if (!input.name.trim()) {
      throw new Error('Le nom du projet est obligatoire.');
    }
    if (!input.startDate || !input.dueDate) {
      throw new Error('Les dates de début et d’échéance du projet sont obligatoires.');
    }
    if (input.dueDate < input.startDate) {
      throw new Error(
        'La date d’échéance du projet doit être postérieure ou égale à la date de début.'
      );
    }

    await this.validateCrmClientTarget({
      organizationId: input.organizationId,
      segment: input.segment,
      companyId: input.companyId,
      contactId: input.contactId,
      individualId: input.individualId,
    });

    if (input.quoteId) {
      const quote = await this.billingGateway.getQuoteById(
        input.organizationId,
        input.quoteId
      );
      if (!quote) {
        throw new Error(
          'Le devis sélectionné est introuvable dans cette organisation.'
        );
      }
      const sameClient =
        quote.segment === input.segment &&
        (input.segment === 'B2B'
          ? quote.companyId === input.companyId
          : quote.individualId === input.individualId);
      if (!sameClient) {
        throw new Error(
          'Le devis rattaché doit appartenir au même client CRM que le projet.'
        );
      }
    }

    if (input.invoiceId) {
      const invoice = await this.billingGateway.getInvoiceById(
        input.organizationId,
        input.invoiceId
      );
      if (!invoice) {
        throw new Error(
          'La facture sélectionnée est introuvable dans cette organisation.'
        );
      }
      const sameClient =
        invoice.segment === input.segment &&
        (input.segment === 'B2B'
          ? invoice.companyId === input.companyId
          : invoice.individualId === input.individualId);
      if (!sameClient) {
        throw new Error(
          'La facture rattachée doit appartenir au même client CRM que le projet.'
        );
      }
    }

    const startYear = input.startDate.slice(0, 4) || new Date().toISOString().slice(0, 4);
    const created: Project = {
      id: `proj_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      code: this.generateNextProjectCode(input.organizationId, startYear),
      name: input.name.trim(),
      description: input.description.trim(),
      status: input.status ?? 'Planifié',
      startDate: input.startDate,
      dueDate: input.dueDate,
      segment: input.segment,
      companyId: input.segment === 'B2B' ? input.companyId : undefined,
      contactId: input.segment === 'B2B' ? input.contactId : undefined,
      individualId: input.segment === 'B2C' ? input.individualId : undefined,
      quoteId: input.quoteId || undefined,
      invoiceId: input.invoiceId || undefined,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    this.projects = [created, ...this.projects];

    if (input.leadMemberId) {
      await this.assignProjectMember({
        organizationId: input.organizationId,
        projectId: created.id,
        memberId: input.leadMemberId,
        projectRole: input.leadProjectRole?.trim() || 'Chef de projet',
        allocationPct: 50,
      });
    }

    return { ...created };
  }

  async createProjectFromAcceptedQuote(
    input: CreateProjectFromQuoteInput
  ): Promise<Project> {
    const quote = await this.billingGateway.getQuoteById(
      input.organizationId,
      input.quoteId
    );
    if (!quote) {
      throw new Error('Devis introuvable dans cette organisation.');
    }
    if (quote.status !== 'Accepté') {
      throw new Error(
        `Création impossible : seul un devis au statut « Accepté » peut générer un projet (statut actuel : « ${quote.status} »).`
      );
    }

    const startDate = input.startDate || new Date().toISOString().slice(0, 10);
    const dueDate = input.dueDate || this.addDaysIso(startDate, 45);
    const teamMembers = await this.crmGateway.listTeamMembers(input.organizationId);
    const leadMemberId = input.leadMemberId || teamMembers[0]?.id;

    const project = await this.createProject({
      organizationId: input.organizationId,
      name: input.name?.trim() || quote.title,
      description: `Projet créé à partir du devis accepté ${quote.number}${
        quote.notes ? ` — ${quote.notes}` : ''
      }.`,
      status: 'Planifié',
      startDate,
      dueDate,
      segment: quote.segment,
      companyId: quote.companyId,
      contactId: quote.contactId,
      individualId: quote.individualId,
      quoteId: quote.id,
      invoiceId: quote.convertedInvoiceId,
      leadMemberId,
      leadProjectRole: input.leadProjectRole || 'Chef de projet',
    });

    // Jalon de lancement automatique issu du devis accepté
    await this.createMilestone({
      organizationId: input.organizationId,
      projectId: project.id,
      title: `Lancement (${quote.number})`,
      description: `Cadrage initial à partir des ${quote.lines.length} ligne(s) du devis accepté.`,
      dueDate: this.addDaysIso(startDate, 7),
      status: 'À venir',
    });

    // Crée une tâche initiale CRM par ligne du devis si un responsable est disponible
    if (leadMemberId) {
      for (let i = 0; i < quote.lines.length; i += 1) {
        const line = quote.lines[i];
        await this.createProjectTask({
          organizationId: input.organizationId,
          projectId: project.id,
          milestoneId: (await this.listMilestones(input.organizationId, project.id))[0]?.id,
          title: line.description,
          description: `Livrable issu du devis ${quote.number} (quantité : ${line.quantity}).`,
          status: 'À faire',
          priority: i === 0 ? 'Haute' : 'Normale',
          dueDate: this.addDaysIso(startDate, 14 + i * 7),
          assigneeId: leadMemberId,
          observerIds: teamMembers
            .filter((m) => m.id !== leadMemberId)
            .slice(0, 1)
            .map((m) => m.id),
        });
      }
    }

    return project;
  }

  async updateProjectStatus(
    organizationId: string,
    projectId: string,
    status: ProjectStatus
  ): Promise<Project> {
    const existing = this.projects.find(
      (p) => p.organizationId === organizationId && p.id === projectId
    );
    if (!existing) {
      throw new Error('Projet introuvable dans cette organisation.');
    }
    const updated: Project = { ...existing, status };
    this.projects = this.projects.map((p) => (p.id === projectId ? updated : p));
    return { ...updated };
  }

  async listMilestones(
    organizationId: string,
    projectId?: string
  ): Promise<ProjectMilestone[]> {
    return this.milestones
      .filter(
        (m) =>
          m.organizationId === organizationId &&
          (!projectId || m.projectId === projectId)
      )
      .sort((a, b) => a.order - b.order || a.dueDate.localeCompare(b.dueDate))
      .map((m) => ({ ...m }));
  }

  async createMilestone(input: CreateMilestoneInput): Promise<ProjectMilestone> {
    const project = await this.getProjectById(input.organizationId, input.projectId);
    if (!project) {
      throw new Error('Projet introuvable dans cette organisation pour ce jalon.');
    }
    if (!input.title.trim()) {
      throw new Error('L’intitulé du jalon est obligatoire.');
    }
    if (!input.dueDate) {
      throw new Error('L’échéance du jalon est obligatoire.');
    }

    const currentMilestones = this.milestones.filter(
      (m) => m.organizationId === input.organizationId && m.projectId === input.projectId
    );
    const created: ProjectMilestone = {
      id: `ms_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      projectId: input.projectId,
      title: input.title.trim(),
      description: input.description.trim(),
      dueDate: input.dueDate,
      status: input.status ?? 'À venir',
      order: currentMilestones.length + 1,
    };
    this.milestones = [...this.milestones, created];
    return { ...created };
  }

  async updateMilestoneStatus(
    organizationId: string,
    milestoneId: string,
    status: MilestoneStatus
  ): Promise<ProjectMilestone> {
    const existing = this.milestones.find(
      (m) => m.organizationId === organizationId && m.id === milestoneId
    );
    if (!existing) {
      throw new Error('Jalon introuvable dans cette organisation.');
    }
    const updated: ProjectMilestone = { ...existing, status };
    this.milestones = this.milestones.map((m) => (m.id === milestoneId ? updated : m));
    return { ...updated };
  }

  async listProjectTeamMembers(
    organizationId: string,
    projectId?: string
  ): Promise<ProjectTeamMember[]> {
    return this.projectMembers
      .filter(
        (pm) =>
          pm.organizationId === organizationId &&
          (!projectId || pm.projectId === projectId)
      )
      .map((pm) => ({ ...pm }));
  }

  async assignProjectMember(
    input: AssignProjectMemberInput
  ): Promise<ProjectTeamMember> {
    const project = await this.getProjectById(input.organizationId, input.projectId);
    if (!project) {
      throw new Error('Projet introuvable dans cette organisation.');
    }
    if (!input.projectRole.trim()) {
      throw new Error('Le rôle dans le projet est obligatoire.');
    }

    const orgMembers = await this.crmGateway.listTeamMembers(input.organizationId);
    const validMember = orgMembers.some((m) => m.id === input.memberId);
    if (!validMember) {
      throw new Error(
        'Le membre sélectionné n’appartient pas à cette organisation dans le CRM.'
      );
    }

    const allocationPct = Math.min(
      100,
      Math.max(0, Math.round(Number(input.allocationPct ?? 25) || 0))
    );

    const existing = this.projectMembers.find(
      (pm) =>
        pm.organizationId === input.organizationId &&
        pm.projectId === input.projectId &&
        pm.memberId === input.memberId
    );
    if (existing) {
      const updated: ProjectTeamMember = {
        ...existing,
        projectRole: input.projectRole.trim(),
        allocationPct,
      };
      this.projectMembers = this.projectMembers.map((pm) =>
        pm.id === existing.id ? updated : pm
      );
      return { ...updated };
    }

    const created: ProjectTeamMember = {
      id: `ptm_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      projectId: input.projectId,
      memberId: input.memberId,
      projectRole: input.projectRole.trim(),
      allocationPct,
      joinedAt: new Date().toISOString().slice(0, 10),
    };
    this.projectMembers = [...this.projectMembers, created];
    return { ...created };
  }

  async removeProjectMember(
    organizationId: string,
    projectTeamMemberId: string
  ): Promise<void> {
    this.projectMembers = this.projectMembers.filter(
      (pm) => !(pm.organizationId === organizationId && pm.id === projectTeamMemberId)
    );
  }

  async listProjectTasks(
    organizationId: string,
    projectId?: string
  ): Promise<CrmTask[]> {
    const allTasks = await this.crmGateway.listTasks(organizationId);
    return allTasks.filter((t) =>
      projectId ? t.projectId === projectId : Boolean(t.projectId)
    );
  }

  async createProjectTask(input: CreateProjectTaskInput): Promise<CrmTask> {
    const project = await this.getProjectById(input.organizationId, input.projectId);
    if (!project) {
      throw new Error('Projet introuvable dans cette organisation pour cette tâche.');
    }

    if (input.milestoneId) {
      const ms = this.milestones.find(
        (m) =>
          m.organizationId === input.organizationId &&
          m.id === input.milestoneId &&
          m.projectId === input.projectId
      );
      if (!ms) {
        throw new Error('Le jalon sélectionné n’appartient pas à ce projet.');
      }
    }

    if (input.parentTaskId) {
      const orgTasks = await this.crmGateway.listTasks(input.organizationId);
      const parent = orgTasks.find((t) => t.id === input.parentTaskId);
      if (!parent || parent.projectId !== input.projectId) {
        throw new Error(
          'La tâche parente de la sous-tâche doit appartenir à ce même projet.'
        );
      }
    }

    const linkedEntityType = project.segment === 'B2B' ? 'company' : 'individual';
    const linkedEntityId =
      project.segment === 'B2B' ? project.companyId : project.individualId;

    // Délégation stricte au dépôt CRM via ICrmModuleGateway : un seul système de tâches
    return this.crmGateway.createTask({
      organizationId: input.organizationId,
      title: input.title,
      description: input.description,
      status: input.status ?? 'À faire',
      priority: input.priority,
      dueDate: input.dueDate,
      assigneeId: input.assigneeId,
      observerIds: input.observerIds,
      linkedEntityType,
      linkedEntityId,
      projectId: input.projectId,
      milestoneId: input.milestoneId || undefined,
      parentTaskId: input.parentTaskId || undefined,
    });
  }

  async updateProjectTaskStatus(
    organizationId: string,
    taskId: string,
    status: TaskStatus
  ): Promise<CrmTask> {
    return this.crmGateway.updateTaskStatus(organizationId, taskId, status);
  }

  async listTimeEntries(
    organizationId: string,
    projectId?: string
  ): Promise<TimeEntry[]> {
    return this.timeEntries
      .filter(
        (e) =>
          e.organizationId === organizationId &&
          (!projectId || e.projectId === projectId)
      )
      .sort((a, b) => b.loggedDate.localeCompare(a.loggedDate))
      .map((e) => ({ ...e }));
  }

  async logTimeEntry(input: LogTimeEntryInput): Promise<TimeEntry> {
    const project = await this.getProjectById(input.organizationId, input.projectId);
    if (!project) {
      throw new Error('Projet introuvable dans cette organisation.');
    }

    const orgTasks = await this.crmGateway.listTasks(input.organizationId);
    const task = orgTasks.find(
      (t) => t.id === input.taskId && t.projectId === input.projectId
    );
    if (!task) {
      throw new Error(
        'La tâche sélectionnée est introuvable dans ce projet.'
      );
    }

    const members = await this.crmGateway.listTeamMembers(input.organizationId);
    if (!members.some((m) => m.id === input.memberId)) {
      throw new Error(
        'Le collaborateur sélectionné n’appartient pas à cette organisation.'
      );
    }

    const hours = roundHours(Number(input.hours));
    if (!Number.isFinite(hours) || hours <= 0) {
      throw new Error('La durée saisie doit être strictement supérieure à 0 heure.');
    }
    if (hours > 24) {
      throw new Error('Une saisie manuelle unitaire ne peut pas dépasser 24 heures.');
    }
    if (!input.loggedDate) {
      throw new Error('La date de saisie du temps est obligatoire.');
    }

    const created: TimeEntry = {
      id: `time_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      projectId: input.projectId,
      taskId: input.taskId,
      memberId: input.memberId,
      loggedDate: input.loggedDate,
      hours,
      note: input.note.trim(),
    };
    this.timeEntries = [created, ...this.timeEntries];
    return { ...created };
  }
}

/**
 * Instance unique exportée vers l'application.
 * Communique avec CRM & Facturation uniquement via leurs interfaces publiques.
 */
export const projectsRepository: IProjectsRepository = isSupabaseConfigured
  ? new SupabaseProjectsRepository(crmModuleGateway, billingModuleGateway)
  : new LocalSampleProjectsRepository(crmModuleGateway, billingModuleGateway);
