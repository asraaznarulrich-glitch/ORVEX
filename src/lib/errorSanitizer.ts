export interface SanitizedErrorResult {
  message: string;
  errorRef: string;
  technicalSummary: string;
}

export function generateErrorRef(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(6);
    crypto.getRandomValues(buf);
    for (const byte of buf) {
      suffix += chars[byte % chars.length];
    }
  } else {
    suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  }
  return `ERR-${suffix}`;
}

export function redactSecrets(raw: string): string {
  return raw
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[JWT_MASQUÉ]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [JETON_MASQUÉ]')
    .replace(/(apikey|api_key|password|mot_de_passe|secret|token)\s*[:=]\s*[^\s&;,"']+/gi, '$1=[MASQUÉ]')
    .replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, 'postgresql://[URL_MASQUÉE]')
    .replace(/https?:\/\/[a-z0-9-]+\.supabase\.co[^\s"']*/gi, 'https://[PROJET].supabase.co')
    .trim();
}

const TECHNICAL_LEAK_PATTERNS: RegExp[] = [
  /relation\s+"[^"]+"/i,
  /violates\s+(foreign key|check|unique|not-null)\s+constraint/i,
  /row-level security/i,
  /\bpgrst\d*\b/i,
  /\bsqlstate\b/i,
  /\b42501\b|\b23505\b|\b23503\b|\b23514\b/,
  /supabase\.co/i,
  /stack|at\s+\w+\s+\(/i,
  /syntaxerror|typeerror|referenceerror/i,
  /econnrefused|enotfound|etimedout/i,
];

const SAFE_BUSINESS_PREFIXES: string[] = [
  'Interaction B2B invalide',
  'Interaction B2C invalide',
  'Une tâche doit obligatoirement avoir un seul responsable',
  'Trop de tentatives de connexion',
  'Adresse e-mail ou mot de passe invalide',
  'Veuillez confirmer votre adresse e-mail',
  'Le nouveau mot de passe doit contenir',
  'Connexion impossible',
  'Accès réservé',
  'Seul un administrateur',
  'Cette organisation',
  'Jeton d’invitation',
  'Invitation invalide',
  'Le montant',
  'Impossible de',
  'Veuillez saisir',
];

export function sanitizeUserError(
  error: unknown,
  fallbackMessage = 'Une erreur technique est survenue. Veuillez réessayer.'
): SanitizedErrorResult {
  const errorRef = generateErrorRef();
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : fallbackMessage;

  const redacted = redactSecrets(rawMessage);
  const lower = redacted.toLowerCase();

  let safeMessage = fallbackMessage;

  if (lower.includes('invalid login credentials')) {
    safeMessage = 'Adresse e-mail ou mot de passe invalide.';
  } else if (lower.includes('email not confirmed')) {
    safeMessage = 'Veuillez confirmer votre adresse e-mail avant de vous connecter.';
  } else if (lower.includes('user already registered')) {
    safeMessage = 'Un compte existe déjà avec cette adresse e-mail.';
  } else if (lower.includes('rate limit') || lower.includes('too many requests')) {
    safeMessage = 'Trop de tentatives. Veuillez patienter avant de réessayer.';
  } else if (lower.includes('failed to fetch') || lower.includes('networkerror')) {
    safeMessage =
      'Connexion au serveur impossible pour le moment. Vérifiez votre accès réseau.';
  } else if (lower.includes('row-level security') || lower.includes('42501')) {
    safeMessage =
      'Vous ne disposez pas des droits nécessaires pour effectuer cette action.';
  } else if (lower.includes('23505') || lower.includes('duplicate key')) {
    safeMessage = 'Un enregistrement identique existe déjà dans cette organisation.';
  } else if (lower.includes('chk_crm_interactions_b2b_b2c')) {
    safeMessage =
      'Interaction invalide : sélectionnez entreprise + contact associé (B2B) ou particulier seul (B2C).';
  } else if (lower.includes('chk_crm_tasks_single_assignee_not_observer')) {
    safeMessage =
      'Règle des tâches non respectée : un seul responsable, distinct des observateurs.';
  } else if (
    !TECHNICAL_LEAK_PATTERNS.some((re) => re.test(redacted)) &&
    SAFE_BUSINESS_PREFIXES.some((prefix) => redacted.startsWith(prefix))
  ) {
    safeMessage = redacted;
  }

  return {
    message: safeMessage.includes('ERR-')
      ? safeMessage
      : `${safeMessage} (Réf. ${errorRef})`,
    errorRef,
    technicalSummary: redacted.slice(0, 300),
  };
}
