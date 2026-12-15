import { crmRepository } from '../src/services/crmRepository.ts';
import { computeCrmDashboardMetrics } from '../src/services/dashboardMetrics.ts';
import type { CreateInteractionInput } from '../src/types/crm.ts';

interface AuditCaseResult {
  category: string;
  name: string;
  passed: boolean;
  detail: string;
}

const results: AuditCaseResult[] = [];

function record(category: string, name: string, passed: boolean, detail: string) {
  results.push({ category, name, passed, detail });
}

async function runFullAudit() {
  const parisOrg = 'org_orvex_paris';
  const nordOrg = 'org_atelier_nord';

  // =========================================================================
  // 1. CONTACTS MULTI-ENTREPRISES & RÔLES DISTINCTS
  // =========================================================================
  const claireLinks = await crmRepository.listCompanyAffiliationsForContact(
    parisOrg,
    'cont_moreau'
  );
  const rolesAreDistinct =
    claireLinks.length === 3 &&
    new Set(claireLinks.map((a) => a.link.role)).size === 3;
  record(
    'Contacts multi-entreprises',
    '1.1 Un contact peut être rattaché à plusieurs entreprises avec un rôle distinct',
    rolesAreDistinct,
    `${claireLinks.length} mandats (${claireLinks.map((a) => `${a.company.name}: ${a.link.role}`).join(' | ')})`
  );

  // Ajout puis mise à jour d'un lien contact-entreprise
  const addedLink = await crmRepository.linkContactToCompany({
    organizationId: parisOrg,
    contactId: 'cont_girard',
    companyId: 'comp_maison_berlioz',
    role: 'Auditeur automatisation',
    department: 'Technique',
    isPrimary: false,
  });
  const updatedLink = await crmRepository.linkContactToCompany({
    organizationId: parisOrg,
    contactId: 'cont_girard',
    companyId: 'comp_maison_berlioz',
    role: 'Expert technique externe',
    department: 'Ingénierie',
    isPrimary: false,
  });
  record(
    'Contacts multi-entreprises',
    '1.2 Rattachement et mise à jour de rôle sur une seconde entreprise',
    addedLink.id === updatedLink.id && updatedLink.role === 'Expert technique externe',
    `linkId=${updatedLink.id}, rôle="${updatedLink.role}"`
  );
  await crmRepository.removeContactCompanyLink(parisOrg, addedLink.id);

  // Rejet d'un lien cross-organisation
  try {
    await crmRepository.linkContactToCompany({
      organizationId: parisOrg,
      contactId: 'cont_vandenberghe', // appartient à org_atelier_nord
      companyId: 'comp_vercors',
      role: 'Test cross-org',
      department: 'Test',
      isPrimary: false,
    });
    record(
      'Contacts multi-entreprises',
      '1.3 Rejet rattachement inter-organisations',
      false,
      'Aurait dû être rejeté'
    );
  } catch (err) {
    record(
      'Contacts multi-entreprises',
      '1.3 Rejet rattachement inter-organisations',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  // =========================================================================
  // 2. INTERACTIONS B2B / B2C
  // =========================================================================
  try {
    await crmRepository.createInteraction({
      organizationId: parisOrg,
      scope: 'B2B',
      companyId: 'comp_helios_medtech',
      contactId: 'cont_chabert', // associé à Maison Berlioz, pas Hélios
      channel: 'Téléphone',
      subject: 'Audit contact non lié',
      summary: 'Doit échouer.',
      occurredAt: '2026-12-14',
      authorName: 'Audit',
    });
    record('Interactions B2B/B2C', '2.1 B2B rejette contact non associé', false, 'Accepté à tort');
  } catch (err) {
    record(
      'Interactions B2B/B2C',
      '2.1 B2B rejette contact non associé',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  try {
    await crmRepository.createInteraction({
      organizationId: parisOrg,
      scope: 'B2C',
      individualId: 'ind_delacroix',
      contactId: 'cont_moreau',
      channel: 'Email',
      subject: 'Audit B2C avec contact B2B',
      summary: 'Doit échouer.',
      occurredAt: '2026-12-14',
      authorName: 'Audit',
    } as unknown as CreateInteractionInput);
    record('Interactions B2B/B2C', '2.2 B2C rejette présence de contactId', false, 'Accepté à tort');
  } catch (err) {
    record(
      'Interactions B2B/B2C',
      '2.2 B2C rejette présence de contactId',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  // =========================================================================
  // 3. TÂCHES : UN SEUL RESPONSABLE, PLUSIEURS OBSERVATEURS
  // =========================================================================
  try {
    await crmRepository.createTask({
      organizationId: parisOrg,
      title: 'Tâche sans responsable',
      description: 'Doit échouer',
      status: 'À faire',
      priority: 'Normale',
      dueDate: '2026-12-30',
      assigneeId: '',
      observerIds: ['tm_bernard'],
    });
    record('Tâches', '3.1 Rejet tâche sans responsable', false, 'Aurait dû être rejetée');
  } catch (err) {
    record(
      'Tâches',
      '3.1 Rejet tâche sans responsable',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  try {
    await crmRepository.createTask({
      organizationId: parisOrg,
      title: 'Tâche responsable autre organisation',
      description: 'Doit échouer',
      status: 'À faire',
      priority: 'Normale',
      dueDate: '2026-12-30',
      assigneeId: 'tm_nord_1', // org_atelier_nord
      observerIds: [],
    });
    record(
      'Tâches',
      '3.2 Rejet responsable hors organisation',
      false,
      'Aurait dû être rejetée'
    );
  } catch (err) {
    record(
      'Tâches',
      '3.2 Rejet responsable hors organisation',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  const createdTask = await crmRepository.createTask({
    organizationId: parisOrg,
    title: 'Relance contrat Q1',
    description: 'Vérifier déduplication observateurs et exclusion du responsable.',
    status: 'À faire',
    priority: 'Haute',
    dueDate: '2026-12-28',
    assigneeId: 'tm_dupont',
    observerIds: ['tm_dupont', 'tm_bernard', 'tm_laurent', 'tm_bernard'],
    linkedEntityType: 'company',
    linkedEntityId: 'comp_vercors',
  });
  const taskRuleOk =
    typeof createdTask.assigneeId === 'string' &&
    createdTask.assigneeId === 'tm_dupont' &&
    createdTask.observerIds.length === 2 &&
    !createdTask.observerIds.includes('tm_dupont');
  record(
    'Tâches',
    '3.3 Un seul responsable + observateurs multiples dédupliqués (hors responsable)',
    taskRuleOk,
    `assigneeId=${createdTask.assigneeId}, observers=[${createdTask.observerIds.join(', ')}]`
  );

  // =========================================================================
  // 4. PORTAIL CLIENT : VALIDATION OBLIGATOIRE & ZÉRO NOTE INTERNE
  // =========================================================================
  try {
    await crmRepository.createPortalAccount({
      organizationId: parisOrg,
      scope: 'B2B',
      companyId: 'comp_helios_medtech',
      contactId: 'cont_girard', // non associé à Hélios
      actorMemberId: 'tm_dupont',
    });
    record(
      'Portail client',
      '4.1 Rejet création accès portail B2B si contact non associé',
      false,
      'Aurait dû être rejeté'
    );
  } catch (err) {
    record(
      'Portail client',
      '4.1 Rejet création accès portail B2B si contact non associé',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  try {
    await crmRepository.createPortalAccount({
      organizationId: parisOrg,
      scope: 'B2C',
      individualId: 'ind_lefevre', // org_atelier_nord
      actorMemberId: 'tm_dupont',
    });
    record(
      'Portail client',
      '4.2 Rejet création accès portail B2C inter-organisations',
      false,
      'Aurait dû être rejeté'
    );
  } catch (err) {
    record(
      'Portail client',
      '4.2 Rejet création accès portail B2C inter-organisations',
      true,
      err instanceof Error ? err.message : String(err)
    );
  }

  // Vérification stricte de zéro fuite de notes internes dans tous les snapshots validés
  const allPortalAccs = [
    ...(await crmRepository.listPortalAccounts(parisOrg)),
    ...(await crmRepository.listPortalAccounts(nordOrg)),
  ];
  const allInternalNotes: string[] = [
    ...(await crmRepository.listCompanies(parisOrg)).map((c) => c.notes),
    ...(await crmRepository.listCompanies(nordOrg)).map((c) => c.notes),
    ...(await crmRepository.listIndividuals(parisOrg)).map((i) => i.notes),
    ...(await crmRepository.listIndividuals(nordOrg)).map((i) => i.notes),
    ...(await crmRepository.listContacts(parisOrg)).map((c) => c.notes),
    ...(await crmRepository.listContacts(nordOrg)).map((c) => c.notes),
    ...(await crmRepository.listOpportunities(parisOrg)).map((o) => o.notes),
    ...(await crmRepository.listOpportunities(nordOrg)).map((o) => o.notes),
  ].filter(Boolean);

  let leakDetected = false;
  let leakDetail = 'Aucune note interne trouvée dans aucun snapshot portail.';
  for (const acc of allPortalAccs) {
    const snap = await crmRepository.getClientPortalSnapshot(acc.organizationId, acc.id);
    const json = JSON.stringify(snap ?? {});
    for (const note of allInternalNotes) {
      if (json.includes(note)) {
        leakDetected = true;
        leakDetail = `Fuite dans ${acc.id}: "${note}"`;
      }
    }
    if (json.includes('Note interne') || json.includes('"notes"')) {
      leakDetected = true;
      leakDetail = `Champ notes ou Note interne exposé dans ${acc.id}`;
    }
  }
  record(
    'Portail client',
    '4.3 Aucune note interne CRM dans les snapshots portail (toutes organisations)',
    !leakDetected,
    leakDetail
  );

  // =========================================================================
  // 5. PERMISSIONS SIMULÉES & VUES PRIVÉES
  // =========================================================================
  const camilleLeads = (await crmRepository.listLeads(parisOrg)).filter(
    (l) => l.ownerId === 'tm_bernard'
  );
  const camilleOpps = (await crmRepository.listOpportunities(parisOrg)).filter(
    (o) => o.ownerId === 'tm_bernard'
  );
  const camilleTasks = (await crmRepository.listTasks(parisOrg)).filter(
    (t) => t.assigneeId === 'tm_bernard' || t.observerIds.includes('tm_bernard')
  );
  record(
    'Permissions simulées',
    '5.1 Filtrage vue privée Utilisateur (responsable/observateur uniquement)',
    camilleLeads.length > 0 && camilleOpps.length > 0 && camilleTasks.length > 0,
    `Camille Bernard voit ${camilleLeads.length} prospect(s), ${camilleOpps.length} opp(s), ${camilleTasks.length} tâche(s)`
  );

  // =========================================================================
  // 6. PIPELINE, CONVERSION PROSPECT -> OPPORTUNITÉ & MÉTRIQUES
  // =========================================================================
  const newLead = await crmRepository.createLead({
    organizationId: parisOrg,
    title: 'Projet test audit pipeline',
    source: 'Audit',
    segment: 'B2B',
    estimatedValueEur: 50000,
    status: 'Nouveau',
    companyId: 'comp_vercors',
    contactId: 'cont_moreau',
    ownerId: 'tm_dupont',
    notes: 'Note interne confidentielle test',
  });
  const convertedOpp = await crmRepository.convertLeadToOpportunity(parisOrg, newLead.id);
  const wonOpp = await crmRepository.updateOpportunityStage(
    parisOrg,
    convertedOpp.id,
    'Gagnée'
  );
  const metrics = computeCrmDashboardMetrics({
    companies: await crmRepository.listCompanies(parisOrg),
    individuals: await crmRepository.listIndividuals(parisOrg),
    contacts: await crmRepository.listContacts(parisOrg),
    links: await crmRepository.listAllLinks(parisOrg),
    leads: await crmRepository.listLeads(parisOrg),
    opportunities: await crmRepository.listOpportunities(parisOrg),
    interactions: await crmRepository.listInteractions(parisOrg),
    tasks: await crmRepository.listTasks(parisOrg),
    teamMembers: await crmRepository.listTeamMembers(parisOrg),
  });
  record(
    'Pipeline & Tableau de bord',
    '6.1 Conversion prospect -> opportunité + calcul des KPI',
    convertedOpp.stage === 'Qualification' &&
      wonOpp.probabilityPct === 100 &&
      metrics.wonAmountEur >= 88500,
    `wonAmountEur=${metrics.wonAmountEur}€, openPipeline=${metrics.openPipelineAmountEur}€`
  );

  // Vérification que la note du nouveau lead converti en opp ne fuit pas non plus dans le portail Vercors
  const vercorsSnapAfter = await crmRepository.getClientPortalSnapshot(
    parisOrg,
    'pa_vercors_moreau'
  );
  const noLeakNewOpp = !JSON.stringify(vercorsSnapAfter).includes(
    'Note interne confidentielle test'
  );
  record(
    'Portail client',
    '6.2 Note interne d’opportunité convertie exclue du portail client',
    noLeakNewOpp,
    noLeakNewOpp ? 'Exclue avec succès' : 'FUITE DÉTECTÉE'
  );

  // Affichage du rapport
  console.log('=== AUDIT COMPLET ORVEX CRM ===');
  for (const r of results) {
    console.log(`[${r.passed ? 'OK' : 'ÉCHEC'}] (${r.category}) ${r.name} -> ${r.detail}`);
  }
  const okCount = results.filter((r) => r.passed).length;
  console.log(`Total audit : ${okCount}/${results.length} contrôles réussis`);

  if (okCount !== results.length) {
    process.exit(1);
  }
}

void runFullAudit();
