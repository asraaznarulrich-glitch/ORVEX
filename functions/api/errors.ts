import { EnvBindings, PagesFunction } from '../types';

function redactSensitiveText(input: string): string {
  return input
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[JWT_MASQUÉ]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [JETON_MASQUÉ]')
    .replace(/(apikey|api_key|password|secret|token)\s*[:=]\s*[^\s&;,"']+/gi, '$1=[MASQUÉ]')
    .replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, 'postgresql://[URL_MASQUÉE]')
    .slice(0, 500);
}

function makeErrorRef(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `ERR-${hex.slice(0, 6)}`;
}

export const onRequestPost: PagesFunction<EnvBindings> = async ({ request, env }) => {
  let payload: Record<string, unknown> = {};
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json(
      { error: 'Format de journal d’erreur invalide.' },
      { status: 400 }
    );
  }

  const allowedSeverities = new Set(['info', 'warning', 'error', 'critical']);
  const rawSeverity = String(payload.severity ?? 'error').toLowerCase();
  const severity = allowedSeverities.has(rawSeverity) ? rawSeverity : 'error';
  const source = redactSensitiveText(String(payload.source ?? 'client')).slice(0, 80);
  const message = redactSensitiveText(
    String(payload.message ?? 'Incident applicatif enregistré.')
  );
  const errorRef =
    typeof payload.errorRef === 'string' && /^ERR-[A-Z0-9]{4,12}$/.test(payload.errorRef)
      ? payload.errorRef
      : makeErrorRef();
  const organizationId =
    typeof payload.organizationId === 'string' && payload.organizationId.trim()
      ? payload.organizationId.trim().slice(0, 64)
      : null;

  const supabaseUrl = (env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (env.SUPABASE_ANON_KEY ?? '').trim();
  const authHeader = request.headers.get('Authorization');

  if (supabaseUrl && supabaseAnonKey) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      apikey: supabaseAnonKey,
      Prefer: 'return=minimal',
    };
    if (authHeader && authHeader.startsWith('Bearer ')) {
      headers.Authorization = authHeader;
    }

    await fetch(`${supabaseUrl}/rest/v1/error_logs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        organization_id: authHeader ? organizationId : null,
        error_ref: errorRef,
        environment: env.APP_ENV ?? 'development',
        severity,
        source,
        message,
        context:
          payload.context && typeof payload.context === 'object'
            ? payload.context
            : {},
      }),
    }).catch(() => undefined);
  }

  return Response.json({ accepted: true, errorRef }, { status: 202 });
};

export const onRequestGet: PagesFunction<EnvBindings> = async ({ request, env }) => {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return Response.json({ error: 'Authentification requise.' }, { status: 401 });
  }

  const supabaseUrl = (env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (env.SUPABASE_ANON_KEY ?? '').trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return Response.json({ logs: [] }, { status: 200 });
  }

  const url = new URL(request.url);
  const orgId = url.searchParams.get('organizationId')?.trim() ?? '';
  const query = orgId
    ? `organization_id=eq.${encodeURIComponent(orgId)}&order=created_at.desc&limit=50`
    : `order=created_at.desc&limit=50`;

  const res = await fetch(`${supabaseUrl}/rest/v1/error_logs?select=*&${query}`, {
    method: 'GET',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: authHeader,
    },
  });

  if (!res.ok) {
    return Response.json(
      { error: 'Impossible de consulter les journaux d’erreurs.' },
      { status: res.status === 401 || res.status === 403 ? res.status : 502 }
    );
  }

  const logs = await res.json();
  return Response.json({ logs }, { status: 200 });
};
