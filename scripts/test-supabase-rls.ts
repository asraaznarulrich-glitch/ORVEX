import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const ROOT = process.cwd();
const SQL_PATH = path.join(ROOT, 'supabase/migrations/202612150001_orvex_schema.sql');

const EXPECTED_TABLES = [
  'organizations',
  'team_members',
  'organization_invitations',
  'audit_logs',
  'companies',
  'individuals',
  'contacts',
  'contact_company_links',
  'crm_interactions',
  'leads',
  'opportunities',
  'organization_billing_settings',
  'catalog_items',
  'quotes',
  'quote_lines',
  'invoices',
  'invoice_lines',
  'manual_payments',
  'projects',
  'project_milestones',
  'project_team_members',
  'crm_tasks',
  'time_entries',
  'portal_configs',
  'client_portal_accounts',
  'portal_messages',
];

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function runStaticAudit() {
  console.log('=== PARTIE A : Audit statique du schéma SQL, RLS, contraintes et hygiène des secrets ===');
  const sql = fs.readFileSync(SQL_PATH, 'utf8');

  // 1. Toutes les tables attendues existent
  for (const tbl of EXPECTED_TABLES) {
    assert(
      sql.includes(`CREATE TABLE IF NOT EXISTS public.${tbl}`),
      `Table manquante dans la migration SQL : ${tbl}`
    );
    assert(
      sql.includes(`'${tbl}'`),
      `Table absente de la liste d'activation RLS : ${tbl}`
    );
  }
  console.log(`[OK] 26 tables définies et enregistrées dans la boucle RLS + FORCE RLS.`);

  // 2. Toutes les tables métier ont organization_id
  for (const tbl of EXPECTED_TABLES.filter((t) => t !== 'organizations')) {
    const tableBlockRegex = new RegExp(
      `CREATE TABLE IF NOT EXISTS public\\.${tbl}\\s*\\(([\\s\\S]*?)\\);`,
      'm'
    );
    const match = sql.match(tableBlockRegex);
    assert(match, `Bloc SQL introuvable pour ${tbl}`);
    assert(
      match[1].includes('organization_id TEXT') &&
        match[1].includes('REFERENCES public.organizations(id)'),
      `Colonne organization_id manquante ou non référencée sur ${tbl}`
    );
  }
  console.log(`[OK] Les 25 tables métier possèdent organization_id référençant organizations(id).`);

  // 3. RLS activé et forcé
  assert(sql.includes('ENABLE ROW LEVEL SECURITY'));
  assert(sql.includes('FORCE ROW LEVEL SECURITY'));
  assert(sql.includes('public.is_org_member('));
  assert(sql.includes('public.is_org_admin('));
  console.log(`[OK] ENABLE + FORCE ROW LEVEL SECURITY et fonctions is_org_member / is_org_admin présents.`);

  // 4. Contraintes B2B / B2C, responsable unique tâche, audit immuable
  assert(sql.includes('chk_crm_interactions_b2b_b2c'));
  assert(
    sql.includes(
      'FOREIGN KEY (organization_id, company_id, contact_id)\n    REFERENCES public.contact_company_links(organization_id, company_id, contact_id)'
    )
  );
  assert(sql.includes('assignee_id TEXT NOT NULL'));
  assert(sql.includes('chk_crm_tasks_single_assignee_not_observer'));
  assert(sql.includes('REVOKE UPDATE, DELETE ON public.audit_logs FROM authenticated, anon'));
  console.log(`[OK] Contraintes DB B2B/B2C, responsable unique par tâche et audit_logs immuable vérifiés.`);

  // 5. Sécurité portail client sans notes internes
  assert(sql.includes('get_client_portal_snapshot'));
  assert(sql.includes("v_acc.access_status <> 'Validé'"));
  assert(sql.includes('AUCUNE colonne `notes` ni `crm_interactions`'));
  console.log(`[OK] RPC portail client vérifie access_status = 'Validé' et exclut notes internes.`);

  // 6. Zéro clé secrète dans src/ et .env.example
  const srcFiles = walkFiles(path.join(ROOT, 'src'));
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert(
      !content.includes('SERVICE_ROLE') && !content.includes('service_role'),
      `Référence service_role interdite dans le code client : ${file}`
    );
    assert(
      !/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/.test(content),
      `Jeton JWT en dur détecté dans : ${file}`
    );
  }
  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert(envExample.includes('VITE_SUPABASE_URL='));
  assert(envExample.includes('VITE_SUPABASE_ANON_KEY='));
  assert(envExample.includes('SUPABASE_SERVICE_ROLE_KEY='));
  assert(!envExample.includes('VITE_SUPABASE_SERVICE_ROLE'));
  console.log(`[OK] Aucune clé secrète dans src/ ni dans .env.example (VITE_ réservé à anon).`);
}

