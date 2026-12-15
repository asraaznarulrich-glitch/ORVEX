import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { redactSecrets, sanitizeUserError } from '../src/lib/errorSanitizer';
import { loginRateLimiter } from '../src/services/loginRateLimiter';

const ROOT = process.cwd();

function walkTsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkTsFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function testEnvironmentSeparation() {
  const requiredEnvFiles = [
    '.env.example',
    '.env.development.example',
    '.env.staging.example',
    '.env.production.example',
    'wrangler.toml',
  ];

  for (const rel of requiredEnvFiles) {
    const p = path.join(ROOT, rel);
    assert(fs.existsSync(p), `Fichier d'environnement manquant : ${rel}`);
    const content = fs.readFileSync(p, 'utf8');
    assert(
      !/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/.test(content),
      `Jeton JWT réel détecté dans ${rel}`
    );
    assert(
      !content.includes('VITE_SUPABASE_SERVICE_ROLE'),
      `Clé service_role exposée via VITE_ dans ${rel}`
    );
  }

  const devEnv = fs.readFileSync(path.join(ROOT, '.env.development.example'), 'utf8');
  const stgEnv = fs.readFileSync(path.join(ROOT, '.env.staging.example'), 'utf8');
  const prodEnv = fs.readFileSync(path.join(ROOT, '.env.production.example'), 'utf8');
  assert(/VITE_APP_ENV=["']?development["']?/.test(devEnv));
  assert(/VITE_APP_ENV=["']?staging["']?/.test(stgEnv));
  assert(/VITE_APP_ENV=["']?production["']?/.test(prodEnv));

  const wrangler = fs.readFileSync(path.join(ROOT, 'wrangler.toml'), 'utf8');
  assert(wrangler.includes('[env.staging.vars]'));
  assert(wrangler.includes('[env.production.vars]'));
  assert(!/SUPABASE_SERVICE_ROLE_KEY\s*=/.test(wrangler));

  console.log('[OK] Séparation des environnements (development, staging, production) et wrangler.toml vérifiés.');
}

function testCloudflareFunctionsCompatibility() {
  const fnDir = path.join(ROOT, 'functions');
  const fnFiles = walkTsFiles(fnDir);
  assert(fnFiles.length >= 5, 'Les Cloudflare Pages Functions attendues sont incomplètes.');

  const forbiddenNodeModules = [
    /from\s+['"](?:node:)?(?:fs|path|http|https|net|tls|child_process|express|dotenv)['"]/,
    /require\(['"]/,
    /process\.env/,
  ];

  for (const file of fnFiles) {
    const code = fs.readFileSync(file, 'utf8');
    for (const pattern of forbiddenNodeModules) {
      assert(
        !pattern.test(code),
        `Import ou API Node.js incompatible Cloudflare Edge dans ${file}`
      );
    }
  }

  const srcFiles = walkTsFiles(path.join(ROOT, 'src'));
  for (const file of srcFiles) {
    const code = fs.readFileSync(file, 'utf8');
    assert(
      !code.includes('SERVICE_ROLE') && !code.includes('service_role'),
      `Référence service_role interdite dans src/ : ${file}`
    );
  }

  console.log('[OK] Compatibilité Edge des Pages Functions vérifiée (0 import Node.js, 0 secret dans src/).');
}

function testSecurityHeadersAndChecklist() {
  const headersPath = path.join(ROOT, 'public/_headers');
  const headersContent = fs.readFileSync(headersPath, 'utf8');
  for (const headerName of [
    'X-Content-Type-Options: nosniff',
    'X-Frame-Options: SAMEORIGIN',
    'Referrer-Policy:',
    'Permissions-Policy:',
    'Strict-Transport-Security:',
    'Content-Security-Policy:',
    'Cache-Control: no-store',
  ]) {
    assert(headersContent.includes(headerName), `En-tête manquant dans public/_headers : ${headerName}`);
  }

  const mwContent = fs.readFileSync(path.join(ROOT, 'functions/_middleware.ts'), 'utf8');
  assert(!mwContent.includes("'Access-Control-Allow-Origin', '*'"), 'CORS wildcard interdit.');

  const checklist = fs.readFileSync(path.join(ROOT, 'DEPLOYMENT_CHECKLIST.md'), 'utf8');
  for (const keyword of [
    'Full (strict)',
    'sauvegardes',
    'restauration',
    'Redirect URLs',
    'SMTP',
  ]) {
    assert(
      checklist.toLowerCase().includes(keyword.toLowerCase()),
      `Section checklist manquante : ${keyword}`
    );
  }

  const sqlLogs = fs.readFileSync(
    path.join(ROOT, 'supabase/migrations/202612150002_error_logs.sql'),
    'utf8'
  );
  assert(sqlLogs.includes('ENABLE ROW LEVEL SECURITY'));
  assert(sqlLogs.includes('FORCE ROW LEVEL SECURITY'));
  assert(sqlLogs.includes('public.is_org_admin('));

  console.log('[OK] En-têtes de sécurité, CORS strict, RLS error_logs et checklist vérifiés.');
}

function testErrorSanitizer() {
  const rawDbError = new Error(
    'insert or update on table "crm_interactions" violates foreign key constraint "chk_crm_interactions_b2b_b2c" at postgres://admin:supersecret@db.abc.supabase.co:5432/postgres Bearer eyJhbGciOiJIUzI1NiJ9.abcdef123456789012345.sig12345678901234567890'
  );
  const sanitized = sanitizeUserError(rawDbError);

  assert(sanitized.errorRef.startsWith('ERR-'));
  assert(!sanitized.message.includes('postgres://'));
  assert(!sanitized.message.includes('supersecret'));
  assert(!sanitized.message.includes('eyJhbGciOi'));
  assert(!sanitized.message.includes('foreign key constraint'));
  assert(!sanitized.technicalSummary.includes('supersecret'));
  assert(!sanitized.technicalSummary.includes('eyJhbGciOi'));

  const redacted = redactSecrets('apikey=my_secret_12345 token=abc999');
  assert(!redacted.includes('my_secret_12345'));
  assert(!redacted.includes('abc999'));

  console.log('[OK] Masquage des détails techniques et secrets vérifié.');
}

function testLoginRateLimiter() {
  loginRateLimiter.resetAllForTests();
  const email = 'test.brute@orvex.fr';

  assert.equal(loginRateLimiter.checkAllowance(email).allowed, true);
  assert.equal(loginRateLimiter.checkAllowance(email).remainingAttempts, 5);

  for (let i = 1; i <= 4; i++) {
    const res = loginRateLimiter.recordFailure(email);
    assert.equal(res.allowed, true);
    assert.equal(res.remainingAttempts, 5 - i);
  }

  const fifth = loginRateLimiter.recordFailure(email);
  assert.equal(fifth.allowed, false);
  assert.equal(fifth.remainingAttempts, 0);
  assert(fifth.retryAfterSeconds > 0);
  assert.equal(loginRateLimiter.checkAllowance(email).allowed, false);

  loginRateLimiter.recordSuccess(email);
  assert.equal(loginRateLimiter.checkAllowance(email).allowed, true);
  assert.equal(loginRateLimiter.checkAllowance(email).remainingAttempts, 5);

  console.log('[OK] Limitation des tentatives de connexion (5 échecs -> blocage, succès -> réinitialisation) vérifiée.');
}

function testBuildDistArtifacts() {
  const distIndex = path.join(ROOT, 'dist/index.html');
  const distHeaders = path.join(ROOT, 'dist/_headers');
  if (fs.existsSync(distIndex)) {
    assert(fs.existsSync(distHeaders), 'dist/_headers manquant après vite build !');
    console.log('[OK] Artefacts de build dist/index.html et dist/_headers présents.');
  } else {
    console.log('[INFO] dist/ absent (lancez npm run build avant ce script pour vérifier dist/).');
  }
}

testEnvironmentSeparation();
testCloudflareFunctionsCompatibility();
testSecurityHeadersAndChecklist();
testErrorSanitizer();
testLoginRateLimiter();
testBuildDistArtifacts();
