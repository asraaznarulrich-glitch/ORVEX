import { FormEvent, useMemo, useState } from 'react';
import { ArrowRight, FileText, Plus } from 'lucide-react';
import { PIPELINE_STAGES } from '../services/dashboardMetrics';
import {
  Company,
  Contact,
  ContactCompanyLink,
  CreateLeadInput,
  CreateOpportunityInput,
  Individual,
  InteractionScope,
  Lead,
  LeadStatus,
  Opportunity,
  OpportunityStage,
  RecordEntityType,
  TeamMember,
} from '../types/crm';
import {
  AlertBanner,
  Button,
  EmptyState,
  FormField,
  ModalDialog,
  PageHeader,
  SegmentedControl,
  SurfaceCard,
  compactSelectClass,
  inputBaseClass,
  selectBaseClass,
} from './ui/DesignSystem';

interface PipelineViewProps {
  organizationId: string;
  leads: Lead[];
  opportunities: Opportunity[];
  companies: Company[];
  contacts: Contact[];
  individuals: Individual[];
  links: ContactCompanyLink[];
  teamMembers: TeamMember[];
  onOpenRecord: (
    entityType: RecordEntityType,
    entityId: string,
    label: string,
    sublabel: string
  ) => void;
  onCreateLead: (input: CreateLeadInput) => Promise<void>;
  onUpdateLeadStatus: (leadId: string, status: LeadStatus) => Promise<void>;
  onConvertLead: (leadId: string) => Promise<void>;
  onCreateOpportunity: (input: CreateOpportunityInput) => Promise<void>;
  onUpdateOpportunityStage: (
    opportunityId: string,
    stage: OpportunityStage
  ) => Promise<void>;
  onCreateQuoteFromOpportunity?: (opportunityId: string) => Promise<void>;
}

