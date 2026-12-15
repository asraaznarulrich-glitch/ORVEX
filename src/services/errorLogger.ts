import { generateErrorRef, redactSecrets, sanitizeUserError } from '../lib/errorSanitizer';
import { AppEnvironment, runtimeEnv } from '../lib/runtimeEnv';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

export type ErrorSeverity = 'info' | 'warning' | 'error' | 'critical';

export interface AppErrorLogEntry {
  id: string;
  errorRef: string;
  environment: AppEnvironment;
  severity: ErrorSeverity;
  source: string;
  message: string;
  organizationId?: string | null;
  context: Record<string, string | number | boolean>;
  createdAt: string;
  persisted: 'local' | 'edge' | 'supabase';
}

const MAX_LOCAL_LOGS = 100;
const localLogs: AppErrorLogEntry[] = [];
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const fn of listeners) {
    fn();
  }
}

function sanitizeContext(
  ctx?: Record<string, unknown>
): Record<string, string | number | boolean> {
  if (!ctx) return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(ctx)) {
    const lowerKey = k.toLowerCase();
    if (
      lowerKey.includes('password') ||
      lowerKey.includes('token') ||
      lowerKey.includes('secret') ||
      lowerKey.includes('key') ||
      lowerKey.includes('authorization')
    ) {
      out[k] = '[MASQUÉ]';
      continue;
    }
    if (typeof v === 'string') {
      out[k] = redactSecrets(v).slice(0, 140);
    } else if (typeof v === 'number' || typeof v === 'boolean') {
      out[k] = v;
    }
  }
  return out;
}

export const errorLogger = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  getLocalLogs(): AppErrorLogEntry[] {
    return [...localLogs];
  },

  clearLocalLogs(): void {
    localLogs.length = 0;
    notifyListeners();
  },

  captureError(params: {
    severity?: ErrorSeverity;
    source: string;
    error?: unknown;
    message?: string;
    organizationId?: string | null;
    context?: Record<string, unknown>;
  }): AppErrorLogEntry {
    const sanitized = params.error
      ? sanitizeUserError(params.error, params.message)
      : {
          message: redactSecrets(
            params.message ?? 'Incident applicatif enregistré.'
          ),
          errorRef: generateErrorRef(),
          technicalSummary: redactSecrets(params.message ?? ''),
        };

    const entry: AppErrorLogEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      errorRef: sanitized.errorRef,
      environment: runtimeEnv.appEnv,
      severity: params.severity ?? 'error',
      source: redactSecrets(params.source).slice(0, 80),
      message: sanitized.message.slice(0, 400),
      organizationId: params.organizationId ?? null,
      context: sanitizeContext(params.context),
      createdAt: new Date().toISOString(),
      persisted: 'local',
    };

    localLogs.unshift(entry);
    if (localLogs.length > MAX_LOCAL_LOGS) {
      localLogs.length = MAX_LOCAL_LOGS;
    }
    notifyListeners();

    void this.dispatchRemote(entry);
    return entry;
  },

  async dispatchRemote(entry: AppErrorLogEntry): Promise<void> {
    if (typeof window === 'undefined') return;

    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase.from('error_logs').insert({
          organization_id: entry.organizationId ?? null,
          error_ref: entry.errorRef,
          environment: entry.environment,
          severity: entry.severity,
          source: entry.source,
          message: entry.message,
          context: entry.context,
        });
        if (!error) {
          entry.persisted = 'supabase';
          notifyListeners();
          return;
        }
      } catch {
        // Fallback to Edge endpoint if mounted
      }
    }

    try {
      const res = await fetch('/api/errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          errorRef: entry.errorRef,
          environment: entry.environment,
          severity: entry.severity,
          source: entry.source,
          message: entry.message,
          organizationId: entry.organizationId ?? null,
          context: entry.context,
        }),
      });
      const contentType = res.headers.get('content-type') ?? '';
      if (res.ok && contentType.includes('application/json')) {
        entry.persisted = 'edge';
        notifyListeners();
      }
    } catch {
      // Silencieux : ne jamais boucler sur une erreur de télémétrie
    }
  },

  async listOrganizationLogs(organizationId: string): Promise<AppErrorLogEntry[]> {
    const localFiltered = localLogs.filter(
      (l) => !l.organizationId || l.organizationId === organizationId
    );
    if (!isSupabaseConfigured || !supabase || !organizationId) {
      return localFiltered;
    }

    try {
      const { data, error } = await supabase
        .from('error_logs')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error || !data) {
        return localFiltered;
      }

      const remoteEntries: AppErrorLogEntry[] = (data as Array<Record<string, unknown>>).map(
        (row) => ({
          id: String(row.id),
          errorRef: String(row.error_ref ?? 'ERR-LOG'),
          environment: (String(row.environment ?? 'production') as AppEnvironment),
          severity: (String(row.severity ?? 'error') as ErrorSeverity),
          source: String(row.source ?? 'system'),
          message: redactSecrets(String(row.message ?? '')),
          organizationId: row.organization_id ? String(row.organization_id) : null,
          context:
            row.context && typeof row.context === 'object'
              ? sanitizeContext(row.context as Record<string, unknown>)
              : {},
          createdAt: String(row.created_at ?? ''),
          persisted: 'supabase',
        })
      );

      const seenRefs = new Set(remoteEntries.map((r) => r.errorRef));
      const merged = [
        ...remoteEntries,
        ...localFiltered.filter((l) => !seenRefs.has(l.errorRef)),
      ];
      return merged.slice(0, MAX_LOCAL_LOGS);
    } catch {
      return localFiltered;
    }
  },
};
