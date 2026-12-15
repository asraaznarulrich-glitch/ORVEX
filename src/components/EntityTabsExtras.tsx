import { FormEvent, useEffect, useState } from 'react';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import {
  CheckSquare,
  ExternalLink,
  FileText,
  Kanban,
  Lock,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { PIPELINE_STAGES } from '../services/dashboardMetrics';
import {
  ClientPortalAccount,
  Contact,
  CreateTaskInput,
  CrmTask,
  InteractionScope,
  Lead,
  Opportunity,
  OpportunityStage,
  PortalAccessStatus,
  PortalMessage,
  RecordEntityType,
  TaskPriority,
  TaskStatus,
  TeamMember,
} from '../types/crm';
import {
  AlertBanner,
  Button,
  CardSectionHeader,
  EmptyState,
  FormField,
  SurfaceCard,
  compactSelectClass,
  inputBaseClass,
  selectBaseClass,
} from './ui/DesignSystem';

interface EntityPipelineTabProps {
  leads: Lead[];
  opportunities: Opportunity[];
  teamMembers: TeamMember[];
  emptyMessage: string;
  onUpdateOpportunityStage: (
    opportunityId: string,
    stage: OpportunityStage
  ) => Promise<void>;
  onConvertLead: (leadId: string) => Promise<void>;
  onCreateQuoteFromOpportunity?: (opportunityId: string) => Promise<void>;
}

export function EntityPipelineTab({
  leads,
  opportunities,
  teamMembers,
  emptyMessage,
  onUpdateOpportunityStage,
  onConvertLead,
  onCreateQuoteFromOpportunity,
}: EntityPipelineTabProps) {
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const formatEur = (val: number) =>
    new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(val);

  const getMemberName = (id: string) =>
    teamMembers.find((m) => m.id === id)?.name ?? 'Équipe';

  const handleStageChange = async (oppId: string, stage: OpportunityStage) => {
    setActionError(null);
    try {
      await onUpdateOpportunityStage(oppId, stage);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Impossible de mettre à jour l’étape de l’opportunité.'
      );
    }
  };

  const handleConvert = async (leadId: string) => {
    setActionError(null);
    try {
      await onConvertLead(leadId);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Impossible de convertir le prospect en opportunité.'
      );
    }
  };

  const handleCreateQuote = async (oppId: string, oppTitle: string) => {
    if (!onCreateQuoteFromOpportunity) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await onCreateQuoteFromOpportunity(oppId);
      setActionSuccess(`Devis brouillon créé pour « ${oppTitle} ».`);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Impossible de créer un devis depuis cette opportunité.'
      );
    }
  };

  return (
    <div className="space-y-4">
      {actionError && <AlertBanner tone="error">{actionError}</AlertBanner>}
      {actionSuccess && <AlertBanner tone="success">{actionSuccess}</AlertBanner>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Opportunities linked */}
        <SurfaceCard>
          <CardSectionHeader
            icon={Kanban}
            title={`Opportunités (${opportunities.length})`}
          />
          {opportunities.length === 0 ? (
            <EmptyState title={emptyMessage} />
          ) : (
            <div className="divide-y divide-[#E2E0D8]">
              {opportunities.map((opp) => (
                <div key={opp.id} className="px-6 py-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#101827]">{opp.title}</h3>
                      <p className="mt-0.5 text-xs text-[#525D70]">
                        Responsable : {getMemberName(opp.ownerId)} · Clôture :{' '}
                        <span className="font-mono tabular-nums">
                          {opp.expectedCloseDate}
                        </span>
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-[#101827] tabular-nums whitespace-nowrap">
                      {formatEur(opp.amountEur)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="font-mono text-xs text-[#0E7C70] tabular-nums">
                      Probabilité : {opp.probabilityPct}%
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {onCreateQuoteFromOpportunity && (
                        <Button
                          variant="outline-accent"
                          size="sm"
                          onClick={() => void handleCreateQuote(opp.id, opp.title)}
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Créer un devis</span>
                        </Button>
                      )}
                      <select
                        aria-label={`Étape de l’opportunité ${opp.title}`}
                        value={opp.stage}
                        onChange={(e) =>
                          void handleStageChange(opp.id, e.target.value as OpportunityStage)
                        }
                        className={compactSelectClass}
                      >
                        {PIPELINE_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>

        {/* Prospects linked */}
        <SurfaceCard className="self-start">
          <CardSectionHeader title={`Prospects rattachés (${leads.length})`} />
          {leads.length === 0 ? (
            <EmptyState title="Aucun prospect rattaché à cette fiche." />
          ) : (
            <div className="divide-y divide-[#E2E0D8]">
              {leads.map((lead) => (
                <div key={lead.id} className="px-6 py-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#101827]">{lead.title}</h3>
                      <p className="mt-0.5 text-xs text-[#525D70]">
                        {lead.source} · Statut : {lead.status}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-medium text-[#101827] tabular-nums whitespace-nowrap">
                      {formatEur(lead.estimatedValueEur)}
                    </span>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      variant="outline-accent"
                      size="sm"
                      onClick={() => void handleConvert(lead.id)}
                    >
                      Convertir en opportunité
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      </div>
    </div>
  );
}

interface EntityTasksTabProps {
  organizationId: string;
  entityType: RecordEntityType;
  entityId: string;
  entityLabel: string;
  tasks: CrmTask[];
  teamMembers: TeamMember[];
  onCreateTask: (input: CreateTaskInput) => Promise<void>;
  onUpdateTaskStatus: (taskId: string, status: TaskStatus) => Promise<void>;
}

export function EntityTasksTab({
  organizationId,
  entityType,
  entityId,
  entityLabel,
  tasks,
  teamMembers,
  onCreateTask,
  onUpdateTaskStatus,
}: EntityTasksTabProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Normale');
  const [dueDate, setDueDate] = useState('2026-12-23');
  const [assigneeId, setAssigneeId] = useState(teamMembers[0]?.id ?? '');
  const [observerIds, setObserverIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    if (!teamMembers.some((m) => m.id === assigneeId)) {
      const nextAssignee = teamMembers[0]?.id ?? '';
      setAssigneeId(nextAssignee);
      setObserverIds([]);
    } else {
      setObserverIds((prev) =>
        prev.filter((id) => id !== assigneeId && teamMembers.some((m) => m.id === id))
      );
    }
    setErrorMsg(null);
    setStatusError(null);
  }, [organizationId, entityId, teamMembers, assigneeId]);

  const getMemberName = (id: string) =>
    teamMembers.find((m) => m.id === id)?.name ?? 'Membre';

  const toggleObserver = (memberId: string) => {
    if (memberId === assigneeId) return;
    setObserverIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await onCreateTask({
        organizationId,
        title: title.trim(),
        description: description.trim(),
        status: 'À faire',
        priority,
        dueDate,
        assigneeId,
        observerIds: observerIds.filter((id) => id !== assigneeId),
        linkedEntityType: entityType,
        linkedEntityId: entityId,
      });
      setTitle('');
      setDescription('');
      setObserverIds([]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la création de la tâche.'
      );
    }
  };

  const handleStatusChange = async (taskId: string, nextStatus: TaskStatus) => {
    setStatusError(null);
    try {
      await onUpdateTaskStatus(taskId, nextStatus);
    } catch (err) {
      setStatusError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la mise à jour du statut de la tâche.'
      );
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <SurfaceCard className="lg:col-span-2">
        <CardSectionHeader
          title={`Tâches rattachées à ${entityLabel}`}
          description="Un seul responsable par tâche et plusieurs observateurs possibles."
        />

        {statusError && (
          <div className="px-6 pt-4">
            <AlertBanner tone="error">{statusError}</AlertBanner>
          </div>
        )}

        {tasks.length === 0 ? (
          <EmptyState title="Aucune tâche associée à cette fiche." />
        ) : (
          <div className="divide-y divide-[#E2E0D8]">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-xs text-[#525D70]">
                    <span className="font-medium text-[#0E7C70]">
                      Priorité {task.priority}
                    </span>{' '}
                    · <span className="font-mono tabular-nums">{task.dueDate}</span>
                  </div>
                  <h3
                    className={`text-sm font-semibold ${
                      task.status === 'Terminée'
                        ? 'line-through text-[#525D70]'
                        : 'text-[#101827]'
                    }`}
                  >
                    {task.title}
                  </h3>
                  {task.description && (
                    <p className="text-xs text-[#525D70]">{task.description}</p>
                  )}
                  <div className="pt-1 text-xs text-[#525D70] flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      Responsable :{' '}
                      <strong className="font-medium text-[#101827]">
                        {getMemberName(task.assigneeId)}
                      </strong>
                    </span>
                    <span>
                      Observateurs :{' '}
                      {task.observerIds.length > 0
                        ? task.observerIds.map(getMemberName).join(', ')
                        : 'Aucun'}
                    </span>
                  </div>
                </div>
                <select
                  aria-label={`Statut tâche ${task.title}`}
                  value={task.status}
                  onChange={(e) =>
                    void handleStatusChange(task.id, e.target.value as TaskStatus)
                  }
                  className={`${compactSelectClass} self-start sm:self-auto shrink-0`}
                >
                  <option value="À faire">À faire</option>
                  <option value="En cours">En cours</option>
                  <option value="Terminée">Terminée</option>
                </select>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>

      <SurfaceCard padded className="self-start">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-[#0E7C70]" />
            <h3 className="text-sm font-semibold text-[#101827]">
              Ajouter une tâche
            </h3>
          </div>

          <FormField label="Intitulé" required>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex. Préparer relance"
              className={inputBaseClass}
            />
          </FormField>

          <FormField label="Description">
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Priorité">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className={selectBaseClass}
              >
                <option value="Basse">Basse</option>
                <option value="Normale">Normale</option>
                <option value="Haute">Haute</option>
              </select>
            </FormField>
            <FormField label="Échéance">
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={`${inputBaseClass} font-mono text-xs`}
              />
            </FormField>
          </div>

          <FormField label="Responsable unique" required>
            <select
              required
              value={assigneeId}
              onChange={(e) => {
                const nextAssignee = e.target.value;
                setAssigneeId(nextAssignee);
                setObserverIds((prev) => prev.filter((id) => id !== nextAssignee));
              }}
              className={selectBaseClass}
            >
              {teamMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </FormField>

          <div>
            <span className="block text-xs font-medium text-[#101827] mb-1.5">
              Observateurs
            </span>
            <div className="space-y-1.5 rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-3">
              {teamMembers
                .filter((m) => m.id !== assigneeId)
                .map((m) => (
                  <label
                    key={m.id}
                    className="flex items-center gap-2 text-xs text-[#101827] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={observerIds.includes(m.id)}
                      onChange={() => toggleObserver(m.id)}
                      className="rounded border-[#E2E0D8] accent-[#0E7C70]"
                    />
                    <span>{m.name}</span>
                  </label>
                ))}
            </div>
          </div>

          {errorMsg && <AlertBanner tone="error">{errorMsg}</AlertBanner>}

          <Button type="submit" className="w-full">
            <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
            <span>Créer la tâche</span>
          </Button>
        </form>
      </SurfaceCard>
    </div>
  );
}

interface EntityPortalTabProps {
  scope: InteractionScope;
  entityId: string;
  entityLabel: string;
  currentUser: TeamMember;
  linkedContacts?: Contact[];
  portalAccounts: ClientPortalAccount[];
  portalMessagesByAccount: Record<string, PortalMessage[]>;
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
  onOpenClientPortal: (portalAccountId?: string) => void;
}

export function EntityPortalTab({
  scope,
  entityId,
  entityLabel,
  currentUser,
  linkedContacts = [],
  portalAccounts,
  portalMessagesByAccount,
  onUpdatePortalAccountStatus,
  onCreatePortalAccount,
  onSendEnterpriseMessage,
  onOpenClientPortal,
}: EntityPortalTabProps) {
  const isAdmin = currentUser.crmRole === 'Admin';
  const [selectedAccountId, setSelectedAccountId] = useState(
    portalAccounts[0]?.id ?? ''
  );
  const [selectedContactId, setSelectedContactId] = useState(
    linkedContacts[0]?.id ?? ''
  );
  const [messageInput, setMessageInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (portalAccounts.length === 0) {
      if (selectedAccountId !== '') setSelectedAccountId('');
      return;
    }
    if (!portalAccounts.some((a) => a.id === selectedAccountId)) {
      setSelectedAccountId(portalAccounts[0].id);
    }
  }, [portalAccounts, selectedAccountId]);

  useEffect(() => {
    if (linkedContacts.length === 0) {
      if (selectedContactId !== '') setSelectedContactId('');
      return;
    }
    if (!linkedContacts.some((c) => c.id === selectedContactId)) {
      setSelectedContactId(linkedContacts[0].id);
    }
  }, [linkedContacts, selectedContactId]);

  const activeAccount = portalAccounts.find((a) => a.id === selectedAccountId);
  const messages = activeAccount
    ? portalMessagesByAccount[activeAccount.id] ?? []
    : [];

  const handleStatusChange = async (
    accountId: string,
    status: PortalAccessStatus
  ) => {
    setErrorMsg(null);
    try {
      await onUpdatePortalAccountStatus(accountId, status);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de mettre à jour le statut portail.'
      );
    }
  };

  const handleCreateAccess = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (scope === 'B2B' && !selectedContactId) {
      setErrorMsg(
        'Veuillez associer au moins un contact à cette entreprise avant de créer un accès portail B2B.'
      );
      return;
    }
    try {
      await onCreatePortalAccount({
        scope,
        companyId: scope === 'B2B' ? entityId : undefined,
        contactId: scope === 'B2B' ? selectedContactId : undefined,
        individualId: scope === 'B2C' ? entityId : undefined,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de créer l’accès au portail client.'
      );
    }
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeAccount || !messageInput.trim()) return;
    setErrorMsg(null);
    try {
      await onSendEnterpriseMessage(activeAccount.id, messageInput.trim());
      setMessageInput('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de l’envoi du message.'
      );
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Portal Accounts & Validation */}
      <div className="lg:col-span-2 space-y-6">
        <SurfaceCard>
          <CardSectionHeader
            title={`Accès Portail Client — ${entityLabel}`}
            description="Le client n’accède à ses informations qu’après validation explicite par l’entreprise. Les notes internes ne sont jamais exposées dans le portail."
            action={
              activeAccount ? (
                <Button
                  variant="outline-accent"
                  size="sm"
                  onClick={() => onOpenClientPortal(activeAccount.id)}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Ouvrir ce portail client</span>
                </Button>
              ) : undefined
            }
          />

          {!isAdmin && (
            <div className="px-6 pt-4">
              <AlertBanner tone="info">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#0E7C70]" />
                  <span>
                    {isSupabaseConfigured
                      ? 'Accès restreint : votre rôle Utilisateur permet de consulter les accès et d’échanger avec le client, mais la validation d’accès est réservée aux Administrateurs CRM.'
                      : 'Permissions simulées : votre rôle Utilisateur permet de consulter les accès et d’échanger avec le client, mais la validation d’accès est réservée aux Administrateurs CRM.'}
                  </span>
                </span>
              </AlertBanner>
            </div>
          )}

          {errorMsg && (
            <div className="px-6 pt-4">
              <AlertBanner tone="error">{errorMsg}</AlertBanner>
            </div>
          )}

          {portalAccounts.length === 0 ? (
            <EmptyState
              title={`Aucun compte portail client configuré pour ${entityLabel}.`}
            />
          ) : (
            <div className="divide-y divide-[#E2E0D8]">
              {portalAccounts.map((acc) => (
                <div
                  key={acc.id}
                  onClick={() => setSelectedAccountId(acc.id)}
                  className={`flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between cursor-pointer transition-colors ${
                    activeAccount?.id === acc.id ? 'bg-[#FAF9F6]' : 'hover:bg-[#FAF9F6]/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#525D70]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#0E7C70]" />
                      <span
                        className={`font-semibold ${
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
                    <p className="mt-1 text-sm font-semibold text-[#101827] truncate">
                      {acc.displayName}
                    </p>
                    <p className="text-xs text-[#525D70] truncate">{acc.email}</p>
                  </div>

                  <div
                    className="flex items-center gap-2 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      aria-label={`Statut portail de ${acc.displayName}`}
                      value={acc.accessStatus}
                      disabled={!isAdmin}
                      onChange={(e) =>
                        void handleStatusChange(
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
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Create Portal Access Form (Admin only) */}
          {isAdmin && (
            <form
              onSubmit={handleCreateAccess}
              className="border-t border-[#E2E0D8] bg-[#FAF9F6] px-6 py-4 flex flex-wrap items-end gap-3"
            >
              {scope === 'B2B' ? (
                <div className="flex-1 min-w-[200px]">
                  <FormField label="Créer un accès pour un contact associé">
                    <select
                      value={selectedContactId}
                      onChange={(e) => setSelectedContactId(e.target.value)}
                      className={`${selectBaseClass} text-xs`}
                    >
                      {linkedContacts.length === 0 ? (
                        <option value="">Aucun contact associé à cette entreprise</option>
                      ) : (
                        linkedContacts.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.firstName} {c.lastName} ({c.email})
                          </option>
                        ))
                      )}
                    </select>
                  </FormField>
                </div>
              ) : (
                <p className="flex-1 text-xs text-[#525D70]">
                  Créer un accès portail B2C (statut initial : En attente de validation).
                </p>
              )}
              <Button
                type="submit"
                disabled={scope === 'B2B' && !selectedContactId}
              >
                Activer un accès portail
              </Button>
            </form>
          )}
        </SurfaceCard>
      </div>

      {/* Integrated Company -> Client Messaging */}
      <SurfaceCard padded className="space-y-4 self-start">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#0E7C70]" />
          <h3 className="text-sm font-semibold text-[#101827]">
            {isSupabaseConfigured ? 'Messagerie client' : 'Messagerie client (simulé)'}
          </h3>
        </div>

        {!activeAccount ? (
          <p className="text-xs text-[#525D70]">
            Créez d’abord un compte portail pour démarrer une discussion avec ce client.
          </p>
        ) : (
          <>
            <p className="text-xs text-[#525D70]">
              Destinataire :{' '}
              <strong className="text-[#101827]">{activeAccount.displayName}</strong>
            </p>
            <div className="max-h-72 overflow-y-auto space-y-2.5 rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-3 orvex-scroll">
              {messages.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#525D70]">
                  Aucun message échangé pour ce compte portail.
                </p>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg border p-2.5 text-xs ${
                      msg.senderType === 'Entreprise'
                        ? 'border-[#101827]/15 bg-white'
                        : 'border-[#32CDBB]/50 bg-[#32CDBB]/10'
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

            <form onSubmit={handleSend} className="space-y-2.5">
              <textarea
                rows={3}
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder="Écrire un message visible sur le portail client..."
                className={`${inputBaseClass} text-xs`}
              />
              <Button type="submit" className="w-full">
                <Send className="h-3.5 w-3.5 text-[#32CDBB]" />
                <span>Envoyer au client</span>
              </Button>
            </form>
          </>
        )}
      </SurfaceCard>
    </div>
  );
}
