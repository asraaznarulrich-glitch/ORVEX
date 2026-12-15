import { FormEvent, useEffect, useMemo, useState } from 'react';
import { MessageSquarePlus, Search } from 'lucide-react';
import {
  Company,
  Contact,
  ContactCompanyLink,
  CreateInteractionInput,
  CrmInteraction,
  Individual,
  InteractionChannel,
  InteractionScope,
  RecordEntityType,
} from '../types/crm';
import {
  AlertBanner,
  Button,
  EmptyState,
  FormField,
  PageHeader,
  SegmentedControl,
  SurfaceCard,
  inputBaseClass,
  selectBaseClass,
} from './ui/DesignSystem';

interface InteractionsViewProps {
  organizationId: string;
  interactions: CrmInteraction[];
  companies: Company[];
  contacts: Contact[];
  individuals: Individual[];
  links: ContactCompanyLink[];
  onOpenRecord: (
    entityType: RecordEntityType,
    entityId: string,
    label: string,
    sublabel: string
  ) => void;
  onCreateInteraction: (input: CreateInteractionInput) => Promise<void>;
}

export function InteractionsView({
  organizationId,
  interactions,
  companies,
  contacts,
  individuals,
  links,
  onOpenRecord,
  onCreateInteraction,
}: InteractionsViewProps) {
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'Tous' | InteractionScope>('Tous');

  // Strict B2B / B2C creation form state
  const [formScope, setFormScope] = useState<InteractionScope>('B2B');
  const [companyId, setCompanyId] = useState(companies[0]?.id ?? '');
  const [contactId, setContactId] = useState(() => {
    const firstComp = companies[0]?.id;
    return links.find((l) => l.companyId === firstComp)?.contactId ?? '';
  });
  const [individualId, setIndividualId] = useState(individuals[0]?.id ?? '');
  const [channel, setChannel] = useState<InteractionChannel>('Email');
  const [subject, setSubject] = useState('');
  const [summary, setSummary] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Synchronise les sélections lorsque l'organisation change
  useEffect(() => {
    const nextComp = companies.some((c) => c.id === companyId)
      ? companyId
      : (companies[0]?.id ?? '');
    setCompanyId(nextComp);

    const validContact = links.some(
      (l) => l.companyId === nextComp && l.contactId === contactId
    );
    if (!validContact) {
      setContactId(links.find((l) => l.companyId === nextComp)?.contactId ?? '');
    }

    const nextInd = individuals.some((i) => i.id === individualId)
      ? individualId
      : (individuals[0]?.id ?? '');
    setIndividualId(nextInd);
  }, [organizationId, companies, links, individuals, companyId, contactId, individualId]);

  useEffect(() => {
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [organizationId]);

  const associatedContactsForSelectedCompany = useMemo(() => {
    const contactIds = links
      .filter((l) => l.companyId === companyId)
      .map((l) => l.contactId);
    return contacts.filter((c) => contactIds.includes(c.id));
  }, [links, companyId, contacts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return interactions.filter((item) => {
      const matchesScope = scopeFilter === 'Tous' || item.scope === scopeFilter;
      const matchesSearch =
        !q ||
        item.subject.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q);
      return matchesScope && matchesSearch;
    });
  }, [interactions, scopeFilter, search]);

  const getCompanyName = (id: string) =>
    companies.find((c) => c.id === id)?.name ?? 'Entreprise';
  const getContactName = (id: string) => {
    const c = contacts.find((item) => item.id === id);
    return c ? `${c.firstName} ${c.lastName}` : 'Contact';
  };
  const getIndividualName = (id: string) => {
    const ind = individuals.find((item) => item.id === id);
    return ind ? `${ind.firstName} ${ind.lastName}` : 'Particulier';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      if (formScope === 'B2B') {
        await onCreateInteraction({
          organizationId,
          scope: 'B2B',
          companyId,
          contactId,
          channel,
          subject: subject.trim(),
          summary: summary.trim(),
          occurredAt: new Date().toISOString().slice(0, 10),
          authorName: 'Équipe ORVEX',
        });
        setSuccessMsg('Interaction B2B enregistrée (entreprise + contact associé).');
      } else {
        await onCreateInteraction({
          organizationId,
          scope: 'B2C',
          individualId,
          channel,
          subject: subject.trim(),
          summary: summary.trim(),
          occurredAt: new Date().toISOString().slice(0, 10),
          authorName: 'Équipe ORVEX',
        });
        setSuccessMsg('Interaction B2C enregistrée (particulier seul).');
      }
      setSubject('');
      setSummary('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la validation de l’interaction.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Historique des interactions"
        description="Journal complet respectant la règle stricte : B2B (entreprise + contact associé obligatoires) et B2C (particulier seul)."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2 cols: Filterable log */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525D70]"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher objet ou résumé..."
                className={`${inputBaseClass} pl-9`}
              />
            </div>

            <SegmentedControl
              ariaLabel="Filtrer par périmètre B2B ou B2C"
              value={scopeFilter}
              options={[
                { value: 'Tous', label: 'Tous' },
                { value: 'B2B', label: 'B2B' },
                { value: 'B2C', label: 'B2C' },
              ]}
              onChange={setScopeFilter}
            />
          </div>

          <SurfaceCard>
            {filtered.length === 0 ? (
              <EmptyState title="Aucune interaction ne correspond à ces critères." />
            ) : (
              <div className="divide-y divide-[#E2E0D8]">
                {filtered.map((item) => (
                  <article key={item.id} className="px-6 py-4 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#0E7C70]">
                          {item.scope}
                        </span>
                        <span aria-hidden="true" className="text-[#A9B1BE]">
                          ·
                        </span>
                        <h2 className="text-sm font-semibold text-[#101827]">
                          {item.subject}
                        </h2>
                      </div>
                      <span className="font-mono text-xs text-[#525D70] tabular-nums">
                        {item.channel} · {item.occurredAt}
                      </span>
                    </div>

                    <p className="text-sm text-[#525D70]">{item.summary}</p>

                    <div className="pt-1 text-xs text-[#525D70]">
                      {item.scope === 'B2B' ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>Entreprise :</span>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenRecord(
                                'company',
                                item.companyId,
                                getCompanyName(item.companyId),
                                'Entreprise'
                              )
                            }
                            className="font-medium text-[#101827] hover:text-[#0E7C70] hover:underline"
                          >
                            {getCompanyName(item.companyId)}
                          </button>
                          <span aria-hidden="true">+</span>
                          <span>Contact :</span>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenRecord(
                                'contact',
                                item.contactId,
                                getContactName(item.contactId),
                                'Contact'
                              )
                            }
                            className="font-medium text-[#0E7C70] hover:underline"
                          >
                            {getContactName(item.contactId)}
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span>Particulier seul :</span>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenRecord(
                                'individual',
                                item.individualId,
                                getIndividualName(item.individualId),
                                'Particulier'
                              )
                            }
                            className="font-medium text-[#101827] hover:text-[#0E7C70] hover:underline"
                          >
                            {getIndividualName(item.individualId)}
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>

        {/* Right col: Strict B2B / B2C creation form */}
        <SurfaceCard padded className="self-start">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="h-4 w-4 text-[#0E7C70]" />
              <h2 className="text-sm font-semibold text-[#101827]">
                Nouvelle interaction
              </h2>
            </div>

            <div
              role="group"
              aria-label="Type d’interaction B2B ou B2C"
              className="grid grid-cols-2 gap-1 rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-1"
            >
              <button
                type="button"
                onClick={() => {
                  setFormScope('B2B');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`rounded-md py-1.5 px-2 text-xs font-medium transition-colors whitespace-nowrap truncate ${
                  formScope === 'B2B'
                    ? 'bg-[#101827] text-white'
                    : 'text-[#525D70] hover:text-[#101827]'
                }`}
              >
                B2B (Ent. + Contact)
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormScope('B2C');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`rounded-md py-1.5 px-2 text-xs font-medium transition-colors whitespace-nowrap truncate ${
                  formScope === 'B2C'
                    ? 'bg-[#101827] text-white'
                    : 'text-[#525D70] hover:text-[#101827]'
                }`}
              >
                B2C (Particulier)
              </button>
            </div>

            {formScope === 'B2B' ? (
              <>
                <FormField label="Entreprise obligatoire" required>
                  <select
                    value={companyId}
                    onChange={(e) => {
                      const nextComp = e.target.value;
                      setCompanyId(nextComp);
                      const nextLinked =
                        links.find((l) => l.companyId === nextComp)?.contactId ?? '';
                      setContactId(nextLinked);
                      setErrorMsg(null);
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

                <FormField label="Contact associé à cette entreprise" required>
                  <select
                    value={contactId}
                    onChange={(e) => {
                      setContactId(e.target.value);
                      setErrorMsg(null);
                    }}
                    className={selectBaseClass}
                  >
                    {associatedContactsForSelectedCompany.length === 0 ? (
                      <option value="">
                        Aucun contact associé à cette entreprise
                      </option>
                    ) : (
                      associatedContactsForSelectedCompany.map((c) => {
                        const lnk = links.find(
                          (l) => l.companyId === companyId && l.contactId === c.id
                        );
                        return (
                          <option key={c.id} value={c.id}>
                            {c.firstName} {c.lastName}
                            {lnk ? ` — ${lnk.role}` : ''}
                          </option>
                        );
                      })
                    )}
                  </select>
                </FormField>
              </>
            ) : (
              <FormField label="Particulier obligatoire (seul)" required>
                <select
                  value={individualId}
                  onChange={(e) => {
                    setIndividualId(e.target.value);
                    setErrorMsg(null);
                  }}
                  className={selectBaseClass}
                >
                  {individuals.map((ind) => (
                    <option key={ind.id} value={ind.id}>
                      {ind.firstName} {ind.lastName}
                    </option>
                  ))}
                </select>
              </FormField>
            )}

            <FormField label="Canal">
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as InteractionChannel)}
                className={selectBaseClass}
              >
                <option value="Email">Email</option>
                <option value="Téléphone">Téléphone</option>
                <option value="Réunion">Réunion</option>
                <option value="Note interne">Note interne</option>
              </select>
            </FormField>

            <FormField label="Objet" required>
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ex. Suivi de proposition"
                className={inputBaseClass}
              />
            </FormField>

            <FormField label="Résumé" required>
              <textarea
                required
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Compte rendu de l'échange..."
                className={inputBaseClass}
              />
            </FormField>

            {errorMsg && <AlertBanner tone="error">{errorMsg}</AlertBanner>}
            {successMsg && <AlertBanner tone="success">{successMsg}</AlertBanner>}

            <Button type="submit" variant="primary" className="w-full">
              Enregistrer l’interaction
            </Button>
          </form>
        </SurfaceCard>
      </div>
    </div>
  );
}