async function runLiveTwoOrgIsolationTests() {
  console.log('\n=== PARTIE B : Tests live 2 organisations (Supabase Auth + PostgreSQL RLS) ===');

  const url = process.env.VITE_SUPABASE_URL?.trim();
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !anonKey || !serviceKey) {
    console.log(
      '[ÉCHEC / NON EXÉCUTÉ] Variables Supabase absentes dans cet environnement :'
    );
    console.log(
      `  - VITE_SUPABASE_URL : ${url ? 'défini' : 'MANQUANT'}`
    );
    console.log(
      `  - VITE_SUPABASE_ANON_KEY : ${anonKey ? 'défini' : 'MANQUANT'}`
    );
    console.log(
      `  - SUPABASE_SERVICE_ROLE_KEY : ${serviceKey ? 'défini' : 'MANQUANT'}`
    );
    console.log(
      '  -> Impossible de tester en direct PostgreSQL, RLS multi-org, Auth e-mail et contraintes DB sans projet Supabase connecté.'
    );
    console.log(
      '  -> La mention "Données d’exemple" est donc conservée tant que ces tests live n’ont pas réussi.'
    );
    return false;
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const suffix = `${Date.now()}`;
  const emailA = `orga.${suffix}@orvex.test`;
  const emailB = `orgb.${suffix}@orvex.test`;
  const emailClient = `client.${suffix}@orvex.test`;
  const password = `Orvex!Test#${suffix}`;

  let userAId = '';
  let userBId = '';
  let userClientId = '';
  let orgAId = '';
  let orgBId = '';

  try {
    const [resA, resB, resC] = await Promise.all([
      admin.auth.admin.createUser({ email: emailA, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: emailB, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: emailClient, password, email_confirm: true }),
    ]);
    if (resA.error || resB.error || resC.error) {
      throw new Error(
        resA.error?.message || resB.error?.message || resC.error?.message
      );
    }
    userAId = resA.data.user.id;
    userBId = resB.data.user.id;
    userClientId = resC.data.user.id;

    const clientA = createClient(url, anonKey, { auth: { persistSession: false } });
    const clientB = createClient(url, anonKey, { auth: { persistSession: false } });
    const clientPortal = createClient(url, anonKey, { auth: { persistSession: false } });

    await clientA.auth.signInWithPassword({ email: emailA, password });
    await clientB.auth.signInWithPassword({ email: emailB, password });
    await clientPortal.auth.signInWithPassword({ email: emailClient, password });

    const { data: orgA, error: orgAErr } = await clientA.rpc(
      'create_organization_with_admin',
      { p_name: `Org A ${suffix}`, p_slug: `org-a-${suffix}` }
    );
    assert(!orgAErr && orgA, orgAErr?.message);
    orgAId = String((orgA as Record<string, unknown>).id);

    const { data: orgB, error: orgBErr } = await clientB.rpc(
      'create_organization_with_admin',
      { p_name: `Org B ${suffix}`, p_slug: `org-b-${suffix}` }
    );
    assert(!orgBErr && orgB, orgBErr?.message);
    orgBId = String((orgB as Record<string, unknown>).id);

    // Créer données dans Org A et Org B
    const { data: compA, error: cAErr } = await clientA
      .from('companies')
      .insert({ organization_id: orgAId, name: 'Entreprise A', notes: 'NOTE_INTERNE_SECRETE' })
      .select('*')
      .single();
    assert(!cAErr && compA, cAErr?.message);

    const { data: compB, error: cBErr } = await clientB
      .from('companies')
      .insert({ organization_id: orgBId, name: 'Entreprise B', notes: 'SECRET_ORG_B' })
      .select('*')
      .single();
    assert(!cBErr && compB, cBErr?.message);

    // Test 1 : Org A ne voit jamais Org B
    const { data: readBFromA } = await clientA
      .from('companies')
      .select('*')
      .eq('organization_id', orgBId);
    assert.equal((readBFromA ?? []).length, 0, 'Org A a lu une entreprise de Org B !');

    // Test 2 : Org A ne peut pas insérer, modifier ni supprimer dans Org B
    const { error: insertIntoBErr } = await clientA
      .from('companies')
      .insert({ organization_id: orgBId, name: 'Intrusion A' });
    assert(insertIntoBErr, 'Org A a pu insérer dans Org B !');

    const { data: updateB } = await clientA
      .from('companies')
      .update({ name: 'Modifié par A' })
      .eq('id', (compB as Record<string, unknown>).id)
      .select('*');
    assert.equal((updateB ?? []).length, 0, 'Org A a pu modifier Org B !');

    const { data: deleteB } = await clientA
      .from('companies')
      .delete()
      .eq('id', (compB as Record<string, unknown>).id)
      .select('*');
    assert.equal((deleteB ?? []).length, 0, 'Org A a pu supprimer Org B !');
    console.log('[OK] Isolation RLS stricte entre Organisation A et Organisation B validée.');

    // Test 3 : Contrainte B2B / B2C en base
    const { error: badB2BErr } = await clientA.from('crm_interactions').insert({
      organization_id: orgAId,
      scope: 'B2B',
      company_id: (compA as Record<string, unknown>).id,
      contact_id: null,
      channel: 'Email',
      subject: 'Test B2B invalide',
      occurred_at: '2026-12-15 10:00',
    });
    assert(badB2BErr, 'La contrainte B2B en base aurait dû rejeter contact_id NULL.');
    console.log('[OK] Contrainte B2B/B2C rejetée en base PostgreSQL.');

    // Test 4 : Portail client séparé + aucune note interne + blocage avant validation
    const { data: contA } = await clientA
      .from('contacts')
      .insert({ organization_id: orgAId, first_name: 'Claire', last_name: 'Client', email: emailClient })
      .select('*')
      .single();
    await clientA.from('contact_company_links').insert({
      organization_id: orgAId,
      contact_id: (contA as Record<string, unknown>).id,
      company_id: (compA as Record<string, unknown>).id,
      role: 'DG',
      department: 'Direction',
    });
    const { data: pa } = await clientA
      .from('client_portal_accounts')
      .insert({
        organization_id: orgAId,
        scope: 'B2B',
        company_id: (compA as Record<string, unknown>).id,
        contact_id: (contA as Record<string, unknown>).id,
        display_name: 'Entreprise A (Claire Client)',
        email: emailClient,
        access_status: 'En attente',
      })
      .select('*')
      .single();

    await clientPortal.rpc('claim_client_portal_accounts');
    const { data: directCompanies } = await clientPortal.from('companies').select('*');
    assert.equal((directCompanies ?? []).length, 0, 'Le client portail ne doit jamais lire companies directement.');

    const { data: snapPending } = await clientPortal.rpc('get_client_portal_snapshot', {
      p_organization_id: orgAId,
      p_portal_account_id: (pa as Record<string, unknown>).id,
    });
    assert.equal((snapPending as Record<string, unknown>).isValidated, false);
    assert.equal((snapPending as Record<string, unknown>).accountSummary, null);

    await clientA
      .from('client_portal_accounts')
      .update({ access_status: 'Validé' })
      .eq('id', (pa as Record<string, unknown>).id);

    const { data: snapValid } = await clientPortal.rpc('get_client_portal_snapshot', {
      p_organization_id: orgAId,
      p_portal_account_id: (pa as Record<string, unknown>).id,
    });
    assert.equal((snapValid as Record<string, unknown>).isValidated, true);
    assert(
      !JSON.stringify(snapValid).includes('NOTE_INTERNE_SECRETE'),
      'Fuite de note interne dans le portail client !'
    );
    console.log('[OK] Portail client séparé, validation préalable et invisibilité des notes internes validés en base.');
    return true;
  } finally {
    if (orgAId) await admin.from('organizations').delete().eq('id', orgAId);
    if (orgBId) await admin.from('organizations').delete().eq('id', orgBId);
    if (userAId) await admin.auth.admin.deleteUser(userAId);
    if (userBId) await admin.auth.admin.deleteUser(userBId);
    if (userClientId) await admin.auth.admin.deleteUser(userClientId);
  }
}

async function main() {
  runStaticAudit();
  const livePassed = await runLiveTwoOrgIsolationTests();
  if (!livePassed) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Erreur test-supabase-rls :', err);
  process.exit(1);
});
