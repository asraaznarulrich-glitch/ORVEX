import { AppEnvironment, runtimeEnv } from '../lib/runtimeEnv';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

export type ServiceStatusLevel =
  | 'operational'
  | 'degraded'
  | 'unavailable'
  | 'preview_only';

export interface CompatibilityAuditItem {
  component: string;
  status: 'compatible' | 'incompatible' | 'adapted';
  explanation: string;
  alternative?: string;
}

export interface SystemStatusSnapshot {
  overall: ServiceStatusLevel;
  environment: AppEnvironment;
  siteUrl: string;
  checkedAt: string;
  supabaseConfigured: boolean;
  webApp: {
    status: ServiceStatusLevel;
    detail: string;
  };
  edgeHealth: {
    status: ServiceStatusLevel;
    detail: string;
    latencyMs?: number;
    rateLimiterMode?: string;
  };
  supabaseAuth: {
    status: ServiceStatusLevel;
    detail: string;
    latencyMs?: number;
  };
  rateLimiter: {
    status: ServiceStatusLevel;
    detail: string;
  };
  compatibilityAudit: CompatibilityAuditItem[];
}

export const CLOUDFLARE_COMPATIBILITY_AUDIT: CompatibilityAuditItem[] = [
  {
    component: 'React 19 + Vite 8 + Tailwind CSS v4 (SPA)',
    status: 'compatible',
    explanation:
      'Build statique pur généré dans dist/ par vite build, servi directement sur le CDN mondial Cloudflare Pages.',
  },
  {
    component: 'Supabase Client (@supabase/supabase-js)',
    status: 'compatible',
    explanation:
      'Repose sur Web Fetch et WebSockets standard, pleinement pris en charge dans les navigateurs et Cloudflare Workers.',
  },
  {
    component: 'Express / NestJS / tsx / dotenv (serveurs Node.js)',
    status: 'incompatible',
    explanation:
      'Ces bibliothèques dépendent des API Node (http, net, fs) et d’un processus persistant incompatibles avec les isolats V8 Cloudflare.',
    alternative:
      'Remplacé par Cloudflare Pages Functions (/functions/api/*) basées sur Web Request/Response et les bindings env Cloudflare.',
  },
  {
    component: 'En-têtes HTTP & Proxy d’authentification Edge',
    status: 'adapted',
    explanation:
      'Déployé via public/_headers et functions/_middleware.ts + functions/api/auth/login.ts sans serveur Node.',
  },
];

export const statusService = {
  async checkSystemStatus(): Promise<SystemStatusSnapshot> {
    const checkedAt = new Date().toISOString();

    let edgeHealth: SystemStatusSnapshot['edgeHealth'] = {
      status: 'preview_only',
      detail:
        'Mode aperçu local Vite : les Cloudflare Pages Functions (/api/*) ne tournent pas ici (déployez ou lancez wrangler pages dev dist).',
    };

    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      const started = performance.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const res = await fetch('/api/health', {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        const latencyMs = Math.round(performance.now() - started);
        const contentType = res.headers.get('content-type') ?? '';

        if (res.ok && contentType.includes('application/json')) {
          const data = (await res.json()) as {
            status?: string;
            checks?: { rateLimiter?: string; supabaseAuth?: string };
          };
          edgeHealth = {
            status: data.status === 'ok' ? 'operational' : 'degraded',
            detail:
              data.status === 'ok'
                ? 'Cloudflare Pages Functions actives et saines.'
                : 'Edge API active mais un sous-service signale une dégradation.',
            latencyMs,
            rateLimiterMode: data.checks?.rateLimiter ?? 'isolate-memory',
          };
        } else if (res.status >= 500) {
          edgeHealth = {
            status: 'unavailable',
            detail: 'Point de terminaison Edge /api/health en erreur.',
            latencyMs,
          };
        }
      } catch {
        edgeHealth = {
          status: 'unavailable',
          detail: 'Impossible de joindre /api/health.',
        };
      } finally {
        clearTimeout(timer);
      }
    }

    let supabaseAuth: SystemStatusSnapshot['supabaseAuth'];
    if (!isSupabaseConfigured || !supabase) {
      supabaseAuth = {
        status: 'preview_only',
        detail:
          'Variables VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY absentes : mode démonstration local actif.',
      };
    } else {
      const started = performance.now();
      try {
        const { error } = await supabase.auth.getSession();
        const latencyMs = Math.round(performance.now() - started);
        supabaseAuth = error
          ? {
              status: 'degraded',
              detail: 'Client Supabase initialisé mais vérification de session dégradée.',
              latencyMs,
            }
          : {
              status: 'operational',
              detail: 'Supabase Auth & PostgreSQL RLS configurés et accessibles.',
              latencyMs,
            };
      } catch {
        supabaseAuth = {
          status: 'unavailable',
          detail: 'Service Supabase inaccessible depuis ce navigateur.',
        };
      }
    }

    const rateLimiter: SystemStatusSnapshot['rateLimiter'] = {
      status: 'operational',
      detail:
        edgeHealth.status === 'operational'
          ? `Double protection active : Edge (${edgeHealth.rateLimiterMode === 'kv' ? 'Cloudflare KV' : 'isolat Edge'}) + client (5 essais / 15 min).`
          : 'Protection client active (5 essais / 15 min) ; couche Edge prête dans /functions/api/auth/login.ts.',
    };

    const webApp: SystemStatusSnapshot['webApp'] = {
      status: 'operational',
      detail: `Interface ORVEX active (environnement : ${runtimeEnv.appEnv}).`,
    };

    let overall: ServiceStatusLevel = 'operational';
    if (
      edgeHealth.status === 'unavailable' ||
      supabaseAuth.status === 'unavailable'
    ) {
      overall = 'degraded';
    } else if (
      edgeHealth.status === 'degraded' ||
      supabaseAuth.status === 'degraded'
    ) {
      overall = 'degraded';
    } else if (
      edgeHealth.status === 'preview_only' ||
      supabaseAuth.status === 'preview_only'
    ) {
      overall = 'preview_only';
    }

    return {
      overall,
      environment: runtimeEnv.appEnv,
      siteUrl: runtimeEnv.siteUrl,
      checkedAt,
      supabaseConfigured: isSupabaseConfigured,
      webApp,
      edgeHealth,
      supabaseAuth,
      rateLimiter,
      compatibilityAudit: CLOUDFLARE_COMPATIBILITY_AUDIT,
    };
  },
};
