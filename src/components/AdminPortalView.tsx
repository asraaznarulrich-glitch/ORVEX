import { FormEvent, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Lock,
  Palette,
  Send,
  Shield,
  Users,
} from 'lucide-react';
import {
  ClientPortalAccount,
  Company,
  Contact,
  ContactCompanyLink,
  CrmUserRole,
  Individual,
  InteractionScope,
  PortalAccessStatus,
  PortalConfig,
  PortalLogoStyle,
  PortalMessage,
  TeamMember,
} from '../types/crm';
import { PortalLogo } from './PortalLogo';
import {
  AlertBanner,
  Button,
  CardSectionHeader,
  EmptyState,
  FormField,
  PageHeader,
  SurfaceCard,
  compactSelectClass,
  inputBaseClass,
  selectBaseClass,
} from './ui/DesignSystem';

interface AdminPortalViewProps {
  organizationId: string;
  currentUser: TeamMember;
  teamMembers: TeamMember[];
  portalConfig: PortalConfig;
  portalAccounts: ClientPortalAccount[];
  companies: Company[];
  contacts: Contact[];
  individuals: Individual[];
  links: ContactCompanyLink[];
  portalMessagesByAccount: Record<string, PortalMessage[]>;
  onSavePortalConfig: (config: PortalConfig) => Promise<void>;
  onUpdatePortalAccountStatus: (
    portalAccountId: string,
    status: PortalAccessStatus
  ) => Promise<void>;
  onCreatePortalAccount: (params: {
    scope: InteractionScope;
    companyId?: string;
    contactId?: string;
    individualId?: string;
  }) => Promise<void>;
  onSendEnterpriseMessage: (portalAccountId: string, body: string) => Promise<void>;
  onUpdateMemberRole: (memberId: string, role: CrmUserRole) => Promise<void>;
  onOpenClientPortal: (portalAccountId?: string) => void;
}

type AdminTab = 'portal_design' | 'client_access' | 'permissions';

