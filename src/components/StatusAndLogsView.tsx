import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Database,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AppErrorLogEntry, errorLogger, ErrorSeverity } from '../services/errorLogger';
import {
  ServiceStatusLevel,
  statusService,
  SystemStatusSnapshot,
} from '../services/statusService';
import { CrmUserRole } from '../types/crm';
import {
  AlertBanner,
  Button,
  CardSectionHeader,
  EmptyState,
  PageHeader,
  SegmentedControl,
  SurfaceCard,
  compactSelectClass,
} from './ui/DesignSystem';

interface StatusAndLogsViewProps {
  standalone?: boolean;
  organizationId?: string;
  isSupabaseMode?: boolean;
  currentUserRole?: CrmUserRole;
  onExitStandalone?: () => void;
}

const STATUS_BADGE: Record<
  ServiceStatusLevel,
  { label: string; className: string }
> = {
  operational: {
    label: 'Opérationnel',
    className: 'border-[#32CDBB]/60 bg-[#32CDBB]/12 text-[#0E7C70]',
  },
  degraded: {
    label: 'Dégradé',
    className: 'border-amber-300 bg-amber-50 text-amber-800',
  },
  unavailable: {
    label: 'Indisponible',
    className: 'border-red-300 bg-red-50 text-red-800',
  },
  preview_only: {
    label: 'Aperçu local',
    className: 'border-[#E2E0D8] bg-[#FAF9F6] text-[#525D70]',
  },
};

const SEVERITY_BADGE: Record<ErrorSeverity, string> = {
  info: 'border-[#E2E0D8] bg-[#FAF9F6] text-[#525D70]',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  error: 'border-red-200 bg-red-50 text-red-800',
  critical: 'border-red-300 bg-red-100 text-red-900',
};

