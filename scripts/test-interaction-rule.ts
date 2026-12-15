import { crmRepository } from '../src/services/crmRepository.ts';
import type { CreateInteractionInput } from '../src/types/crm.ts';

interface TestCaseResult {
  name: string;
  passed: boolean;
  detail: string;
}

async function runTests() {
  const orgId = 'org_orvex_paris';
  const results: TestCaseResult[] = [];

  // 1. Cas B2B valide : entreprise (comp_vercors) + contact associé (cont_moreau)
  try {
    const created = await crmRepository.createInteraction({
      organizationId: orgId,
      scope: 'B2B',
      companyId: 'comp_vercors',
      contactId: 'cont_moreau',
      channel: 'Email',
      subject: 'Test B2B valide',
      summary: 'Claire Moreau est bien associée à Vercors Ingénierie.',
      occurredAt: '2026-12-14',
      authorName: 'Testeur',
    });
    results.push({
      name: '1. B2B valide (entreprise + contact associé)',
      passed: created.scope === 'B2B' && Boolean(created.id),
      detail: `Accepté -> id=${created.id}`,
    });
  } catch (err) {
    results.push({
      name: '1. B2B valide (entreprise + contact associé)',
      passed: false,
      detail: `Échec inattendu : ${err instanceof Error ? err.message : String(err)}`,
    });
  }

  // 2. Cas B2B invalide : contact manquant
  try {
    await crmRepository.createInteraction({
      organizationId: orgId,
      scope: 'B2B',
      companyId: 'comp_vercors',
      contactId: '',
      channel: 'Email',
      subject: 'Test B2B sans contact',
      summary: 'Doit être refusé.',
      occurredAt: '2026-12-14',
      authorName: 'Testeur',
    });
    results.push({
      name: '2. B2B sans contact',
      passed: false,
      detail: 'Aurait dû être rejeté',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({
      name: '2. B2B sans contact',
      passed: msg.includes('contact est obligatoire'),
      detail: `Rejeté avec : "${msg}"`,
    });
  }

  // 3. Cas B2B invalide : contact existant mais NON associé à l’entreprise
  // (Thomas Girard est chez Vercors, pas chez Hélios MedTech)
  try {
    await crmRepository.createInteraction({
      organizationId: orgId,
      scope: 'B2B',
      companyId: 'comp_helios_medtech',
      contactId: 'cont_girard',
      channel: 'Téléphone',
      subject: 'Test B2B contact non associé',
      summary: 'Doit être refusé.',
      occurredAt: '2026-12-14',
      authorName: 'Testeur',
    });
    results.push({
      name: '3. B2B contact non associé à l’entreprise',
      passed: false,
      detail: 'Aurait dû être rejeté',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({
      name: '3. B2B contact non associé à l’entreprise',
      passed: msg.includes('associé à cette entreprise'),
      detail: `Rejeté avec : "${msg}"`,
    });
  }

  // 4. Cas B2C valide : particulier seul (ind_delacroix)
  try {
    const created = await crmRepository.createInteraction({
      organizationId: orgId,
      scope: 'B2C',
      individualId: 'ind_delacroix',
      channel: 'Téléphone',
      subject: 'Test B2C valide',
      summary: 'Particulier seul sans entreprise ni contact.',
      occurredAt: '2026-12-14',
      authorName: 'Testeur',
    });
    results.push({
      name: '4. B2C valide (particulier seul)',
      passed: created.scope === 'B2C' && Boolean(created.id),
      detail: `Accepté -> id=${created.id}`,
    });
  } catch (err) {
    results.push({
      name: '4. B2C valide (particulier seul)',
      passed: false,
      detail: `Échec inattendu : ${err instanceof Error ? err.message : String(err)}`,
    });
  }

  // 5. Cas B2C invalide : particulier + entreprise (interdit)
  try {
    await crmRepository.createInteraction({
      organizationId: orgId,
      scope: 'B2C',
      individualId: 'ind_delacroix',
      companyId: 'comp_vercors',
      channel: 'Email',
      subject: 'Test B2C pollué par une entreprise',
      summary: 'Doit être refusé.',
      occurredAt: '2026-12-14',
      authorName: 'Testeur',
    } as unknown as CreateInteractionInput);
    results.push({
      name: '5. B2C avec entreprise fournie',
      passed: false,
      detail: 'Aurait dû être rejeté',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({
      name: '5. B2C avec entreprise fournie',
      passed: msg.includes('particulier seul'),
      detail: `Rejeté avec : "${msg}"`,
    });
  }

  // 6. Cas multi-entreprise isolation : entreprise d'une autre organisation (comp_nord_beton)
  try {
    await crmRepository.createInteraction({
      organizationId: orgId,
      scope: 'B2B',
      companyId: 'comp_nord_beton',
      contactId: 'cont_vandenberghe',
      channel: 'Email',
      subject: 'Test isolation organizationId',
      summary: 'Doit être refusé car hors organisation.',
      occurredAt: '2026-12-14',
      authorName: 'Testeur',
    });
    results.push({
      name: '6. Isolation multi-organisation (organizationId)',
      passed: false,
      detail: 'Aurait dû être rejeté',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({
      name: '6. Isolation multi-organisation (organizationId)',
      passed: msg.includes('introuvable dans cette organisation'),
      detail: `Rejeté avec : "${msg}"`,
    });
  }

  console.log('=== TEST RÈGLE DES INTERACTIONS ORVEX CRM ===');
  for (const r of results) {
    console.log(`[${r.passed ? 'OK' : 'ÉCHEC'}] ${r.name} -> ${r.detail}`);
  }
  const passedCount = results.filter((r) => r.passed).length;
  console.log(`Total : ${passedCount}/${results.length} tests réussis`);

  if (passedCount !== results.length) {
    process.exit(1);
  }
}

void runTests();
