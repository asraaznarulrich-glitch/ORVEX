import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckSquare,
  Clock,
  Kanban,
  Lock,
  MessageSquare,
  Send,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import {
  ClientPortalAccount,
  ClientPortalSnapshot,
  PortalPage,
} from '../types/crm';
import { PortalLogo } from './PortalLogo';
import {
  AlertBanner,
  CardSectionHeader,
  EmptyState,
  SurfaceCard,
  inputBaseClass,
} from './ui/DesignSystem';

interface ClientPortalShellProps {
  isSupabaseMode?: boolean;
  isEnterprisePreview?: boolean;
  organizationName: string;
  portalAccounts: ClientPortalAccount[];
  activePortalAccountId: string;
  snapshot: ClientPortalSnapshot | null;
  onSelectPortalAccount: (portalAccountId: string) => void;
  onSendClientMessage: (portalAccountId: string, body: string) => Promise<void>;
  onExitPortal?: () => void;
  onSignOut?: () => void;
}

export function ClientPortalShell({
  isSupabaseMode = false,
  isEnterprisePreview = true,
  organizationName,
  portalAccounts,
  activePortalAccountId,
  snapshot,
  onSelectPortalAccount,
  onSendClientMessage,
  onExitPortal,
  onSignOut,
}: ClientPortalShellProps) {
  const [activePage, setActivePage] = useState<PortalPage>('home');
  const [messageBody, setMessageBody] = useState('');
  const [messageError, setMessageError] = useState<string | null>(null);

  // Reset to portal home when changing client account or when a page becomes hidden
  useEffect(() => {
    if (!snapshot) return;
    const sec = snapshot.config.visibleSections;
    if (
      (activePage === 'account' && !sec.accountInfo) ||
      (activePage === 'opportunities' && !sec.opportunities) ||
      (activePage === 'tasks' && !sec.tasks) ||
      (activePage === 'messages' && !sec.communications)
    ) {
      setActivePage('home');
    }
  }, [snapshot, activePage]);

  useEffect(() => {
    setMessageError(null);
  }, [activePortalAccountId]);

  const formatEur = (amount: number) =>
    new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(amount);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!snapshot || !messageBody.trim()) return;
    setMessageError(null);
    try {
      await onSendClientMessage(snapshot.account.id, messageBody.trim());
      setMessageBody('');
    } catch (err) {
      setMessageError(
        err instanceof Error ? err.message : 'Impossible d’envoyer le message.'
      );
    }
  };

  const config = snapshot?.config;
  const primaryColor = config?.primaryColor ?? '#101827';
  const accentColor = config?.accentColor ?? '#32CDBB';
  const bgColor = config?.backgroundColor ?? '#F4F3EF';

  const navPages: Array<{ id: PortalPage; label: string; visible: boolean }> = [
    { id: 'home', label: 'Accueil', visible: true },
    {
      id: 'account',
      label: 'Mon compte',
      visible: Boolean(config?.visibleSections.accountInfo),
    },
    {
      id: 'opportunities',
      label: 'Opportunités',
      visible: Boolean(config?.visibleSections.opportunities),
    },
    {
      id: 'tasks',
      label: 'Tâches',
      visible: Boolean(config?.visibleSections.tasks),
    },
    {
      id: 'messages',
      label: 'Messagerie',
      visible: Boolean(config?.visibleSections.communications),
    },
  ];

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: bgColor }}>
      {/* Top Portal context bar */}
      <div className="bg-[#101827] text-[#F4F3EF] px-4 py-2.5 lg:px-8 border-b border-white/10">
        <div className="mx-auto max-w-[1160px] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <span className="font-semibold text-[#32CDBB]">
              {isSupabaseMode
                ? isEnterprisePreview
                  ? 'Portail Client (Aperçu entreprise · Supabase RLS)'
                  : 'Portail Client ORVEX (Espace sécurisé)'
                : 'Portail Client (Espace séparé · Données d’exemple)'}
            </span>
            {!isSupabaseMode && (
              <span className="text-[#A9B1BE] hidden sm:inline">
                Permissions simulées sans authentification réelle
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 max-w-full min-w-0">
            {(portalAccounts.length > 1 || !isSupabaseMode) && (
              <label className="flex flex-wrap items-center gap-2 text-[#A9B1BE] max-w-full min-w-0">
                <span className="whitespace-nowrap">
                  {isSupabaseMode ? 'Compte portail :' : 'Compte client simulé :'}
                </span>
                <select
                  value={activePortalAccountId}
                  onChange={(e) => {
                    onSelectPortalAccount(e.target.value);
                    setActivePage('home');
                  }}
                  className="max-w-full min-w-0 rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-medium text-white outline-none focus-visible:border-[#32CDBB]"
                >
                  {portalAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id} className="bg-[#101827] text-white">
                      {acc.displayName} ({acc.accessStatus})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {onExitPortal && isEnterprisePreview && (
              <button
                type="button"
                onClick={onExitPortal}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/20 px-3 py-1 text-xs font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Retour au CRM interne</span>
              </button>
            )}

            {isSupabaseMode && onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/20 px-3 py-1 text-xs font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Déconnexion</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Dedicated Client Portal Header (customized logo, colors, pages) */}
      <header className="bg-white border-b border-[#E2E0D8]">
        <div className="mx-auto max-w-[1160px] px-4 py-4 lg:px-8 flex flex-wrap items-center justify-between gap-4 sm:gap-6">
          <PortalLogo
            styleType={config?.logoStyle ?? 'orvex'}
            label={config?.logoLabel ?? organizationName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          />

          {snapshot?.isValidated && (
            <nav
              aria-label="Navigation du portail client"
              className="flex items-center gap-1 overflow-x-auto max-w-full orvex-scroll"
            >
              {navPages
                .filter((p) => p.visible)
                .map((page) => {
                  const isActive = activePage === page.id;
                  return (
                    <button
                      key={page.id}
                      type="button"
                      onClick={() => setActivePage(page.id)}
                      className="rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                      style={
                        isActive
                          ? { backgroundColor: primaryColor, color: '#FFFFFF' }
                          : { color: '#525D70' }
                      }
                    >
                      {page.label}
                    </button>
                  );
                })}
            </nav>
          )}

          <div className="text-xs text-[#525D70] whitespace-nowrap truncate max-w-full">
            {snapshot?.account.displayName ?? organizationName}
          </div>
        </div>
      </header>

      {/* Main Client Portal Content */}
      <main className="flex-1 px-4 py-8 lg:px-8">
        <div className="mx-auto max-w-[1160px]">
          {!snapshot ? (
            <SurfaceCard padded>
              <EmptyState
                title={
                  isSupabaseMode
                    ? 'Aucun compte portail client validé ou associé à votre adresse e-mail.'
                    : 'Aucun compte client configuré pour cette organisation dans les données d’exemple.'
                }
              />
            </SurfaceCard>
          ) : !snapshot.isValidated ? (
            /* STRICT ACCESS GATE: Client cannot access account info before company validation */
            <div className="mx-auto max-w-xl rounded-xl border border-[#E2E0D8] bg-white p-6 sm:p-8 text-center space-y-4">
              <div
                className="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
                style={{ backgroundColor: `${accentColor}22`, color: primaryColor }}
              >
                {snapshot.account.accessStatus === 'En attente' ? (
                  <Clock className="h-6 w-6" />
                ) : (
                  <ShieldAlert className="h-6 w-6 text-red-700" />
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-mono uppercase tracking-wider text-[#525D70]">
                  Statut d’accès : {snapshot.account.accessStatus}
                </p>
                <h1 className="text-xl font-bold text-[#101827]">
                  {snapshot.account.accessStatus === 'En attente'
                    ? 'Accès en attente de validation par l’entreprise'
                    : 'Accès au portail suspendu'}
                </h1>
              </div>

              <p className="text-sm text-[#525D70] leading-relaxed">
                Le compte <strong className="text-[#101827]">{snapshot.account.displayName}</strong>{' '}
                ne peut pas encore consulter ses informations, opportunités, tâches ou
                messages. Un administrateur de{' '}
                <strong className="text-[#101827]">{snapshot.organizationName}</strong> doit
                valider cet accès depuis l’administration CRM.
              </p>

              <AlertBanner tone="info" className="text-left">
                <span className="inline-flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Aucune donnée du compte ni note interne n’est chargée tant que le statut
                    n’est pas « Validé ».
                  </span>
                </span>
              </AlertBanner>
            </div>
          ) : (
            <div className="space-y-6">
              {/* PAGE 1: PORTAL HOME */}
              {activePage === 'home' && (
                <>
                  <section
                    className="rounded-xl border border-[#E2E0D8] bg-white p-6 sm:p-7"
                    style={{ borderTop: `3px solid ${accentColor}` }}
                  >
                    <p className="text-xs font-medium text-[#525D70]">
                      {config?.portalTitle} · {snapshot.organizationName}
                    </p>
                    <h1
                      className="mt-1.5 text-2xl font-bold tracking-tight"
                      style={{ color: primaryColor }}
                    >
                      {config?.welcomeTitle}
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#525D70]">
                      {config?.welcomeMessage}
                    </p>
                  </section>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {config?.visibleSections.accountInfo && snapshot.accountSummary && (
                      <button
                        type="button"
                        onClick={() => setActivePage('account')}
                        className="rounded-xl border border-[#E2E0D8] bg-white p-5 text-left hover:border-[#101827]/30 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#0E7C70]"
                      >
                        <div className="flex items-center justify-between text-xs text-[#525D70]">
                          <span>Mon compte</span>
                          {snapshot.account.scope === 'B2B' ? (
                            <Building2 className="h-4 w-4" style={{ color: primaryColor }} />
                          ) : (
                            <UserCheck className="h-4 w-4" style={{ color: primaryColor }} />
                          )}
                        </div>
                        <p className="mt-3 text-sm font-semibold text-[#101827] truncate">
                          {snapshot.accountSummary.title}
                        </p>
                        <p className="mt-1 text-xs text-[#525D70] truncate">
                          {snapshot.accountSummary.city}
                        </p>
                      </button>
                    )}

                    {config?.visibleSections.opportunities && (
                      <button
                        type="button"
                        onClick={() => setActivePage('opportunities')}
                        className="rounded-xl border border-[#E2E0D8] bg-white p-5 text-left hover:border-[#101827]/30 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#0E7C70]"
                      >
                        <div className="flex items-center justify-between text-xs text-[#525D70]">
                          <span>Opportunités</span>
                          <Kanban className="h-4 w-4" style={{ color: primaryColor }} />
                        </div>
                        <p className="mt-3 font-mono text-2xl font-semibold text-[#101827] tabular-nums">
                          {snapshot.opportunities.length}
                        </p>
                        <p className="mt-1 text-xs text-[#525D70]">
                          Dossiers en cours &amp; clos
                        </p>
                      </button>
                    )}

                    {config?.visibleSections.tasks && (
                      <button
                        type="button"
                        onClick={() => setActivePage('tasks')}
                        className="rounded-xl border border-[#E2E0D8] bg-white p-5 text-left hover:border-[#101827]/30 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#0E7C70]"
                      >
                        <div className="flex items-center justify-between text-xs text-[#525D70]">
                          <span>Tâches partagées</span>
                          <CheckSquare className="h-4 w-4" style={{ color: primaryColor }} />
                        </div>
                        <p className="mt-3 font-mono text-2xl font-semibold text-[#101827] tabular-nums">
                          {snapshot.tasks.length}
                        </p>
                        <p className="mt-1 text-xs text-[#525D70]">
                          Jalons suivis pour votre compte
                        </p>
                      </button>
                    )}

                    {config?.visibleSections.communications && (
                      <button
                        type="button"
                        onClick={() => setActivePage('messages')}
                        className="rounded-xl border border-[#E2E0D8] bg-white p-5 text-left hover:border-[#101827]/30 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#0E7C70]"
                      >
                        <div className="flex items-center justify-between text-xs text-[#525D70]">
                          <span>Messagerie</span>
                          <MessageSquare
                            className="h-4 w-4"
                            style={{ color: primaryColor }}
                          />
                        </div>
                        <p className="mt-3 font-mono text-2xl font-semibold text-[#101827] tabular-nums">
                          {snapshot.messages.length}
                        </p>
                        <p className="mt-1 text-xs text-[#525D70]">
                          Échanges avec {snapshot.organizationName}
                        </p>
                      </button>
                    )}
                  </div>
                </>
              )}

              {/* PAGE 2: ACCOUNT INFO (Zero internal notes!) */}
              {activePage === 'account' &&
                config?.visibleSections.accountInfo &&
                snapshot.accountSummary && (
                  <SurfaceCard padded className="space-y-5">
                    <div>
                      <h2 className="text-lg font-bold text-[#101827]">
                        {snapshot.accountSummary.title}
                      </h2>
                      <p className="text-sm text-[#525D70]">
                        {snapshot.accountSummary.subtitle}
                      </p>
                    </div>

                    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#E2E0D8] pt-4 text-sm">
                      <div>
                        <dt className="text-xs text-[#525D70]">Email de contact</dt>
                        <dd className="mt-1 font-medium text-[#101827]">
                          {snapshot.accountSummary.email}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#525D70]">Téléphone</dt>
                        <dd className="mt-1 font-mono text-[#101827] tabular-nums">
                          {snapshot.accountSummary.phone || '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#525D70]">Localisation</dt>
                        <dd className="mt-1 text-[#101827]">
                          {snapshot.accountSummary.city}
                        </dd>
                      </div>
                      {snapshot.accountSummary.details.map((det) => (
                        <div key={det.label}>
                          <dt className="text-xs text-[#525D70]">{det.label}</dt>
                          <dd className="mt-1 text-[#101827]">{det.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </SurfaceCard>
                )}

              {/* PAGE 3: OPPORTUNITIES */}
              {activePage === 'opportunities' &&
                config?.visibleSections.opportunities && (
                  <SurfaceCard>
                    <CardSectionHeader title="Suivi de vos opportunités et propositions" />
                    {snapshot.opportunities.length === 0 ? (
                      <EmptyState title="Aucune opportunité partagée sur votre compte pour le moment." />
                    ) : (
                      <div className="overflow-x-auto orvex-scroll">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-[#E2E0D8] bg-[#FAF9F6] text-xs font-medium text-[#525D70]">
                              <th className="py-2.5 pl-6 pr-4">Dossier</th>
                              <th className="py-2.5 px-4">Étape actuelle</th>
                              <th className="py-2.5 px-4">Échéance estimée</th>
                              <th className="py-2.5 pl-4 pr-6 text-right">Montant</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E0D8]">
                            {snapshot.opportunities.map((opp) => (
                              <tr key={opp.id}>
                                <td className="py-3.5 pl-6 pr-4 font-medium text-[#101827]">
                                  {opp.title}
                                </td>
                                <td className="py-3.5 px-4 text-xs font-medium text-[#0E7C70]">
                                  {opp.stage}
                                </td>
                                <td className="py-3.5 px-4 font-mono text-xs text-[#525D70] tabular-nums">
                                  {opp.expectedCloseDate}
                                </td>
                                <td className="py-3.5 pl-4 pr-6 text-right font-mono font-semibold text-[#101827] tabular-nums">
                                  {formatEur(opp.amountEur)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </SurfaceCard>
                )}

              {/* PAGE 4: TASKS */}
              {activePage === 'tasks' && config?.visibleSections.tasks && (
                <SurfaceCard>
                  <CardSectionHeader title="Tâches et jalons en cours" />
                  {snapshot.tasks.length === 0 ? (
                    <EmptyState title="Aucune tâche associée à votre dossier." />
                  ) : (
                    <div className="divide-y divide-[#E2E0D8]">
                      {snapshot.tasks.map((t) => (
                        <div
                          key={t.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#101827]">
                              {t.title}
                            </p>
                            <p className="mt-0.5 font-mono text-xs text-[#525D70] tabular-nums">
                              Échéance : {t.dueDate} · Priorité {t.priority}
                            </p>
                          </div>
                          <span className="text-xs font-medium text-[#0E7C70]">
                            {t.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </SurfaceCard>
              )}

              {/* PAGE 5: INTEGRATED CLIENT-COMPANY MESSAGING */}
              {activePage === 'messages' &&
                config?.visibleSections.communications && (
                  <SurfaceCard padded className="space-y-5">
                    <div>
                      <h2 className="text-base font-semibold text-[#101827]">
                        Messagerie avec {snapshot.organizationName}
                      </h2>
                      <p className="mt-0.5 text-xs text-[#525D70]">
                        {isSupabaseMode
                          ? 'Messagerie sécurisée intégrée au portail client.'
                          : 'Messagerie simulée intégrée au portail client.'}
                      </p>
                    </div>

                    <div className="space-y-3 max-h-96 overflow-y-auto rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-4 orvex-scroll">
                      {snapshot.messages.length === 0 ? (
                        <p className="text-center text-xs text-[#525D70] py-6">
                          Aucun message pour l’instant. Démarrez la conversation
                          ci-dessous.
                        </p>
                      ) : (
                        snapshot.messages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`rounded-lg border p-3.5 text-sm ${
                              msg.senderType === 'Client'
                                ? 'ml-auto max-w-xl border-[#32CDBB]/50 bg-white'
                                : 'mr-auto max-w-xl border-[#E2E0D8] bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3 text-xs text-[#525D70]">
                              <span className="font-semibold text-[#101827]">
                                {msg.senderName}
                              </span>
                              <span className="font-mono tabular-nums">{msg.sentAt}</span>
                            </div>
                            <p className="mt-1.5 text-sm text-[#101827] leading-relaxed">
                              {msg.body}
                            </p>
                          </div>
                        ))
                      )}
                    </div>

                    <form onSubmit={handleSend} className="space-y-3">
                      <textarea
                        rows={3}
                        required
                        value={messageBody}
                        onChange={(e) => setMessageBody(e.target.value)}
                        placeholder={`Écrire à ${snapshot.organizationName}...`}
                        className={inputBaseClass}
                      />
                      {messageError && (
                        <AlertBanner tone="error">{messageError}</AlertBanner>
                      )}
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                          style={{ backgroundColor: primaryColor }}
                        >
                          <Send className="h-3.5 w-3.5" style={{ color: accentColor }} />
                          <span>Envoyer le message</span>
                        </button>
                      </div>
                    </form>
                  </SurfaceCard>
                )}
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-[#E2E0D8] bg-white px-4 py-4 lg:px-8">
        <div className="mx-auto max-w-[1160px] flex flex-wrap items-center justify-between gap-2 text-xs text-[#525D70]">
          <span>
            {config?.portalTitle ?? 'Portail Client'} · {organizationName}
          </span>
          <span>
            {isSupabaseMode
              ? 'Accès protégé par Supabase RLS · Les notes internes CRM ne sont jamais affichées sur ce portail'
              : 'Données d’exemple · Les notes internes CRM ne sont jamais affichées sur ce portail'}
          </span>
        </div>
      </footer>
    </div>
  );
}