export function StatusAndLogsView({
  standalone = false,
  organizationId = '',
  isSupabaseMode = false,
  currentUserRole = 'Admin',
  onExitStandalone,
}: StatusAndLogsViewProps) {
  const [snapshot, setSnapshot] = useState<SystemStatusSnapshot | null>(null);
  const [checking, setChecking] = useState(false);
  const [logs, setLogs] = useState<AppErrorLogEntry[]>([]);
  const [severityFilter, setSeverityFilter] = useState<'all' | ErrorSeverity>('all');
  const [activeTab, setActiveTab] = useState<'status' | 'logs' | 'cloudflare'>('status');

  const refreshStatus = useCallback(async () => {
    setChecking(true);
    try {
      const next = await statusService.checkSystemStatus();
      setSnapshot(next);
    } finally {
      setChecking(false);
    }
  }, []);

  const refreshLogs = useCallback(async () => {
    if (standalone || !organizationId) {
      setLogs(errorLogger.getLocalLogs());
      return;
    }
    const items = await errorLogger.listOrganizationLogs(organizationId);
    setLogs(items);
  }, [organizationId, standalone]);

  useEffect(() => {
    void refreshStatus();
    void refreshLogs();
    const unsub = errorLogger.subscribe(() => {
      void refreshLogs();
    });
    return unsub;
  }, [refreshLogs, refreshStatus]);

  const handleSimulateSanitizedError = () => {
    errorLogger.captureError({
      severity: 'warning',
      source: 'status-page-check',
      error: new Error(
        'relation "companies" violates check constraint "chk_test" token=Bearer eyJhbGciOiJIUzI1NiJ9.abcdef123456789012345.sig12345678901234567890'
      ),
      message: 'Incident simulé avec masquage automatique des détails techniques.',
      organizationId: standalone ? null : organizationId || null,
      context: { testMode: true },
    });
  };

  const filteredLogs =
    severityFilter === 'all'
      ? logs
      : logs.filter((item) => item.severity === severityFilter);

  const overallBadge = snapshot
    ? STATUS_BADGE[snapshot.overall]
    : STATUS_BADGE.preview_only;

  const content = (
    <div className="space-y-6">
      <PageHeader
        eyebrow={standalone ? 'ORVEX · Page d’état publique' : 'Exploitation & Sécurité'}
        title="État du service & Journaux d’erreurs"
        description="Supervision des environnements Cloudflare, compatibilité Edge et suivi des erreurs expurgées."
        withDivider
        rightMeta={
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${overallBadge.className}`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>{overallBadge.label}</span>
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            {standalone && onExitStandalone && (
              <Button variant="secondary" onClick={onExitStandalone}>
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Retour à ORVEX</span>
              </Button>
            )}
            <Button
              variant="primary"
              onClick={() => void refreshStatus()}
              disabled={checking}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#32CDBB] ${
                  checking ? 'animate-spin' : ''
                }`}
              />
              <span>Actualiser</span>
            </Button>
          </div>
        }
      />

      <SegmentedControl
        ariaLabel="Vues état et journaux"
        value={activeTab}
        onChange={setActiveTab}
        options={[
          { value: 'status', label: 'État des services' },
          { value: 'logs', label: `Journaux d’erreurs (${logs.length})` },
          { value: 'cloudflare', label: 'Compatibilité Cloudflare' },
        ]}
      />

      {activeTab === 'status' && snapshot && (
        <div className="space-y-6">
          {snapshot.overall === 'preview_only' && (
            <AlertBanner tone="info">
              Environnement <strong>{snapshot.environment}</strong> exécuté en mode
              aperçu Vite local : les Cloudflare Pages Functions (<code>/api/*</code>)
              s’activent lors du déploiement Cloudflare Pages ou via{' '}
              <code>wrangler pages dev dist</code>.
            </AlertBanner>
          )}

          {snapshot.overall === 'degraded' && (
            <AlertBanner tone="warning">
              Au moins un composant signale une disponibilité réduite. Aucun détail
              technique sensible n’est exposé publiquement.
            </AlertBanner>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              {
                title: 'Application Web (SPA)',
                icon: Cloud,
                state: snapshot.webApp,
                meta: `Environnement : ${snapshot.environment}`,
              },
              {
                title: 'Cloudflare Pages Functions (/api/health)',
                icon: ShieldCheck,
                state: snapshot.edgeHealth,
                meta:
                  typeof snapshot.edgeHealth.latencyMs === 'number'
                    ? `Latence : ${snapshot.edgeHealth.latencyMs} ms`
                    : 'Edge Worker Fetch API',
              },
              {
                title: 'Supabase Auth & PostgreSQL RLS',
                icon: Database,
                state: snapshot.supabaseAuth,
                meta: snapshot.supabaseConfigured
                  ? 'Clé publique configurée'
                  : 'Mode local sans Supabase',
              },
              {
                title: 'Limitation des tentatives de connexion',
                icon: Lock,
                state: snapshot.rateLimiter,
                meta: 'Seuil : 5 échecs / 15 min',
              },
            ].map((card) => {
              const Icon = card.icon;
              const badge = STATUS_BADGE[card.state.status];
              return (
                <SurfaceCard key={card.title} padded className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="h-4 w-4 shrink-0 text-[#0E7C70]" />
                      <h2 className="text-sm font-semibold text-[#101827] truncate">
                        {card.title}
                      </h2>
                    </div>
                    <span
                      className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#525D70]">
                    {card.state.detail}
                  </p>
                  <p className="font-mono text-[11px] text-[#525D70]">
                    {card.meta}
                  </p>
                </SurfaceCard>
              );
            })}
          </div>

          <SurfaceCard padded className="space-y-2 text-xs text-[#525D70]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                URL canonique active :{' '}
                <strong className="font-mono text-[#101827]">
                  {snapshot.siteUrl}
                </strong>
              </span>
              <span className="font-mono text-[11px]">
                Dernière vérification : {new Date(snapshot.checkedAt).toLocaleString('fr-FR')}
              </span>
            </div>
          </SurfaceCard>
        </div>
      )}

      {activeTab === 'logs' && (
        <div className="space-y-4">
          {!standalone && isSupabaseMode && currentUserRole !== 'Admin' && (
            <AlertBanner tone="info">
              En mode Supabase, l’historique PostgreSQL <code>error_logs</code> de
              l’organisation est réservé aux comptes <strong>Admin</strong> (RLS). Seuls
              les événements locaux de votre session navigateur sont affichés ici.
            </AlertBanner>
          )}

          <SurfaceCard>
            <CardSectionHeader
              title="Journal des erreurs et alertes sécurité"
              description="Tous les jetons JWT, mots de passe, chaînes SQL et URL internes sont automatiquement masqués avant enregistrement."
              icon={AlertTriangle}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filtrer par sévérité"
                    value={severityFilter}
                    onChange={(e) =>
                      setSeverityFilter(e.target.value as 'all' | ErrorSeverity)
                    }
                    className={compactSelectClass}
                  >
                    <option value="all">Toutes sévérités</option>
                    <option value="warning">Avertissements</option>
                    <option value="error">Erreurs</option>
                    <option value="critical">Critiques</option>
                  </select>
                  <Button
                    size="sm"
                    variant="outline-accent"
                    onClick={handleSimulateSanitizedError}
                  >
                    <span>Simuler une erreur contrôlée</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => errorLogger.clearLocalLogs()}
                    disabled={logs.length === 0}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Vider local</span>
                  </Button>
                </div>
              }
            />

            {filteredLogs.length === 0 ? (
              <EmptyState
                title="Aucune erreur enregistrée"
                description="Les erreurs interceptées (ErrorBoundary, authentification, Edge API) apparaissent ici sans aucune fuite de secret."
              />
            ) : (
              <div className="divide-y divide-[#E2E0D8]">
                {filteredLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-6 py-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${SEVERITY_BADGE[entry.severity]}`}
                        >
                          {entry.severity.toUpperCase()}
                        </span>
                        <span className="font-mono text-xs font-semibold text-[#101827]">
                          {entry.errorRef}
                        </span>
                        <span className="font-mono text-[11px] text-[#525D70]">
                          {entry.source}
                        </span>
                        <span className="text-[11px] text-[#525D70]">
                          ({entry.environment} · {entry.persisted})
                        </span>
                      </div>
                      <p className="text-xs text-[#101827] break-words">
                        {entry.message}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-[#525D70]">
                      {new Date(entry.createdAt).toLocaleString('fr-FR')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}

      {activeTab === 'cloudflare' && snapshot && (
        <SurfaceCard>
          <CardSectionHeader
            title="Audit de compatibilité Cloudflare Pages & Workers"
            description="État réel des composants du dépôt vis-à-vis du runtime Edge V8 Cloudflare."
            icon={Cloud}
          />
          <div className="divide-y divide-[#E2E0D8]">
            {snapshot.compatibilityAudit.map((item) => (
              <div key={item.component} className="px-6 py-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#101827]">
                    {item.component}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                      item.status === 'compatible'
                        ? 'border-[#32CDBB]/60 bg-[#32CDBB]/12 text-[#0E7C70]'
                        : item.status === 'adapted'
                          ? 'border-[#E2E0D8] bg-[#FAF9F6] text-[#101827]'
                          : 'border-red-200 bg-red-50 text-red-800'
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>
                      {item.status === 'compatible'
                        ? 'Compatible'
                        : item.status === 'adapted'
                          ? 'Adapté Edge'
                          : 'Incompatible Worker'}
                    </span>
                  </span>
                </div>
                <p className="text-xs text-[#525D70] leading-relaxed">
                  {item.explanation}
                </p>
                {item.alternative && (
                  <p className="text-xs font-medium text-[#0E7C70]">
                    Alternative mise en place : {item.alternative}
                  </p>
                )}
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}
    </div>
  );

  if (standalone) {
    return (
      <div className="min-h-screen bg-[#F4F3EF] px-4 py-8 lg:px-8">
        <div className="mx-auto max-w-[1040px]">{content}</div>
      </div>
    );
  }

  return content;
}
