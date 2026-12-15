import { requireSupabase } from '../lib/supabaseClient';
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
import type { IBillingModuleGateway, ICrmModuleGateway } from './moduleContracts';
import { roundHours } from './projectMetrics';
import type { IProjectsRepository } from './projectsRepository';

function mapProject(row: Record<string, unknown>): Project {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    code: String(row.code),
    name: String(row.name),
    description: String(row.description ?? ''),
    status: row.status as ProjectStatus,
    startDate: String(row.start_date ?? '').slice(0, 10),
    dueDate: String(row.due_date ?? '').slice(0, 10),
    segment: row.segment === 'B2B' ? 'B2B' : 'B2C',
    companyId: row.company_id ? String(row.company_id) : undefined,
    contactId: row.contact_id ? String(row.contact_id) : undefined,
    individualId: row.individual_id ? String(row.individual_id) : undefined,
    quoteId: row.quote_id ? String(row.quote_id) : undefined,
    invoiceId: row.invoice_id ? String(row.invoice_id) : undefined,
    createdAt: String(row.created_at ?? '').slice(0, 10),
  };
}

function mapMilestone(row: Record<string, unknown>): ProjectMilestone {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    projectId: String(row.project_id),
    title: String(row.title),
    description: String(row.description ?? ''),
    dueDate: String(row.due_date ?? '').slice(0, 10),
    status: row.status as MilestoneStatus,
    order: Number(row.sort_order ?? 1),
  };
}

function mapProjectMember(row: Record<string, unknown>): ProjectTeamMember {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    projectId: String(row.project_id),
    memberId: String(row.member_id),
    projectRole: String(row.project_role),
    allocationPct: Number(row.allocation_pct ?? 25),
    joinedAt: String(row.joined_at ?? '').slice(0, 10),
  };
}

function mapTimeEntry(row: Record<string, unknown>): TimeEntry {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    projectId: String(row.project_id),
    taskId: String(row.task_id),
    memberId: String(row.member_id),
    loggedDate: String(row.logged_date ?? '').slice(0, 10),
    hours: Number(row.hours ?? 0),
    note: String(row.note ?? ''),
  };
}

export class SupabaseProjectsRepository implements IProjectsRepository {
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