export function PipelineView({
  organizationId,
  leads,
  opportunities,
  companies,
  contacts,
  individuals,
  links,
  teamMembers,
  onOpenRecord,
  onCreateLead,
  onUpdateLeadStatus,
  onConvertLead,
  onCreateOpportunity,
  onUpdateOpportunityStage,
  onCreateQuoteFromOpportunity,
}: PipelineViewProps) {
  const [activeSubView, setActiveSubView] = useState<'pipeline' | 'leads'>('pipeline');
  const [segmentFilter, setSegmentFilter] = useState<'Tous' | InteractionScope>('Tous');
  const [modalMode, setModalMode] = useState<'lead' | 'opportunity' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Shared form fields for Lead / Opportunity creation
  const [title, setTitle] = useState('');
  const [segment, setSegment] = useState<InteractionScope>('B2B');
  const [amountEur, setAmountEur] = useState('15000');
  const [source, setSource] = useState('Site web');
  const [stage, setStage] = useState<OpportunityStage>('Découverte');
  const [companyId, setCompanyId] = useState(companies[0]?.id ?? '');
  const [contactId, setContactId] = useState('');
  const [individualId, setIndividualId] = useState(individuals[0]?.id ?? '');
  const [ownerId, setOwnerId] = useState(teamMembers[0]?.id ?? '');
  const [notes, setNotes] = useState('');

  const companyLinkedContacts = useMemo(() => {
    const linkedIds = links
      .filter((l) => l.companyId === companyId)
      .map((l) => l.contactId);
    return contacts.filter((c) => linkedIds.includes(c.id));
  }, [links, companyId, contacts]);

  const filteredOpportunities = useMemo(() => {
    return opportunities.filter(
      (o) => segmentFilter === 'Tous' || o.segment === segmentFilter
    );
  }, [opportunities, segmentFilter]);

  const filteredLeads = useMemo(() => {
    return leads.filter(
      (l) => segmentFilter === 'Tous' || l.segment === segmentFilter
    );
  }, [leads, segmentFilter]);

  const formatEur = (val: number) =>
    new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(val);

  const getCompanyName = (id?: string) =>
    companies.find((c) => c.id === id)?.name ?? 'Entreprise';
  const getContactName = (id?: string) => {
    const c = contacts.find((item) => item.id === id);
    return c ? `${c.firstName} ${c.lastName}` : '';
  };
  const getIndividualName = (id?: string) => {
    const ind = individuals.find((item) => item.id === id);
    return ind ? `${ind.firstName} ${ind.lastName}` : 'Particulier';
  };
  const getOwnerName = (id: string) =>
    teamMembers.find((m) => m.id === id)?.name ?? 'Équipe';

  const openModal = (mode: 'lead' | 'opportunity') => {
    setFormError(null);
    setTitle('');
    setSegment('B2B');
    setAmountEur('15000');
    setSource('Site web');
    setStage('Découverte');
    setNotes('');
    const defaultComp = companies[0]?.id ?? '';
    setCompanyId(defaultComp);
    const firstLinked = links.find((l) => l.companyId === defaultComp)?.contactId ?? '';
    setContactId(firstLinked);
    setIndividualId(individuals[0]?.id ?? '');
    setOwnerId(teamMembers[0]?.id ?? '');
    setModalMode(mode);
  };

  const handleConvert = async (leadId: string) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await onConvertLead(leadId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erreur lors de la conversion du prospect.'
      );
    }
  };

  const handleCreateQuote = async (opportunityId: string, oppTitle: string) => {
    if (!onCreateQuoteFromOpportunity) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await onCreateQuoteFromOpportunity(opportunityId);
      setActionSuccess(
        `Devis brouillon créé dans Ventes & Facturation pour « ${oppTitle} ».`
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erreur lors de la création du devis.'
      );
    }
  };

  const handleSubmitModal = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      if (!title.trim()) {
        setFormError('L’intitulé est obligatoire.');
        return;
      }
      const numericAmount = Math.max(0, Number(amountEur) || 0);
      if (segment === 'B2B' && !companyId) {
        setFormError('Veuillez sélectionner une entreprise pour le périmètre B2B.');
        return;
      }
      if (segment === 'B2C' && !individualId) {
        setFormError('Veuillez sélectionner un particulier pour le périmètre B2C.');
        return;
      }

      if (modalMode === 'lead') {
        await onCreateLead({
          organizationId,
          title: title.trim(),
          source: source.trim() || 'Direct',
          segment,
          estimatedValueEur: numericAmount,
          status: 'Nouveau',
          companyId: segment === 'B2B' ? companyId : undefined,
          contactId: segment === 'B2B' && contactId ? contactId : undefined,
          individualId: segment === 'B2C' ? individualId : undefined,
          ownerId: ownerId || teamMembers[0]?.id || '',
          notes: notes.trim(),
        });
      } else if (modalMode === 'opportunity') {
        await onCreateOpportunity({
          organizationId,
          title: title.trim(),
          stage,
          amountEur: numericAmount,
          probabilityPct: stage === 'Gagnée' ? 100 : stage === 'Perdue' ? 0 : 40,
          expectedCloseDate: new Date(Date.now() + 30 * 86400000)
            .toISOString()
            .slice(0, 10),
          segment,
          companyId: segment === 'B2B' ? companyId : undefined,
          contactId: segment === 'B2B' && contactId ? contactId : undefined,
          individualId: segment === 'B2C' ? individualId : undefined,
          ownerId: ownerId || teamMembers[0]?.id || '',
          notes: notes.trim(),
        });
      }
      setModalMode(null);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Prospects & Pipeline commercial"
        description="Qualification des prospects entrants et progression des opportunités par étapes."
        actions={
          <>
            <Button variant="secondary" onClick={() => openModal('lead')}>
              <Plus className="h-3.5 w-3.5 text-[#0E7C70]" />
              <span>Nouveau prospect</span>
            </Button>
            <Button variant="primary" onClick={() => openModal('opportunity')}>
              <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
              <span>Nouvelle opportunité</span>
            </Button>
          </>
        }
      />

      {/* Sub-view & Segment filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl
          ariaLabel="Basculer entre pipeline et prospects"
          value={activeSubView}
          options={[
            {
              value: 'pipeline',
              label: `Pipeline par étapes (${filteredOpportunities.length})`,
            },
            {
              value: 'leads',
              label: `Prospects (${filteredLeads.length})`,
            },
          ]}
          onChange={setActiveSubView}
        />

        <SegmentedControl
          ariaLabel="Filtrer par segment B2B ou B2C"
          value={segmentFilter}
          options={[
            { value: 'Tous', label: 'Tous' },
            { value: 'B2B', label: 'B2B' },
            { value: 'B2C', label: 'B2C' },
          ]}
          onChange={setSegmentFilter}
        />
      </div>

      {actionError && <AlertBanner tone="error">{actionError}</AlertBanner>}
      {actionSuccess && <AlertBanner tone="success">{actionSuccess}</AlertBanner>}

      {/* Stage-based Pipeline Board (vertical stack on mobile, 2 cols on tablet, 6-col kanban on desktop) */}
      {activeSubView === 'pipeline' && (
        <div className="overflow-x-auto pb-2 orvex-scroll">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-4 min-w-0 xl:min-w-[1080px]">
            {PIPELINE_STAGES.map((stageName) => {
              const stageItems = filteredOpportunities.filter(
                (o) => o.stage === stageName
              );
              const stageTotal = stageItems.reduce((sum, o) => sum + o.amountEur, 0);

              return (
                <section
                  key={stageName}
                  className="flex flex-col rounded-xl border border-[#E2E0D8] bg-[#FAF9F6]"
                >
                  <div className="border-b border-[#E2E0D8] bg-white rounded-t-xl px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xs font-semibold text-[#101827] whitespace-nowrap">
                        {stageName}
                      </h2>
                      <span className="font-mono text-xs text-[#525D70] tabular-nums">
                        {stageItems.length}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-xs font-medium text-[#0E7C70] tabular-nums">
                      {formatEur(stageTotal)}
                    </p>
                  </div>

                  <div className="flex-1 p-3 space-y-3">
                    {stageItems.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[#525D70]">
                        Aucune opportunité
                      </p>
                    ) : (
                      stageItems.map((opp) => (
                        <article
                          key={opp.id}
                          className="rounded-lg border border-[#E2E0D8] bg-white p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[#525D70]">
                            <span className="font-mono font-semibold text-[#0E7C70]">
                              {opp.segment}
                            </span>
                            <span className="font-mono tabular-nums">
                              {opp.probabilityPct}%
                            </span>
                          </div>

                          <h3 className="text-xs font-semibold leading-snug text-[#101827]">
                            {opp.title}
                          </h3>

                          <p className="font-mono text-sm font-semibold text-[#101827] tabular-nums">
                            {formatEur(opp.amountEur)}
                          </p>

                          <div className="text-[11px] text-[#525D70] space-y-0.5">
                            {opp.segment === 'B2B' && opp.companyId ? (
                              <div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenRecord(
                                      'company',
                                      opp.companyId!,
                                      getCompanyName(opp.companyId),
                                      'Entreprise'
                                    )
                                  }
                                  className="font-medium text-[#101827] hover:text-[#0E7C70] hover:underline text-left"
                                >
                                  {getCompanyName(opp.companyId)}
                                </button>
                                {opp.contactId && (
                                  <div className="truncate">
                                    Contact : {getContactName(opp.contactId)}
                                  </div>
                                )}
                              </div>
                            ) : opp.individualId ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenRecord(
                                    'individual',
                                    opp.individualId!,
                                    getIndividualName(opp.individualId),
                                    'Particulier'
                                  )
                                }
                                className="font-medium text-[#101827] hover:text-[#0E7C70] hover:underline text-left"
                              >
                                {getIndividualName(opp.individualId)}
                              </button>
                            ) : null}
                            <div className="text-[#525D70]">
                              Resp. : {getOwnerName(opp.ownerId)}
                            </div>
                          </div>

                          <div className="border-t border-[#E2E0D8] pt-2 space-y-2">
                            <label className="sr-only" htmlFor={`stage-${opp.id}`}>
                              Étape de {opp.title}
                            </label>
                            <select
                              id={`stage-${opp.id}`}
                              value={opp.stage}
                              onChange={(e) =>
                                onUpdateOpportunityStage(
                                  opp.id,
                                  e.target.value as OpportunityStage
                                )
                              }
                              className="w-full rounded-md border border-[#E2E0D8] bg-[#FAF9F6] px-2 py-1 text-[11px] font-medium text-[#101827] outline-none focus-visible:border-[#0E7C70]"
                            >
                              {PIPELINE_STAGES.map((st) => (
                                <option key={st} value={st}>
                                  Étape : {st}
                                </option>
                              ))}
                            </select>
                            {onCreateQuoteFromOpportunity && (
                              <Button
                                variant="outline-accent"
                                size="sm"
                                onClick={() => void handleCreateQuote(opp.id, opp.title)}
                                className="w-full justify-center"
                              >
                                <FileText className="h-3 w-3" />
                                <span>Créer un devis</span>
                              </Button>
                            )}
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* Prospects / Leads Table */}
      {activeSubView === 'leads' && (
        <SurfaceCard>
          {filteredLeads.length === 0 ? (
            <EmptyState title="Aucun prospect enregistré pour ce filtre." />
          ) : (
            <div className="overflow-x-auto orvex-scroll">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E0D8] bg-[#FAF9F6] text-[12px] font-medium text-[#525D70]">
                    <th className="py-2.5 pl-5 pr-4">Prospect</th>
                    <th className="py-2.5 px-4">Périmètre &amp; Tiers</th>
                    <th className="py-2.5 px-4">Source</th>
                    <th className="py-2.5 px-4">Statut</th>
                    <th className="py-2.5 px-4 text-right">Valeur estimée</th>
                    <th className="py-2.5 pl-4 pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0D8] text-sm">
                  {filteredLeads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-[#FAF9F6] transition-colors">
                      <td className="py-3.5 pl-5 pr-4">
                        <div className="font-semibold text-[#101827]">{lead.title}</div>
                        <div className="text-xs text-[#525D70]">
                          Responsable : {getOwnerName(lead.ownerId)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <span className="font-mono font-semibold text-[#0E7C70]">
                          {lead.segment}
                        </span>{' '}
                        <span aria-hidden="true">·</span>{' '}
                        {lead.segment === 'B2B' && lead.companyId ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenRecord(
                                'company',
                                lead.companyId!,
                                getCompanyName(lead.companyId),
                                'Entreprise'
                              )
                            }
                            className="font-medium text-[#101827] hover:text-[#0E7C70] hover:underline"
                          >
                            {getCompanyName(lead.companyId)}
                          </button>
                        ) : lead.individualId ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenRecord(
                                'individual',
                                lead.individualId!,
                                getIndividualName(lead.individualId),
                                'Particulier'
                              )
                            }
                            className="font-medium text-[#101827] hover:text-[#0E7C70] hover:underline"
                          >
                            {getIndividualName(lead.individualId)}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#525D70] whitespace-nowrap">
                        {lead.source}
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          aria-label={`Statut du prospect ${lead.title}`}
                          value={lead.status}
                          onChange={(e) =>
                            onUpdateLeadStatus(lead.id, e.target.value as LeadStatus)
                          }
                          className={compactSelectClass}
                        >
                          <option value="Nouveau">Nouveau</option>
                          <option value="Contacté">Contacté</option>
                          <option value="Qualifié">Qualifié</option>
                          <option value="Disqualifié">Disqualifié</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-medium text-[#101827] tabular-nums whitespace-nowrap">
                        {formatEur(lead.estimatedValueEur)}
                      </td>
                      <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                        <Button
                          variant="outline-accent"
                          size="sm"
                          onClick={() => handleConvert(lead.id)}
                        >
                          <span>Convertir en opportunité</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SurfaceCard>
      )}

      {/* Creation Modal */}
      <ModalDialog
        open={modalMode !== null}
        title={
          modalMode === 'lead'
            ? 'Nouveau prospect'
            : 'Nouvelle opportunité pipeline'
        }
        onClose={() => setModalMode(null)}
      >
        <form onSubmit={handleSubmitModal} className="space-y-4">
          <FormField label="Intitulé" required>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex. Extension système de supervision"
              className={inputBaseClass}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Périmètre">
              <select
                value={segment}
                onChange={(e) => setSegment(e.target.value as InteractionScope)}
                className={selectBaseClass}
              >
                <option value="B2B">B2B (Entreprise)</option>
                <option value="B2C">B2C (Particulier)</option>
              </select>
            </FormField>
            <FormField label="Montant estimé (€)">
              <input
                type="number"
                min="0"
                value={amountEur}
                onChange={(e) => setAmountEur(e.target.value)}
                className={`${inputBaseClass} font-mono`}
              />
            </FormField>
          </div>

          {segment === 'B2B' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Entreprise" required>
                <select
                  value={companyId}
                  onChange={(e) => {
                    const nextComp = e.target.value;
                    setCompanyId(nextComp);
                    const firstContact =
                      links.find((l) => l.companyId === nextComp)?.contactId ?? '';
                    setContactId(firstContact);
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
                  value={contactId}
                  onChange={(e) => setContactId(e.target.value)}
                  className={selectBaseClass}
                >
                  <option value="">Aucun pour l’instant</option>
                  {companyLinkedContacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.firstName} {c.lastName}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
          ) : (
            <FormField label="Particulier" required>
              <select
                value={individualId}
                onChange={(e) => setIndividualId(e.target.value)}
                className={selectBaseClass}
              >
                {individuals.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.firstName} {i.lastName}
                  </option>
                ))}
              </select>
            </FormField>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {modalMode === 'lead' ? (
              <FormField label="Source">
                <input
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className={inputBaseClass}
                />
              </FormField>
            ) : (
              <FormField label="Étape initiale">
                <select
                  value={stage}
                  onChange={(e) => setStage(e.target.value as OpportunityStage)}
                  className={selectBaseClass}
                >
                  {PIPELINE_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </FormField>
            )}

            <FormField label="Responsable">
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className={selectBaseClass}
              >
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField label="Notes internes">
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>

          {formError && <AlertBanner tone="error">{formError}</AlertBanner>}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E2E0D8] pt-4">
            <Button variant="secondary" onClick={() => setModalMode(null)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary">
              Enregistrer
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
