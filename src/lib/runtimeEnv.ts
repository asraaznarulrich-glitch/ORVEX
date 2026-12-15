export type AppEnvironment = 'development' | 'staging' | 'production';

function normalizeEnv(raw: unknown): AppEnvironment {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val === 'production' || val === 'prod') return 'production';
  if (val === 'staging' || val === 'test' || val === 'preview') return 'staging';
  return 'development';
}

const envObj =
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env as Record<string, unknown>)
    : {};

const resolvedAppEnv: AppEnvironment = normalizeEnv(
  envObj.VITE_APP_ENV ?? envObj.MODE
);

const resolvedSiteUrl = String(envObj.VITE_SITE_URL ?? '').trim();

export const runtimeEnv = {
  appEnv: resolvedAppEnv,
  isDevelopment: resolvedAppEnv === 'development',
  isStaging: resolvedAppEnv === 'staging',
  isProduction: resolvedAppEnv === 'production',
  siteUrl:
    resolvedSiteUrl ||
    (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'),
  getAuthRedirectUrl(path = ''): string {
    const base = this.siteUrl.replace(/\/+$/, '');
    if (!path) return base;
    return `${base}${path.startsWith('/') ? path : `/${path}`}`;
  },
};
