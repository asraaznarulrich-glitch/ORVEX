import {
  Company,
  Contact,
  ContactCompanyLink,
  CrmInteraction,
  CrmTask,
  Individual,
  InteractionChannel,
  Lead,
  Opportunity,
  OpportunityStage,
  TeamMember,
} from '../types/crm';

export const PIPELINE_STAGES: OpportunityStage[] = [
  'Découverte',
  'Qualification',
  'Proposition',
  'Négociation',
  'Gagnée',
  'Perdue',
];

export interface StageSummary {
  stage: OpportunityStage;
  count: number;
  totalAmountEur: number;
  weightedAmountEur: number;
}

export interface AssigneeWorkload {
  memberId: string;
  memberName: string;
  openTasks: number;
  completedTasks: number;
  observingCount: number;
}

export interface ComputedDashboardMetrics {
  companiesCount: number;
  individualsCount: number;
  contactsCount: number;
  multiCompanyContactsCount: number;
  leadsCount: number;
  activeLeadsCount: number;
  openPipelineAmountEur: number;
  weightedPipelineAmountEur: number;
  wonAmountEur: number;
  winRatePct: number;
  stageSummaries: StageSummary[];
  interactionsTotal: number;
  interactionsB2B: number;
  interactionsB2C: number;
  interactionsByChannel: Array<{ channel: InteractionChannel; count: number }>;
  tasksTotal: number;
  tasksTodo: number;
  tasksInProgress: number;
  tasksDone: number;
  tasksOverdue: number;
  workloadByMember: AssigneeWorkload[];
}

export function computeCrmDashboardMetrics(params: {
  companies: Company[];
  individuals: Individual[];
  contacts: Contact[];
  links: ContactCompanyLink[];
  leads: Lead[];
  opportunities: Opportunity[];
  interactions: CrmInteraction[];
  tasks: CrmTask[];
  teamMembers: TeamMember[];
  referenceDateIso?: string;
}): ComputedDashboardMetrics {
  const {
    companies,
    individuals,
    contacts,
    links,
    leads,
    opportunities,
    interactions,
    tasks,
    teamMembers,
    referenceDateIso = new Date().toISOString().slice(0, 10),
  } = params;

  const multiCompanyContactsCount = contacts.filter(
    (c) => links.filter((l) => l.contactId === c.id).length > 1
  ).length;

  const activeLeadsCount = leads.filter(
    (l) => l.status !== 'Disqualifié'
  ).length;

  const openOpportunities = opportunities.filter(
    (o) => o.stage !== 'Gagnée' && o.stage !== 'Perdue'
  );
  const wonOpportunities = opportunities.filter((o) => o.stage === 'Gagnée');
  const closedOpportunities = opportunities.filter(
    (o) => o.stage === 'Gagnée' || o.stage === 'Perdue'
  );

  const openPipelineAmountEur = openOpportunities.reduce(
    (sum, o) => sum + o.amountEur,
    0
  );
  const weightedPipelineAmountEur = Math.round(
    openOpportunities.reduce(
      (sum, o) => sum + (o.amountEur * o.probabilityPct) / 100,
      0
    )
  );
  const wonAmountEur = wonOpportunities.reduce((sum, o) => sum + o.amountEur, 0);
  const winRatePct =
    closedOpportunities.length > 0
      ? Math.round((wonOpportunities.length / closedOpportunities.length) * 100)
      : 0;

  const stageSummaries: StageSummary[] = PIPELINE_STAGES.map((stage) => {
    const items = opportunities.filter((o) => o.stage === stage);
    const totalAmountEur = items.reduce((sum, o) => sum + o.amountEur, 0);
    const weightedAmountEur = Math.round(
      items.reduce((sum, o) => sum + (o.amountEur * o.probabilityPct) / 100, 0)
    );
    return {
      stage,
      count: items.length,
      totalAmountEur,
      weightedAmountEur,
    };
  });

  const interactionsB2B = interactions.filter((i) => i.scope === 'B2B').length;
  const interactionsB2C = interactions.filter((i) => i.scope === 'B2C').length;
  const channels: InteractionChannel[] = [
    'Email',
    'Téléphone',
    'Réunion',
    'Note interne',
  ];
  const interactionsByChannel = channels.map((channel) => ({
    channel,
    count: interactions.filter((i) => i.channel === channel).length,
  }));

  const tasksTodo = tasks.filter((t) => t.status === 'À faire').length;
  const tasksInProgress = tasks.filter((t) => t.status === 'En cours').length;
  const tasksDone = tasks.filter((t) => t.status === 'Terminée').length;
  const tasksOverdue = tasks.filter(
    (t) => t.status !== 'Terminée' && t.dueDate < referenceDateIso
  ).length;

  const workloadByMember: AssigneeWorkload[] = teamMembers.map((member) => ({
    memberId: member.id,
    memberName: member.name,
    openTasks: tasks.filter(
      (t) => t.assigneeId === member.id && t.status !== 'Terminée'
    ).length,
    completedTasks: tasks.filter(
      (t) => t.assigneeId === member.id && t.status === 'Terminée'
    ).length,
    observingCount: tasks.filter((t) => t.observerIds.includes(member.id)).length,
  }));

  return {
    companiesCount: companies.length,
    individualsCount: individuals.length,
    contactsCount: contacts.length,
    multiCompanyContactsCount,
    leadsCount: leads.length,
    activeLeadsCount,
    openPipelineAmountEur,
    weightedPipelineAmountEur,
    wonAmountEur,
    winRatePct,
    stageSummaries,
    interactionsTotal: interactions.length,
    interactionsB2B,
    interactionsB2C,
    interactionsByChannel,
    tasksTotal: tasks.length,
    tasksTodo,
    tasksInProgress,
    tasksDone,
    tasksOverdue,
    workloadByMember,
  };
}
