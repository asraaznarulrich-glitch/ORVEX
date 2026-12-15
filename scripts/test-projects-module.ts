import fs from 'node:fs';
import path from 'node:path';
import { billingRepository } from '../src/services/billingRepository.ts';
import { crmRepository } from '../src/services/crmRepository.ts';
import {
  IBillingModuleGateway,
  ICrmModuleGateway,
  billingModuleGateway,
  crmModuleGateway,
} from '../src/services/moduleContracts.ts';
import {
  computeProjectProgressSummary,
  computeProjectsOverviewMetrics,
  computeTaskLoggedHours,
} from '../src/services/projectMetrics.ts';
import {
  LocalSampleProjectsRepository,
  projectsRepository,
} from '../src/services/projectsRepository.ts';

interface ProjectTestResult {
  category: string;
  name: string;
  passed: boolean;
  detail: string;
}

const results: ProjectTestResult[] = [];

function record(category: string, name: string, passed: boolean, detail: string) {
  results.push({ category, name, passed, detail });
}

async function runProjectsTests() {
  const parisOrg = 'org_orvex_paris';
  const nordOrg = 'org_atelier_nord';

  // =========================================================================
  // 1. PROJETS LIÉS AU CRM & FACTURATION SANS DUPLICATION
  // =========================================================================
  try {
    await projectsRepository.createProject({
      organizationId: parisOrg,
      name: 'Projet B2B incohérent',
      description: 'Test rejet contact non associé',
      startDate: '2026-12-15',
      dueDate: '2027-01-15',
      segment: 'B2B',
      companyId: 'comp_helios_medtech',
      contactId: 'cont_chabert', // rattaché à Maison Berlioz, pas Hélios
    });
    record(
      'Clients CRM & Facturation',
      '1.1 Rejet projet B2B si le contact n’est pas associé à l’entreprise',
      false,
      'Aurait dû rejeter un contact non lié à l’entreprise.'
    );
  } catch (err) {
    record(
      'Clients CRM & Facturation',
      '1.1 Rejet projet B2B si le contact n’est pas associé à l’entreprise',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  try {
    await projectsRepository.createProject({
      organizationId: parisOrg,
      name: 'Projet devis autre client',
      description: 'Test rejet devis d’un autre client',
      startDate: '2026-12-15',
      dueDate: '2027-01-15',
      segment: 'B2B',
      companyId: 'comp_helios_medtech',
      quoteId: 'quo_1', // devis de comp_vercors
    });
    record(
      'Clients CRM & Facturation',
      '1.2 Rejet si le devis rattaché appartient à un autre client CRM',
      false,
      'Aurait dû rejeter le devis appartenant à un autre client.'
    );
  } catch (err) {
    record(
      'Clients CRM & Facturation',
      '1.2 Rejet si le devis rattaché appartient à un autre client CRM',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  // =========================================================================
  // 2. CRÉATION D'UN PROJET À PARTIR D'UN DEVIS ACCEPTÉ
  // =========================================================================
  try {
    await projectsRepository.createProjectFromAcceptedQuote({
      organizationId: parisOrg,
      quoteId: 'quo_2', // statut 'Envoyé'
    });
    record(
      'Devis accepté -> Projet',
      '2.1 Blocage création projet si le devis n’est pas au statut Accepté',
      false,
      'Un devis Envoyé ne doit pas générer de projet.'
    );
  } catch (err) {
    record(
      'Devis accepté -> Projet',
      '2.1 Blocage création projet si le devis n’est pas au statut Accepté',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  const projectFromQuote = await projectsRepository.createProjectFromAcceptedQuote({
    organizationId: parisOrg,
    quoteId: 'quo_1', // Devis Accepté (comp_vercors, cont_moreau, 2 lignes)
    leadMemberId: 'tm_dupont',
  });
  const milestonesFromQuote = await projectsRepository.listMilestones(
    parisOrg,
    projectFromQuote.id
  );
  const projectTasksFromQuote = await projectsRepository.listProjectTasks(
    parisOrg,
    projectFromQuote.id
  );
  const crmTasksAll = await crmRepository.listTasks(parisOrg);
  const presentInCrmRepo = projectTasksFromQuote.every((pt) =>
    crmTasksAll.some((ct) => ct.id === pt.id)
  );
  record(
    'Devis accepté -> Projet',
    '2.2 Création projet depuis devis Accepté (quo_1) avec jalon + tâches CRM uniques',
    projectFromQuote.quoteId === 'quo_1' &&
      projectFromQuote.segment === 'B2B' &&
      projectFromQuote.companyId === 'comp_vercors' &&
      projectFromQuote.contactId === 'cont_moreau' &&
      milestonesFromQuote.length === 1 &&
      projectTasksFromQuote.length === 3 &&
      presentInCrmRepo,
    `Projet ${projectFromQuote.code}, Jalon=${milestonesFromQuote[0]?.title}, Tâches CRM créées=${projectTasksFromQuote.length}, Présentes dans crmRepository=${presentInCrmRepo}`
  );

  // =========================================================================
  // 3. JALONS, TÂCHES & SOUS-TÂCHES (RÉUTILISANT CrmTask : 1 RESP, N OBS)
  // =========================================================================
  const parentTask = projectTasksFromQuote[0];
  const createdSubtask = await projectsRepository.createProjectTask({
    organizationId: parisOrg,
    projectId: projectFromQuote.id,
    milestoneId: milestonesFromQuote[0].id,
    parentTaskId: parentTask.id,
    title: 'Sous-tâche : Vérifier prérequis réseau Vercors',
    description: 'Contrôle ports Modbus et VPN avant intervention.',
    priority: 'Haute',
    dueDate: '2026-12-23',
    assigneeId: 'tm_laurent',
    observerIds: ['tm_dupont', 'tm_laurent', 'tm_bernard', 'tm_dupont'], // doublon + responsable à filtrer
  });
  const crmTasksAfterSub = await crmRepository.listTasks(parisOrg);
  const storedSubtask = crmTasksAfterSub.find((t) => t.id === createdSubtask.id);
  record(
    'Tâches CRM & Sous-tâches',
    '3.1 Sous-tâche créée dans CrmTask (1 responsable unique, observateurs dédupliqués)',
    Boolean(storedSubtask) &&
      storedSubtask?.parentTaskId === parentTask.id &&
      storedSubtask?.assigneeId === 'tm_laurent' &&
      storedSubtask?.observerIds.length === 2 &&
      !storedSubtask?.observerIds.includes('tm_laurent'),
    `parentTaskId=${storedSubtask?.parentTaskId}, resp=${storedSubtask?.assigneeId}, obs=[${storedSubtask?.observerIds.join(',')}]`
  );

  // Rejet sous-tâche de sous-tâche (profondeur > 1)
  try {
    await projectsRepository.createProjectTask({
      organizationId: parisOrg,
      projectId: projectFromQuote.id,
      parentTaskId: createdSubtask.id,
      title: 'Sous-sous-tâche interdite',
      description: '',
      priority: 'Basse',
      dueDate: '2026-12-24',
      assigneeId: 'tm_laurent',
      observerIds: [],
    });
    record(
      'Tâches CRM & Sous-tâches',
      '3.2 Rejet sous-tâche imbriquée sur une autre sous-tâche',
      false,
      'Une sous-tâche ne doit pas pouvoir devenir parente d’une autre sous-tâche.'
    );
  } catch (err) {
    record(
      'Tâches CRM & Sous-tâches',
      '3.2 Rejet sous-tâche imbriquée sur une autre sous-tâche',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  // Mise à jour du statut d'une tâche projet synchronisée dans CrmTask
  await projectsRepository.updateProjectTaskStatus(
    parisOrg,
    createdSubtask.id,
    'Terminée'
  );
  const refreshedCrmSubtask = (await crmRepository.listTasks(parisOrg)).find(
    (t) => t.id === createdSubtask.id
  );
  record(
    'Tâches CRM & Sous-tâches',
    '3.3 Mise à jour de statut répercutée dans le dépôt CRM unique',
    refreshedCrmSubtask?.status === 'Terminée',
    `Statut CRM de ${createdSubtask.id} = ${refreshedCrmSubtask?.status}`
  );

  // =========================================================================
  // 4. SUIVI DU TEMPS SAISI À LA MAIN & CUMUL PARENT + SOUS-TÂCHES
  // =========================================================================
  try {
    await projectsRepository.logTimeEntry({
      organizationId: parisOrg,
      projectId: projectFromQuote.id,
      taskId: parentTask.id,
      memberId: 'tm_dupont',
      loggedDate: '2026-12-15',
      hours: 0,
      note: 'Durée nulle invalide',
    });
    record(
      'Suivi du temps manuel',
      '4.1 Rejet saisie manuelle <= 0 h ou > 24 h',
      false,
      'Aurait dû rejeter 0 h.'
    );
  } catch (err) {
    record(
      'Suivi du temps manuel',
      '4.1 Rejet saisie manuelle <= 0 h ou > 24 h',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  await projectsRepository.logTimeEntry({
    organizationId: parisOrg,
    projectId: projectFromQuote.id,
    taskId: parentTask.id,
    memberId: 'tm_dupont',
    loggedDate: '2026-12-15',
    hours: 2.25,
    note: 'Cadrage initial',
  });
  await projectsRepository.logTimeEntry({
    organizationId: parisOrg,
    projectId: projectFromQuote.id,
    taskId: createdSubtask.id,
    memberId: 'tm_laurent',
    loggedDate: '2026-12-15',
    hours: 1.5,
    note: 'Tests VPN',
  });
  const tasksNow = await projectsRepository.listProjectTasks(
    parisOrg,
    projectFromQuote.id
  );
  const entriesNow = await projectsRepository.listTimeEntries(
    parisOrg,
    projectFromQuote.id
  );
  const rollup = computeTaskLoggedHours(parentTask.id, tasksNow, entriesNow);
  record(
    'Suivi du temps manuel',
    '4.2 Cumul temps tâche parente (2.25 h) + sous-tâche (1.5 h) = 3.75 h',
    rollup.directHours === 2.25 &&
      rollup.subtasksHours === 1.5 &&
      rollup.totalHours === 3.75,
    `Direct=${rollup.directHours}h, Sous-tâches=${rollup.subtasksHours}h, Total=${rollup.totalHours}h`
  );

  // =========================================================================
  // 5. ÉQUIPE PROJET AVEC RÔLES PROPRES AU PROJET (SANS DUPLICATION CRM)
  // =========================================================================
  const assigned = await projectsRepository.assignProjectMember({
    organizationId: parisOrg,
    projectId: projectFromQuote.id,
    memberId: 'tm_laurent', // rôle CRM: Chef de projet déploiement
    projectRole: 'Référent réseau & recette',
    allocationPct: 35,
  });
  let crossOrgRejected = false;
  try {
    await projectsRepository.assignProjectMember({
      organizationId: parisOrg,
      projectId: projectFromQuote.id,
      memberId: 'tm_nord_1', // appartient à org_atelier_nord
      projectRole: 'Intrus',
    });
  } catch {
    crossOrgRejected = true;
  }
  record(
    'Équipe projet',
    '5.1 Rôle propre au projet distinct du CRM et isolation inter-organisation',
    assigned.projectRole === 'Référent réseau & recette' &&
      assigned.allocationPct === 35 &&
      crossOrgRejected,
    `Rôle projet=${assigned.projectRole} (${assigned.allocationPct}%), Rejet membre autre org=${crossOrgRejected}`
  );

  // =========================================================================
  // 6. VÉRIFICATION DES FRONTIÈRES INTER-MODULES (CONTRATS + ZÉRO MUTATION)
  // =========================================================================
  const repoSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/projectsRepository.ts'),
    'utf8'
  );
  const noDirectRepoImports =
    !repoSource.includes('crmRepository') &&
    !repoSource.includes('billingRepository');

  const gatewayCalls: string[] = [];
  const spyCrmGateway: ICrmModuleGateway = {
    getCompany: async (orgId, id) => {
      gatewayCalls.push(`crm.getCompany(${orgId},${id})`);
      return crmModuleGateway.getCompany(orgId, id);
    },
    getIndividual: async (orgId, id) => {
      gatewayCalls.push(`crm.getIndividual(${orgId},${id})`);
      return crmModuleGateway.getIndividual(orgId, id);
    },
    getContact: async (orgId, id) => {
      gatewayCalls.push(`crm.getContact(${orgId},${id})`);
      return crmModuleGateway.getContact(orgId, id);
    },
    isContactLinkedToCompany: async (orgId, cId, ctId) => {
      gatewayCalls.push(`crm.isContactLinkedToCompany(${orgId},${cId},${ctId})`);
      return crmModuleGateway.isContactLinkedToCompany(orgId, cId, ctId);
    },
    listTeamMembers: async (orgId) => {
      gatewayCalls.push(`crm.listTeamMembers(${orgId})`);
      return crmModuleGateway.listTeamMembers(orgId);
    },
    listTasks: async (orgId) => {
      gatewayCalls.push(`crm.listTasks(${orgId})`);
      return crmModuleGateway.listTasks(orgId);
    },
    listCompanies: async (orgId) => {
      gatewayCalls.push(`crm.listCompanies(${orgId})`);
      return crmModuleGateway.listCompanies(orgId);
    },
    listContactsForCompany: async (orgId, companyId) => {
      gatewayCalls.push(`crm.listContactsForCompany(${orgId},${companyId})`);
      return crmModuleGateway.listContactsForCompany(orgId, companyId);
    },
    createTask: async (input) => {
      gatewayCalls.push(`crm.createTask(${input.title})`);
      return crmModuleGateway.createTask(input);
    },
    updateTaskStatus: async (orgId, taskId, status) => {
      gatewayCalls.push(`crm.updateTaskStatus(${taskId},${status})`);
      return crmModuleGateway.updateTaskStatus(orgId, taskId, status);
    },
  };
  const spyBillingGateway: IBillingModuleGateway = {
    listQuotes: async (orgId) => {
      gatewayCalls.push(`billing.listQuotes(${orgId})`);
      return billingModuleGateway.listQuotes(orgId);
    },
    getQuoteById: async (orgId, quoteId) => {
      gatewayCalls.push(`billing.getQuoteById(${orgId},${quoteId})`);
      return billingModuleGateway.getQuoteById(orgId, quoteId);
    },
    listInvoices: async (orgId) => {
      gatewayCalls.push(`billing.listInvoices(${orgId})`);
      return billingModuleGateway.listInvoices(orgId);
    },
    getInvoiceById: async (orgId, invoiceId) => {
      gatewayCalls.push(`billing.getInvoiceById(${orgId},${invoiceId})`);
      return billingModuleGateway.getInvoiceById(orgId, invoiceId);
    },
  };

  const isolatedRepo = new LocalSampleProjectsRepository(
    spyCrmGateway,
    spyBillingGateway
  );
  const quotesCountBefore = (await billingRepository.listQuotes(nordOrg)).length;
  const isoProj = await isolatedRepo.createProjectFromAcceptedQuote({
    organizationId: nordOrg,
    quoteId: 'quo_4', // Devis Accepté Atelier Nord (B2C ind_lefevre)
  });
  const quotesCountAfter = (await billingRepository.listQuotes(nordOrg)).length;
  const nordQuote = await billingModuleGateway.getQuoteById(nordOrg, 'quo_4');

  const passedBoundary =
    noDirectRepoImports &&
    gatewayCalls.includes(`billing.getQuoteById(${nordOrg},quo_4)`) &&
    gatewayCalls.includes(`crm.getIndividual(${nordOrg},ind_lefevre)`) &&
    gatewayCalls.some((c) => c.startsWith('crm.createTask(')) &&
    quotesCountBefore === quotesCountAfter &&
    nordQuote?.status === 'Accepté' && // le module Projets ne modifie pas le devis Billing
    isoProj.quoteId === 'quo_4';

  record(
    'Frontières inter-modules',
    '6.1 Communication stricte par ICrmModuleGateway / IBillingModuleGateway sans mutation directe',
    passedBoundary,
    `Imports directs interdits absents=${noDirectRepoImports}, Appels gateway=[${gatewayCalls.join(' ; ')}], Devis quo_4 inchangé=${nordQuote?.status}`
  );

  // Vérification des métriques agrégées Paris
  const parisProjects = await projectsRepository.listProjects(parisOrg);
  const parisMs = await projectsRepository.listMilestones(parisOrg);
  const parisTasks = await projectsRepository.listProjectTasks(parisOrg);
  const parisEntries = await projectsRepository.listTimeEntries(parisOrg);
  const overview = computeProjectsOverviewMetrics({
    projects: parisProjects,
    milestones: parisMs,
    tasks: parisTasks,
    timeEntries: parisEntries,
  });
  const proj1Summary = computeProjectProgressSummary({
    projectId: 'proj_1',
    milestones: parisMs,
    tasks: parisTasks,
    timeEntries: parisEntries,
  });
  record(
    'Indicateurs projets',
    '6.2 Cohérence des indicateurs consolidés Paris et proj_1',
    overview.totalProjects === 3 &&
      proj1Summary.totalHoursLogged === 15.25 &&
      overview.totalHoursLogged === 24,
    `Paris Projets=${overview.totalProjects}, HeuresParis=${overview.totalHoursLogged}h, HeuresProj1=${proj1Summary.totalHoursLogged}h`
  );

  // Rapport console
  console.log('\n=== RÉSULTATS DES TESTS PROJETS & TÂCHES ===\n');
  let failures = 0;
  for (const r of results) {
    const badge = r.passed ? '[OK]' : '[ÉCHEC]';
    if (!r.passed) failures += 1;
    console.log(`${badge} [${r.category}] ${r.name}\n     -> ${r.detail}`);
  }
  console.log(`\nBilan : ${results.length - failures}/${results.length} tests réussis.\n`);

  if (failures > 0) {
    process.exit(1);
  }
}

runProjectsTests();
