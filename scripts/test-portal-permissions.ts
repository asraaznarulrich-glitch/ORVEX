import { crmRepository } from '../src/services/crmRepository.ts';

async function runPortalAndPermissionChecks() {
  const orgId = 'org_orvex_paris';
  const results: Array<{ name: string; passed: boolean; detail: string }> = [];

  // 1. Accès portail non validé ("En attente") : aucune info compte ni notes exposées
  const pendingSnap = await crmRepository.getClientPortalSnapshot(
    orgId,
    'pa_helios_rossi'
  );
  results.push({
    name: '1. Portail non validé (En attente) bloque les informations du compte',
    passed:
      pendingSnap !== null &&
      pendingSnap.isValidated === false &&
      pendingSnap.accountSummary === null &&
      pendingSnap.opportunities.length === 0 &&
      pendingSnap.tasks.length === 0 &&
      pendingSnap.messages.length === 0,
    detail: `isValidated=${pendingSnap?.isValidated}, accountSummary=${pendingSnap?.accountSummary}`,
  });

  // 2. Client non validé ne peut pas envoyer de message
  try {
    await crmRepository.sendPortalMessage({
      organizationId: orgId,
      portalAccountId: 'pa_helios_rossi',
      senderType: 'Client',
      senderName: 'Élodie Rossi',
      body: 'Message non autorisé',
    });
    results.push({
      name: '2. Messagerie client bloquée avant validation entreprise',
      passed: false,
      detail: 'Aurait dû être refusé',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({
      name: '2. Messagerie client bloquée avant validation entreprise',
      passed: msg.includes('validé'),
      detail: `Rejeté avec : "${msg}"`,
    });
  }

  // 3. Portail validé : exposition du compte sans aucune note interne
  const company = await crmRepository.getCompanyById(orgId, 'comp_vercors');
  const validatedSnap = await crmRepository.getClientPortalSnapshot(
    orgId,
    'pa_vercors_moreau'
  );
  const serialized = JSON.stringify(validatedSnap ?? {});
  const leaksInternalNotes =
    (company?.notes && serialized.includes(company.notes)) ||
    serialized.includes('"notes"') ||
    serialized.includes('Note interne');

  results.push({
    name: '3. Portail validé exclut strictement toutes les notes internes',
    passed:
      validatedSnap !== null &&
      validatedSnap.isValidated === true &&
      validatedSnap.accountSummary !== null &&
      !leaksInternalNotes,
    detail: leaksInternalNotes
      ? 'FUITE DÉTECTÉE dans ClientPortalSnapshot'
      : 'Aucune note interne présente dans la projection portail',
  });

  // 4. Permissions simulées : Utilisateur standard refusé sur la configuration générale
  const cfg = await crmRepository.getPortalConfig(orgId);
  try {
    await crmRepository.updatePortalConfig(orgId, cfg, 'tm_bernard');
    results.push({
      name: '4. Permissions simulées : Utilisateur bloqué sur config portail',
      passed: false,
      detail: 'Aurait dû être refusé',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({
      name: '4. Permissions simulées : Utilisateur bloqué sur config portail',
      passed: msg.includes('Administrateurs CRM'),
      detail: `Rejeté avec : "${msg}"`,
    });
  }

  // 5. Permissions simulées : Admin autorisé à valider un accès client
  try {
    const updated = await crmRepository.updatePortalAccountStatus(
      orgId,
      'pa_benali',
      'Validé',
      'tm_dupont'
    );
    const unlockedSnap = await crmRepository.getClientPortalSnapshot(orgId, 'pa_benali');
    results.push({
      name: '5. Admin valide un accès client -> portail débloqué',
      passed:
        updated.accessStatus === 'Validé' &&
        unlockedSnap?.isValidated === true &&
        unlockedSnap.accountSummary !== null,
      detail: `Statut=${updated.accessStatus}, isValidated=${unlockedSnap?.isValidated}`,
    });
  } catch (err) {
    results.push({
      name: '5. Admin valide un accès client -> portail débloqué',
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  console.log('=== TEST PORTAIL CLIENT & PERMISSIONS SIMULÉES ORVEX ===');
  for (const r of results) {
    console.log(`[${r.passed ? 'OK' : 'ÉCHEC'}] ${r.name} -> ${r.detail}`);
  }
  const passedCount = results.filter((r) => r.passed).length;
  console.log(`Total : ${passedCount}/${results.length} tests réussis`);

  if (passedCount !== results.length) {
    process.exit(1);
  }
}

void runPortalAndPermissionChecks();