  async listProjects(organizationId: string): Promise<Project[]> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('projects')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapProject(r as Record<string, unknown>));
  }

  async getProjectById(
    organizationId: string,
    projectId: string
  ): Promise<Project | null> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('projects')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', projectId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapProject(data as Record<string, unknown>) : null;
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

    const existing = await this.listProjects(input.organizationId);
    const startYear = input.startDate.slice(0, 4) || new Date().toISOString().slice(0, 4);
    const pattern = `PRJ-${startYear}-`;
    const maxSeq = existing
      .filter((p) => p.code.startsWith(pattern))
      .reduce((max, p) => {
        const tail = Number(p.code.slice(pattern.length));
        return Number.isFinite(tail) ? Math.max(max, tail) : max;
      }, 0);
    const code = `${pattern}${String(maxSeq + 1).padStart(3, '0')}`;

    const db = requireSupabase();
    const { data, error } = await db
      .from('projects')
      .insert({
        organization_id: input.organizationId,
        code,
        name: input.name.trim(),
        description: input.description.trim(),
        status: input.status ?? 'Planifié',
        start_date: input.startDate,
        due_date: input.dueDate,
        segment: input.segment,
        company_id: input.segment === 'B2B' ? input.companyId ?? null : null,
        contact_id: input.segment === 'B2B' ? input.contactId ?? null : null,
        individual_id: input.segment === 'B2C' ? input.individualId ?? null : null,
        quote_id: input.quoteId ?? null,
        invoice_id: input.invoiceId ?? null,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    const created = mapProject(data as Record<string, unknown>);

    if (input.leadMemberId) {
      await this.assignProjectMember({
        organizationId: input.organizationId,
        projectId: created.id,
        memberId: input.leadMemberId,
        projectRole: input.leadProjectRole?.trim() || 'Chef de projet',
        allocationPct: 50,
      });
    }

    return created;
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

    const milestone = await this.createMilestone({
      organizationId: input.organizationId,
      projectId: project.id,
      title: `Lancement (${quote.number})`,
      description: `Cadrage initial à partir des ${quote.lines.length} ligne(s) du devis accepté.`,
      dueDate: this.addDaysIso(startDate, 7),
      status: 'À venir',
    });

    if (leadMemberId) {
      for (let i = 0; i < quote.lines.length; i += 1) {
        const line = quote.lines[i];
        await this.createProjectTask({
          organizationId: input.organizationId,
          projectId: project.id,
          milestoneId: milestone.id,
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
    const db = requireSupabase();
    const { data, error } = await db
      .from('projects')
      .update({ status })
      .eq('organization_id', organizationId)
      .eq('id', projectId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapProject(data as Record<string, unknown>);
  }

  async listMilestones(
    organizationId: string,
    projectId?: string
  ): Promise<ProjectMilestone[]> {
    const db = requireSupabase();
    let query = db
      .from('project_milestones')
      .select('*')
      .eq('organization_id', organizationId)
      .order('sort_order', { ascending: true });
    if (projectId) query = query.eq('project_id', projectId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapMilestone(r as Record<string, unknown>));
  }

  async createMilestone(input: CreateMilestoneInput): Promise<ProjectMilestone> {
    if (!input.title.trim()) {
      throw new Error('L’intitulé du jalon est obligatoire.');
    }
    const existing = await this.listMilestones(input.organizationId, input.projectId);
    const db = requireSupabase();
    const { data, error } = await db
      .from('project_milestones')
      .insert({
        organization_id: input.organizationId,
        project_id: input.projectId,
        title: input.title.trim(),
        description: input.description.trim(),
        due_date: input.dueDate,
        status: input.status ?? 'À venir',
        sort_order: existing.length + 1,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapMilestone(data as Record<string, unknown>);
  }

  async updateMilestoneStatus(
    organizationId: string,
    milestoneId: string,
    status: MilestoneStatus
  ): Promise<ProjectMilestone> {
    const db = requireSupabase();
    const { data, error } = await db
      .from('project_milestones')
      .update({ status })
      .eq('organization_id', organizationId)
      .eq('id', milestoneId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapMilestone(data as Record<string, unknown>);
  }

  async listProjectTeamMembers(
    organizationId: string,
    projectId?: string
  ): Promise<ProjectTeamMember[]> {
    const db = requireSupabase();
    let query = db
      .from('project_team_members')
      .select('*')
      .eq('organization_id', organizationId);
    if (projectId) query = query.eq('project_id', projectId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapProjectMember(r as Record<string, unknown>));
  }

  async assignProjectMember(
    input: AssignProjectMemberInput
  ): Promise<ProjectTeamMember> {
    if (!input.projectRole.trim()) {
      throw new Error('Le rôle dans le projet est obligatoire.');
    }
    const orgMembers = await this.crmGateway.listTeamMembers(input.organizationId);
    if (!orgMembers.some((m) => m.id === input.memberId)) {
      throw new Error(
        'Le membre sélectionné n’appartient pas à cette organisation dans le CRM.'
      );
    }
    const allocationPct = Math.min(
      100,
      Math.max(0, Math.round(Number(input.allocationPct ?? 25) || 0))
    );
    const db = requireSupabase();
    const { data, error } = await db
      .from('project_team_members')
      .upsert(
        {
          organization_id: input.organizationId,
          project_id: input.projectId,
          member_id: input.memberId,
          project_role: input.projectRole.trim(),
          allocation_pct: allocationPct,
        },
        { onConflict: 'organization_id,project_id,member_id' }
      )
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapProjectMember(data as Record<string, unknown>);
  }

  async removeProjectMember(
    organizationId: string,
    projectTeamMemberId: string
  ): Promise<void> {
    const db = requireSupabase();
    const { error } = await db
      .from('project_team_members')
      .delete()
      .eq('organization_id', organizationId)
      .eq('id', projectTeamMemberId);
    if (error) throw new Error(error.message);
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
    const linkedEntityType = project.segment === 'B2B' ? 'company' : 'individual';
    const linkedEntityId =
      project.segment === 'B2B' ? project.companyId : project.individualId;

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
    const db = requireSupabase();
    let query = db
      .from('time_entries')
      .select('*')
      .eq('organization_id', organizationId)
      .order('logged_date', { ascending: false });
    if (projectId) query = query.eq('project_id', projectId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => mapTimeEntry(r as Record<string, unknown>));
  }

  async logTimeEntry(input: LogTimeEntryInput): Promise<TimeEntry> {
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

    const db = requireSupabase();
    const { data, error } = await db
      .from('time_entries')
      .insert({
        organization_id: input.organizationId,
        project_id: input.projectId,
        task_id: input.taskId,
        member_id: input.memberId,
        logged_date: input.loggedDate,
        hours,
        note: input.note.trim(),
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapTimeEntry(data as Record<string, unknown>);
  }
}
