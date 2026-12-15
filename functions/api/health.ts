import { EnvBindings, PagesFunction } from '../types';

export const onRequestGet: PagesFunction<EnvBindings> = async ({ env }) => {
  const environment = (env.APP_ENV ?? 'development').trim() || 'development';
  const supabaseUrl = (env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (env.SUPABASE_ANON_KEY ?? '').trim();
  const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

  let supabaseAuthStatus: 'ok' | 'degraded' | 'not_configured' = supabaseConfigured
    ? 'ok'
    : 'not_configured';

  if (supabaseConfigured) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(`${supabaseUrl}/auth/v1/health`, {
        method: 'GET',
        headers: {
          apikey: supabaseAnonKey,
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        supabaseAuthStatus = 'degraded';
      }
    } catch {
      supabaseAuthStatus = 'degraded';
    } finally {
      clearTimeout(timer);
    }
  }

  const overallStatus =
    supabaseAuthStatus === 'degraded' ? 'degraded' : 'ok';

  return new Response(
    JSON.stringify({
      status: overallStatus,
      service: 'ORVEX Edge API',
      runtime: 'cloudflare-pages-functions',
      environment,
      supabaseConfigured,
      timestamp: new Date().toISOString(),
      checks: {
        edge: 'ok',
        supabaseConfig: supabaseConfigured ? 'ok' : 'missing',
        supabaseAuth: supabaseAuthStatus,
        rateLimiter: env.RATE_LIMIT_KV ? 'kv' : 'isolate-memory',
      },
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }
  );
};
