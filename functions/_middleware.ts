import { EnvBindings, PagesFunction } from './types';

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-XSS-Protection': '0',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'",
};

function createEdgeErrorRef(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `ERR-${hex.slice(0, 6)}`;
}

function resolveAllowedOrigin(request: Request, env: EnvBindings): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;

  const requestOrigin = new URL(request.url).origin;
  if (origin === requestOrigin) return origin;

  const configured = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (configured.includes(origin)) {
    return origin;
  }

  if (
    (env.APP_ENV ?? 'development') === 'development' &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
  ) {
    return origin;
  }

  return null;
}

function applySecurityHeaders(
  response: Response,
  isApiRoute: boolean,
  allowedOrigin: string | null
): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) {
      headers.set(key, value);
    }
  }
  if (isApiRoute) {
    headers.set('Cache-Control', 'no-store');
    headers.set('Pragma', 'no-cache');
    if (allowedOrigin) {
      headers.set('Access-Control-Allow-Origin', allowedOrigin);
      headers.set('Vary', 'Origin');
      headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export const onRequest: PagesFunction<EnvBindings> = async (context) => {
  const url = new URL(context.request.url);
  const isApiRoute = url.pathname.startsWith('/api/');
  const allowedOrigin = isApiRoute
    ? resolveAllowedOrigin(context.request, context.env)
    : null;

  if (isApiRoute && context.request.method === 'OPTIONS') {
    const originHeader = context.request.headers.get('Origin');
    if (originHeader && !allowedOrigin) {
      return applySecurityHeaders(
        new Response(JSON.stringify({ error: 'Origine non autorisée.' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        }),
        true,
        null
      );
    }
    return applySecurityHeaders(new Response(null, { status: 204 }), true, allowedOrigin);
  }

  try {
    const response = await context.next();
    return applySecurityHeaders(response, isApiRoute, allowedOrigin);
  } catch (err) {
    const errorRef = createEdgeErrorRef();
    const safeMsg = err instanceof Error ? err.name : 'UnknownEdgeError';
    console.error(`[ORVEX Edge] ${errorRef} ${url.pathname} -> ${safeMsg}`);

    if (isApiRoute) {
      return applySecurityHeaders(
        new Response(
          JSON.stringify({
            error: `Une erreur technique interne est survenue. Veuillez réessayer (Réf. ${errorRef}).`,
            errorRef,
          }),
          {
            status: 500,
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
          }
        ),
        true,
        allowedOrigin
      );
    }

    return applySecurityHeaders(
      new Response(
        `Service temporairement indisponible (Réf. ${errorRef}).`,
        {
          status: 500,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        }
      ),
      false,
      null
    );
  }
};
