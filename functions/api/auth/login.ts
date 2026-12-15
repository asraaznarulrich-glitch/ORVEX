import { EnvBindings, PagesFunction } from '../../types';

interface RateBucket {
  count: number;
  resetAt: number;
}

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_SECONDS = 15 * 60;
const memoryBuckets = new Map<string, RateBucket>();

function getClientIp(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp) return cfIp.trim();
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded) return forwarded.split(',')[0].trim();
  return 'unknown';
}

async function hashKey(raw: string): Promise<string> {
  const encoded = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

async function readBucket(env: EnvBindings, key: string): Promise<RateBucket> {
  const now = Date.now();
  if (env.RATE_LIMIT_KV) {
    const raw = await env.RATE_LIMIT_KV.get(key);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as RateBucket;
        if (parsed.resetAt > now) return parsed;
      } catch {
        // Ignore malformed bucket
      }
    }
    return { count: 0, resetAt: now + WINDOW_SECONDS * 1000 };
  }

  const existing = memoryBuckets.get(key);
  if (existing && existing.resetAt > now) {
    return existing;
  }
  return { count: 0, resetAt: now + WINDOW_SECONDS * 1000 };
}

async function writeBucket(
  env: EnvBindings,
  key: string,
  bucket: RateBucket
): Promise<void> {
  if (env.RATE_LIMIT_KV) {
    const ttl = Math.max(60, Math.ceil((bucket.resetAt - Date.now()) / 1000));
    await env.RATE_LIMIT_KV.put(key, JSON.stringify(bucket), {
      expirationTtl: ttl,
    });
    return;
  }
  memoryBuckets.set(key, bucket);
}

async function clearBucket(env: EnvBindings, key: string): Promise<void> {
  if (env.RATE_LIMIT_KV) {
    await env.RATE_LIMIT_KV.delete(key);
    return;
  }
  memoryBuckets.delete(key);
}

function buildRateHeaders(remaining: number, resetAtMs: number): Record<string, string> {
  return {
    'X-RateLimit-Limit': String(MAX_FAILED_ATTEMPTS),
    'X-RateLimit-Remaining': String(Math.max(0, remaining)),
    'X-RateLimit-Reset': String(Math.ceil(resetAtMs / 1000)),
  };
}

function sanitizeAuthMessage(status: number, rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('email not confirmed')) {
    return 'Veuillez confirmer votre adresse e-mail avant de vous connecter.';
  }
  if (status === 429 || lower.includes('rate limit') || lower.includes('too many')) {
    return 'Trop de tentatives de connexion. Veuillez patienter avant de réessayer.';
  }
  return 'Adresse e-mail ou mot de passe invalide.';
}

export const onRequestPost: PagesFunction<EnvBindings> = async ({
  request,
  env,
  waitUntil,
}) => {
  let body: { email?: unknown; password?: unknown } = {};
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return Response.json(
      { error: 'Requête d’authentification invalide.' },
      { status: 400 }
    );
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !password || email.length > 254 || password.length > 512) {
    return Response.json(
      { error: 'Adresse e-mail et mot de passe requis.' },
      { status: 400 }
    );
  }

  const ip = getClientIp(request);
  const bucketKey = `rl:login:${await hashKey(`${ip}:${email}`)}`;
  const bucket = await readBucket(env, bucketKey);

  if (bucket.count >= MAX_FAILED_ATTEMPTS) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - Date.now()) / 1000));
    const minutes = Math.max(1, Math.ceil(retryAfterSec / 60));
    return new Response(
      JSON.stringify({
        error: `Trop de tentatives de connexion. Compte temporairement bloqué pour ${minutes} minute(s).`,
        retryAfterSeconds: retryAfterSec,
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Retry-After': String(retryAfterSec),
          ...buildRateHeaders(0, bucket.resetAt),
        },
      }
    );
  }

  const supabaseUrl = (env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (env.SUPABASE_ANON_KEY ?? '').trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return Response.json(
      { error: 'Service d’authentification indisponible dans cet environnement.' },
      { status: 503 }
    );
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return Response.json(
      { error: 'Service d’authentification momentanément inaccessible.' },
      { status: 502 }
    );
  }

  const payload = (await upstreamRes.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;

  if (!upstreamRes.ok) {
    const nextBucket: RateBucket = {
      count: bucket.count + 1,
      resetAt: bucket.resetAt,
    };
    await writeBucket(env, bucketKey, nextBucket);
    const remaining = Math.max(0, MAX_FAILED_ATTEMPTS - nextBucket.count);
    const rawMsg = String(payload.error_description ?? payload.msg ?? payload.error ?? '');

    if (nextBucket.count >= MAX_FAILED_ATTEMPTS && env.SUPABASE_URL && env.SUPABASE_ANON_KEY) {
      waitUntil(
        fetch(`${supabaseUrl}/rest/v1/error_logs`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: supabaseAnonKey,
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            organization_id: null,
            error_ref: `RL-${Date.now().toString(36).toUpperCase().slice(-6)}`,
            environment: env.APP_ENV ?? 'development',
            severity: 'warning',
            source: 'edge-auth-rate-limit',
            message: 'Limitation de tentatives de connexion déclenchée.',
            context: { remaining: 0 },
          }),
        }).catch(() => undefined)
      );
    }

    return new Response(
      JSON.stringify({
        error: sanitizeAuthMessage(upstreamRes.status, rawMsg),
        remainingAttempts: remaining,
        retryAfterSeconds:
          remaining === 0
            ? Math.max(1, Math.ceil((nextBucket.resetAt - Date.now()) / 1000))
            : undefined,
      }),
      {
        status: upstreamRes.status === 429 ? 429 : 401,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          ...buildRateHeaders(remaining, nextBucket.resetAt),
        },
      }
    );
  }

  await clearBucket(env, bucketKey);

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...buildRateHeaders(MAX_FAILED_ATTEMPTS, Date.now() + WINDOW_SECONDS * 1000),
    },
  });
};