export function AdminPortalView({
  organizationId,
  currentUser,
  teamMembers,
  portalConfig,
  portalAccounts,
  companies,
  contacts,
  individuals,
  links,
  portalMessagesByAccount,
  onSavePortalConfig,
  onUpdatePortalAccountStatus,
  onCreatePortalAccount,
  onSendEnterpriseMessage,
  onUpdateMemberRole,
  onOpenClientPortal,
}: AdminPortalViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('portal_design');
  const [draftConfig, setDraftConfig] = useState<PortalConfig>(portalConfig);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create portal account state
  const [newScope, setNewScope] = useState<InteractionScope>('B2B');
  const [newCompId, setNewCompId] = useState(companies[0]?.id ?? '');
  const [newContId, setNewContId] = useState(() => {
    const firstComp = companies[0]?.id;
    return links.find((l) => l.companyId === firstComp)?.contactId ?? '';
  });
  const [newIndId, setNewIndId] = useState(individuals[0]?.id ?? '');

  // Selected client account for company->client messaging
  const [selectedAccountId, setSelectedAccountId] = useState(
    portalAccounts[0]?.id ?? ''
  );
  const [messageInput, setMessageInput] = useState('');

  useEffect(() => {
    setDraftConfig(portalConfig);
  }, [portalConfig]);

  // Synchronise les listes déroulantes lorsque l'organisation change
  useEffect(() => {
    const nextComp = companies.some((c) => c.id === newCompId)
      ? newCompId
      : (companies[0]?.id ?? '');
    setNewCompId(nextComp);

    const validCont = links.some(
      (l) => l.companyId === nextComp && l.contactId === newContId
    );
    if (!validCont) {
      setNewContId(links.find((l) => l.companyId === nextComp)?.contactId ?? '');
    }

    const nextInd = individuals.some((i) => i.id === newIndId)
      ? newIndId
      : (individuals[0]?.id ?? '');
    setNewIndId(nextInd);
    setSavedBanner(null);
    setErrorMsg(null);
  }, [organizationId, companies, individuals, links, newCompId, newContId, newIndId]);

  useEffect(() => {
    if (
      portalAccounts.length > 0 &&
      !portalAccounts.some((a) => a.id === selectedAccountId)
    ) {
      setSelectedAccountId(portalAccounts[0].id);
    }
  }, [portalAccounts, selectedAccountId]);

  if (currentUser.crmRole !== 'Admin') {
    return (
      <SurfaceCard padded className="max-w-2xl">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-[#101827]">
          <Lock className="h-4 w-4 text-[#0E7C70]" />
          <span>Accès restreint — Administration CRM</span>
        </div>
        <p className="mt-3 text-sm text-[#525D70] leading-relaxed">
          Votre profil actif (<strong className="text-[#101827]">{currentUser.name}</strong>
          ) dispose du rôle <strong className="text-[#101827]">Utilisateur</strong>. La
          configuration générale du portail client, la validation des accès et la gestion
          des rôles sont réservées aux{' '}
          <strong className="text-[#101827]">Administrateurs CRM</strong>.
        </p>
        <p className="mt-3 text-xs text-[#0E7C70] font-medium">
          Note : les permissions affichées sont simulées côté interface et couche d’accès
          sans authentification réelle. Changez d’utilisateur actif dans le menu latéral
          pour tester le profil Administrateur.
        </p>
      </SurfaceCard>
    );
  }

  const companyLinkedContacts = contacts.filter((c) =>
    links.some((l) => l.companyId === newCompId && l.contactId === c.id)
  );

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedBanner(null);
    try {
      await onSavePortalConfig(draftConfig);
      setSavedBanner('Configuration du portail enregistrée dans les données d’exemple.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur de sauvegarde.');
    }
  };

  const handleCreateAccount = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await onCreatePortalAccount({
        scope: newScope,
        companyId: newScope === 'B2B' ? newCompId : undefined,
        contactId: newScope === 'B2B' ? newContId : undefined,
        individualId: newScope === 'B2C' ? newIndId : undefined,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur création accès.');
    }
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId || !messageInput.trim()) return;
    setErrorMsg(null);
    try {
      await onSendEnterpriseMessage(selectedAccountId, messageInput.trim());
      setMessageInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur d’envoi.');
    }
  };

  const handleRoleChange = async (memberId: string, role: CrmUserRole) => {
    setErrorMsg(null);
    try {
      await onUpdateMemberRole(memberId, role);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur modification rôle.');
    }
  };

  const handleAccountStatusChange = async (
    accountId: string,
    status: PortalAccessStatus
  ) => {
    setErrorMsg(null);
    try {
      await onUpdatePortalAccountStatus(accountId, status);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur mise à jour statut.');
    }
  };

  const selectedAccount = portalAccounts.find((a) => a.id === selectedAccountId);
  const selectedMessages = selectedAccountId
    ? portalMessagesByAccount[selectedAccountId] ?? []
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration CRM · Permissions simulées (sans authentification réelle)"
        title="Portail client, personnalisation & permissions"
        actions={
          <Button
            variant="primary"
            onClick={() => onOpenClientPortal(selectedAccount?.id)}
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#32CDBB]" />
            <span>Ouvrir le portail client séparé</span>
          </Button>
        }
      />

      {/* Sub-navigation */}
      <div
        role="tablist"
        aria-label="Sections d’administration"
        className="flex items-center gap-1 overflow-x-auto max-w-full orvex-scroll rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-1 self-start w-fit"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'portal_design'}
          onClick={() => setActiveTab('portal_design')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'portal_design'
              ? 'bg-white text-[#101827] shadow-xs'
              : 'text-[#525D70] hover:text-[#101827]'
          }`}
        >
          <Palette className="h-3.5 w-3.5 text-[#0E7C70]" />
          <span>Personnalisation du portail</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'client_access'}
          onClick={() => setActiveTab('client_access')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'client_access'
              ? 'bg-white text-[#101827] shadow-xs'
              : 'text-[#525D70] hover:text-[#101827]'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5 text-[#0E7C70]" />
          <span>Validation &amp; messagerie clients ({portalAccounts.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'permissions'}
          onClick={() => setActiveTab('permissions')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'permissions'
              ? 'bg-white text-[#101827] shadow-xs'
              : 'text-[#525D70] hover:text-[#101827]'
          }`}
        >
          <Shield className="h-3.5 w-3.5 text-[#0E7C70]" />
          <span>Utilisateurs &amp; permissions simulées ({teamMembers.length})</span>
        </button>
      </div>

      {errorMsg && <AlertBanner tone="error">{errorMsg}</AlertBanner>}
      {savedBanner && <AlertBanner tone="success">{savedBanner}</AlertBanner>}

      {/* TAB 1: Portal Customization */}
      {activeTab === 'portal_design' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <SurfaceCard padded className="lg:col-span-2">
            <form onSubmit={handleSaveConfig} className="space-y-5">
              <div>
                <h2 className="text-base font-semibold text-[#101827]">
                  Identité visuelle, accueil &amp; sections visibles
                </h2>
                <p className="mt-0.5 text-xs text-[#525D70]">
                  Les modifications s’appliquent immédiatement à l’espace client de
                  l’organisation ({organizationId}).
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Nom du portail" required>
                  <input
                    required
                    value={draftConfig.portalTitle}
                    onChange={(e) =>
                      setDraftConfig({ ...draftConfig, portalTitle: e.target.value })
                    }
                    className={inputBaseClass}
                  />
                </FormField>
                <FormField label="Libellé du logo" required>
                  <input
                    required
                    value={draftConfig.logoLabel}
                    onChange={(e) =>
                      setDraftConfig({ ...draftConfig, logoLabel: e.target.value })
                    }
                    className={inputBaseClass}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <FormField label="Style de logo">
                  <select
                    value={draftConfig.logoStyle}
                    onChange={(e) =>
                      setDraftConfig({
                        ...draftConfig,
                        logoStyle: e.target.value as PortalLogoStyle,
                      })
                    }
                    className={selectBaseClass}
                  >
                    <option value="orvex">Emblème ORVEX</option>
                    <option value="hexagon">Hexagone</option>
                    <option value="monogram">Monogramme</option>
                    <option value="text">Texte seul</option>
                  </select>
                </FormField>

                <FormField label="Couleur principale">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Sélecteur couleur principale"
                      value={draftConfig.primaryColor}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, primaryColor: e.target.value })
                      }
                      className="h-9 w-10 cursor-pointer rounded border border-[#E2E0D8] bg-white p-0.5 shrink-0"
                    />
                    <input
                      value={draftConfig.primaryColor}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, primaryColor: e.target.value })
                      }
                      className={`${inputBaseClass} font-mono text-xs px-2.5`}
                    />
                  </div>
                </FormField>

                <FormField label="Couleur d’accent">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Sélecteur couleur d’accent"
                      value={draftConfig.accentColor}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, accentColor: e.target.value })
                      }
                      className="h-9 w-10 cursor-pointer rounded border border-[#E2E0D8] bg-white p-0.5 shrink-0"
                    />
                    <input
                      value={draftConfig.accentColor}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, accentColor: e.target.value })
                      }
                      className={`${inputBaseClass} font-mono text-xs px-2.5`}
                    />
                  </div>
                </FormField>

                <FormField label="Fond du portail">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Sélecteur couleur de fond"
                      value={draftConfig.backgroundColor}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, backgroundColor: e.target.value })
                      }
                      className="h-9 w-10 cursor-pointer rounded border border-[#E2E0D8] bg-white p-0.5 shrink-0"
                    />
                    <input
                      value={draftConfig.backgroundColor}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, backgroundColor: e.target.value })
                      }
                      className={`${inputBaseClass} font-mono text-xs px-2.5`}
                    />
                  </div>
                </FormField>
              </div>

              <FormField label="Titre du message d’accueil" required>
                <input
                  required
                  value={draftConfig.welcomeTitle}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, welcomeTitle: e.target.value })
                  }
                  className={inputBaseClass}
                />
              </FormField>

              <FormField label="Message d’accueil client">
                <textarea
                  rows={3}
                  value={draftConfig.welcomeMessage}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, welcomeMessage: e.target.value })
                  }
                  className={inputBaseClass}
                />
              </FormField>

              <div className="border-t border-[#E2E0D8] pt-4">
                <p className="text-xs font-semibold text-[#101827] mb-3">
                  Sections visibles sur le portail client
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(
                    [
                      { key: 'accountInfo', label: 'Informations du compte' },
                      { key: 'opportunities', label: 'Opportunités & suivi commercial' },
                      { key: 'tasks', label: 'Tâches partagées' },
                      { key: 'communications', label: 'Messagerie intégrée' },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2.5 rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] px-3.5 py-2.5 text-xs font-medium text-[#101827] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={draftConfig.visibleSections[item.key]}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            visibleSections: {
                              ...draftConfig.visibleSections,
                              [item.key]: e.target.checked,
                            },
                          })
                        }
                        className="rounded border-[#E2E0D8] accent-[#0E7C70]"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
                <p className="mt-2.5 text-[11px] text-[#525D70]">
                  Règle de confidentialité : les notes internes d’équipe ne sont jamais
                  affichées dans le portail client, quelle que soit la configuration.
                </p>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" variant="primary">
                  Enregistrer la personnalisation
                </Button>
              </div>
            </form>
          </SurfaceCard>

          {/* Live visual preview card */}
          <SurfaceCard padded className="space-y-4 self-start">
            <h3 className="text-sm font-semibold text-[#101827]">
              Aperçu visuel du portail
            </h3>
            <div
              className="rounded-xl border border-[#E2E0D8] p-4 space-y-4"
              style={{ backgroundColor: draftConfig.backgroundColor }}
            >
              <div className="flex items-center justify-between border-b border-black/10 pb-3">
                <PortalLogo
                  styleType={draftConfig.logoStyle}
                  label={draftConfig.logoLabel}
                  primaryColor={draftConfig.primaryColor}
                  accentColor={draftConfig.accentColor}
                />
                <span className="text-[11px] font-medium text-[#525D70]">
                  Portail Client
                </span>
              </div>

              <div className="rounded-lg bg-white p-3.5 border border-black/10 space-y-1.5">
                <p
                  className="text-xs font-bold"
                  style={{ color: draftConfig.primaryColor }}
                >
                  {draftConfig.welcomeTitle}
                </p>
                <p className="text-[11px] text-[#525D70] leading-relaxed">
                  {draftConfig.welcomeMessage}
                </p>
              </div>

              <div className="text-[11px] text-[#525D70]">
                Sections actives :{' '}
                {[
                  draftConfig.visibleSections.accountInfo && 'Compte',
                  draftConfig.visibleSections.opportunities && 'Opportunités',
                  draftConfig.visibleSections.tasks && 'Tâches',
                  draftConfig.visibleSections.communications && 'Messagerie',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Accueil uniquement'}
              </div>
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* TAB 2: Client Validation & Messaging */}
      {activeTab === 'client_access' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            <SurfaceCard>
              <CardSectionHeader
                title="Validation des accès au portail client"
                description="Un client ne peut consulter les données de son compte qu’après validation explicite par l’entreprise."
              />

              {portalAccounts.length === 0 ? (
                <EmptyState title="Aucun accès portail client dans cette organisation." />
              ) : (
                <div className="divide-y divide-[#E2E0D8]">
                  {portalAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className={`flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between transition-colors ${
                        selectedAccountId === acc.id ? 'bg-[#FAF9F6]' : ''
                      }`}
                    >
                      <div
                        className="cursor-pointer min-w-0"
                        onClick={() => setSelectedAccountId(acc.id)}
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#525D70]">
                          <span className="font-mono font-semibold text-[#0E7C70]">
                            {acc.scope}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-medium ${
                              acc.accessStatus === 'Validé'
                                ? 'text-[#0E7C70]'
                                : acc.accessStatus === 'En attente'
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {acc.accessStatus}
                          </span>
                          {acc.validatedAt && (
                            <span className="font-mono tabular-nums">
                              · validé le {acc.validatedAt}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-sm font-semibold text-[#101827] truncate">
                          {acc.displayName}
                        </p>
                        <p className="text-xs text-[#525D70] truncate">{acc.email}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label={`Statut d’accès de ${acc.displayName}`}
                          value={acc.accessStatus}
                          onChange={(e) =>
                            handleAccountStatusChange(
                              acc.id,
                              e.target.value as PortalAccessStatus
                            )
                          }
                          className={compactSelectClass}
                        >
                          <option value="En attente">En attente</option>
                          <option value="Validé">Validé</option>
                          <option value="Suspendu">Suspendu</option>
                        </select>

                        <Button
                          variant="outline-accent"
                          size="sm"
                          onClick={() => onOpenClientPortal(acc.id)}
                        >
                          Tester le portail
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SurfaceCard>

            {/* Create new client portal access */}
            <SurfaceCard padded>
              <form onSubmit={handleCreateAccount} className="space-y-4">
                <h3 className="text-sm font-semibold text-[#101827]">
                  Créer un accès portail client (statut initial : En attente)
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <FormField label="Type de client">
                    <select
                      value={newScope}
                      onChange={(e) => setNewScope(e.target.value as InteractionScope)}
                      className={selectBaseClass}
                    >
                      <option value="B2B">B2B (Entreprise + Contact)</option>
                      <option value="B2C">B2C (Particulier)</option>
                    </select>
                  </FormField>

                  {newScope === 'B2B' ? (
                    <>
                      <FormField label="Entreprise">
                        <select
                          value={newCompId}
                          onChange={(e) => {
                            const comp = e.target.value;
                            setNewCompId(comp);
                            const first =
                              links.find((l) => l.companyId === comp)?.contactId ?? '';
                            setNewContId(first);
                          }}
                          className={selectBaseClass}
                        >
                          {companies.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </FormField>
                      <FormField label="Contact associé">
                        <select
                          value={newContId}
                          onChange={(e) => setNewContId(e.target.value)}
                          className={selectBaseClass}
                        >
                          {companyLinkedContacts.length === 0 ? (
                            <option value="">Aucun contact associé</option>
                          ) : (
                            companyLinkedContacts.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.firstName} {c.lastName}
                              </option>
                            ))
                          )}
                        </select>
                      </FormField>
                    </>
                  ) : (
                    <div className="sm:col-span-2">
                      <FormField label="Particulier">
                        <select
                          value={newIndId}
                          onChange={(e) => setNewIndId(e.target.value)}
                          className={selectBaseClass}
                        >
                          {individuals.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.firstName} {i.lastName}
                            </option>
                          ))}
                        </select>
                      </FormField>
                    </div>
                  )}
                </div>

                <Button type="submit" variant="primary">
                  Ajouter l’accès en attente de validation
                </Button>
              </form>
            </SurfaceCard>
          </div>

          {/* Messaging panel for selected client */}
          <SurfaceCard padded className="flex flex-col gap-4 self-start">
            <div>
              <h3 className="text-sm font-semibold text-[#101827]">
                Messagerie intégrée (simulé)
              </h3>
              <p className="mt-0.5 text-xs text-[#525D70]">
                {selectedAccount
                  ? `Fil avec ${selectedAccount.displayName}`
                  : 'Sélectionnez un compte client'}
              </p>
            </div>

            {selectedAccount && (
              <>
                <div className="max-h-72 overflow-y-auto space-y-2.5 rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-3 orvex-scroll">
                  {selectedMessages.length === 0 ? (
                    <p className="text-xs text-[#525D70] text-center py-4">
                      Aucun message échangé avec ce client.
                    </p>
                  ) : (
                    selectedMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-lg border p-2.5 text-xs ${
                          msg.senderType === 'Entreprise'
                            ? 'border-[#101827]/15 bg-white'
                            : 'border-[#32CDBB]/40 bg-[#32CDBB]/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#525D70]">
                          <span className="font-semibold text-[#101827]">
                            {msg.senderName}
                          </span>
                          <span className="font-mono tabular-nums">{msg.sentAt}</span>
                        </div>
                        <p className="mt-1 text-[#101827] leading-relaxed">{msg.body}</p>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleSendMessage} className="space-y-2.5">
                  <textarea
                    rows={3}
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    placeholder="Écrire un message visible par le client sur son portail..."
                    className={`${inputBaseClass} text-xs`}
                  />
                  <Button type="submit" variant="primary" className="w-full">
                    <Send className="h-3.5 w-3.5 text-[#32CDBB]" />
                    <span>Envoyer au client</span>
                  </Button>
                </form>
              </>
            )}
          </SurfaceCard>
        </div>
      )}

      {/* TAB 3: Simulated Users & Permissions */}
      {activeTab === 'permissions' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <SurfaceCard className="lg:col-span-2">
            <CardSectionHeader
              icon={Users}
              title="Membres de l’organisation & rôles CRM (permissions simulées)"
              description="Basculez le rôle d’un membre entre Administrateur CRM et Utilisateur."
            />

            <div className="divide-y divide-[#E2E0D8]">
              {teamMembers.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#101827]">
                        {member.name}
                      </span>
                      {member.id === currentUser.id && (
                        <span className="text-[11px] font-medium text-[#0E7C70]">
                          · Session simulée active
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#525D70]">
                      {member.role} · {member.email}
                    </p>
                  </div>

                  <select
                    aria-label={`Rôle CRM de ${member.name}`}
                    value={member.crmRole}
                    onChange={(e) =>
                      handleRoleChange(member.id, e.target.value as CrmUserRole)
                    }
                    className={compactSelectClass}
                  >
                    <option value="Admin">Administrateur CRM</option>
                    <option value="Utilisateur">Utilisateur (vues privées)</option>
                  </select>
                </div>
              ))}
            </div>
          </SurfaceCard>

          <SurfaceCard padded className="space-y-4 self-start">
            <h3 className="text-sm font-semibold text-[#101827]">
              Matrice des permissions simulées
            </h3>
            <div className="space-y-3 text-xs text-[#525D70] leading-relaxed">
              <div className="border-t border-[#E2E0D8] pt-3">
                <p className="font-semibold text-[#101827]">Administrateur CRM</p>
                <p className="mt-1">
                  Accès complet à la configuration générale du portail client, validation
                  des comptes clients, gestion des rôles utilisateurs et vue globale sur
                  toutes les opportunités, prospects et tâches.
                </p>
              </div>
              <div className="border-t border-[#E2E0D8] pt-3">
                <p className="font-semibold text-[#101827]">
                  Utilisateur (vues privées)
                </p>
                <p className="mt-1">
                  Aucun accès à l’administration ou à la configuration du portail. Les
                  vues Prospects, Opportunités et Tâches sont restreintes à ses dossiers
                  personnels (propriétaire, responsable ou observateur).
                </p>
              </div>
              <p className="border-t border-[#E2E0D8] pt-3 text-[11px] text-[#0E7C70] font-medium">
                Attention : ces contrôles sont simulés sans authentification réelle ni
                politiques RLS Supabase.
              </p>
            </div>
          </SurfaceCard>
        </div>
      )}
    </div>
  );
}
