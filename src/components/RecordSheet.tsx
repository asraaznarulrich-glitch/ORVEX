import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Link2,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Company,
  Contact,
  ContactCompanyLink,
  CreateContactCompanyLinkInput,
  CreateInteractionInput,
  CrmInteraction,
  Individual,
  InteractionChannel,
  OpenRecordTab,
  RecordEntityType,
} from '../types/crm';

interface RecordSheetProps {
  tab: OpenRecordTab;
  organizationId: string;
  companies: Company[];
  individuals: Individual[];
  contacts: Contact[];
  links: ContactCompanyLink[];
  interactions: CrmInteraction[];
  onBackToList: () => void;
  onOpenRecord: (
    entityType: RecordEntityType,
    entityId: string,
    label: string,
    sublabel: string
  ) => void;
  onLinkContactToCompany: (input: CreateContactCompanyLinkInput) => Promise<void>;
  onRemoveLink: (linkId: string) => Promise<void>;
  onCreateInteraction: (input: CreateInteractionInput) => Promise<void>;
}

type CompanySubTab = 'overview' | 'contacts' | 'interactions';
type IndividualSubTab = 'overview' | 'interactions';
type ContactSubTab = 'overview' | 'companies' | 'interactions';

export function RecordSheet({
  tab,
  organizationId,
  companies,
  individuals,
  contacts,
  links,
  interactions,
  onBackToList,
  onOpenRecord,
  onLinkContactToCompany,
  onRemoveLink,
  onCreateInteraction,
}: RecordSheetProps) {
  const [companySubTab, setCompanySubTab] = useState<CompanySubTab>('overview');
  const [individualSubTab, setIndividualSubTab] = useState<IndividualSubTab>('overview');
  const [contactSubTab, setContactSubTab] = useState<ContactSubTab>('overview');

  // Reset sub-tab when switching between different record tabs
  useEffect(() => {
    setCompanySubTab('overview');
    setIndividualSubTab('overview');
    setContactSubTab('overview');
  }, [tab.key]);

  if (tab.entityType === 'company') {
    const company = companies.find((c) => c.id === tab.entityId);
    if (!company) {
      return <MissingRecordState onBack={onBackToList} />;
    }
    return (
      <CompanyRecordView
        company={company}
        organizationId={organizationId}
        allContacts={contacts}
        links={links}
        interactions={interactions}
        subTab={companySubTab}
        onSelectSubTab={setCompanySubTab}
        onBackToList={onBackToList}
        onOpenRecord={onOpenRecord}
        onLinkContactToCompany={onLinkContactToCompany}
        onRemoveLink={onRemoveLink}
        onCreateInteraction={onCreateInteraction}
      />
    );
  }

  if (tab.entityType === 'individual') {
    const individual = individuals.find((i) => i.id === tab.entityId);
    if (!individual) {
      return <MissingRecordState onBack={onBackToList} />;
    }
    return (
      <IndividualRecordView
        individual={individual}
        organizationId={organizationId}
        interactions={interactions}
        subTab={individualSubTab}
        onSelectSubTab={setIndividualSubTab}
        onBackToList={onBackToList}
        onCreateInteraction={onCreateInteraction}
      />
    );
  }

  const contact = contacts.find((c) => c.id === tab.entityId);
  if (!contact) {
    return <MissingRecordState onBack={onBackToList} />;
  }
  return (
    <ContactRecordView
      contact={contact}
      organizationId={organizationId}
      allCompanies={companies}
      links={links}
      interactions={interactions}
      subTab={contactSubTab}
      onSelectSubTab={setContactSubTab}
      onBackToList={onBackToList}
      onOpenRecord={onOpenRecord}
      onLinkContactToCompany={onLinkContactToCompany}
      onRemoveLink={onRemoveLink}
    />
  );
}

function MissingRecordState({ onBack }: { onBack: () => void }) {
  return (
    <div className="rounded-xl border border-[#E2E0D8] bg-white p-8 text-center">
      <p className="text-sm font-medium text-[#101827]">
        Cette fiche n’est plus disponible dans l’organisation active.
      </p>
      <button
        type="button"
        onClick={onBack}
        className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#E2E0D8] px-3 py-1.5 text-xs font-medium text-[#101827] hover:bg-[#F4F3EF]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Retour à la liste
      </button>
    </div>
  );
}

/* ============================================================================
 * 1. FICHE ENTREPRISE (ONGLETS : APERÇU / CONTACTS ASSOCIÉS / INTERACTIONS B2B)
 * ========================================================================== */

interface CompanyRecordViewProps {
  company: Company;
  organizationId: string;
  allContacts: Contact[];
  links: ContactCompanyLink[];
  interactions: CrmInteraction[];
  subTab: CompanySubTab;
  onSelectSubTab: (tab: CompanySubTab) => void;
  onBackToList: () => void;
  onOpenRecord: RecordSheetProps['onOpenRecord'];
  onLinkContactToCompany: RecordSheetProps['onLinkContactToCompany'];
  onRemoveLink: RecordSheetProps['onRemoveLink'];
  onCreateInteraction: RecordSheetProps['onCreateInteraction'];
}

function CompanyRecordView({
  company,
  organizationId,
  allContacts,
  links,
  interactions,
  subTab,
  onSelectSubTab,
  onBackToList,
  onOpenRecord,
  onLinkContactToCompany,
  onRemoveLink,
  onCreateInteraction,
}: CompanyRecordViewProps) {
  const companyLinks = links.filter((l) => l.companyId === company.id);
  const linkedContacts = companyLinks
    .map((link) => {
      const contact = allContacts.find((c) => c.id === link.contactId);
      return contact ? { link, contact } : null;
    })
    .filter((item): item is { link: ContactCompanyLink; contact: Contact } => item !== null);

  const availableContacts = allContacts.filter(
    (c) => !companyLinks.some((l) => l.contactId === c.id)
  );

  const companyInteractions = interactions.filter(
    (i) => i.scope === 'B2B' && i.companyId === company.id
  );

  // Link contact form
  const [selectedContactId, setSelectedContactId] = useState(availableContacts[0]?.id ?? '');
  const [roleInput, setRoleInput] = useState('');
  const [deptInput, setDeptInput] = useState('');
  const [isPrimaryInput, setIsPrimaryInput] = useState(false);

  // Interaction B2B form
  const [b2bContactId, setB2bContactId] = useState(linkedContacts[0]?.contact.id ?? '');
  const [b2bChannel, setB2bChannel] = useState<InteractionChannel>('Email');
  const [b2bSubject, setB2bSubject] = useState('');
  const [b2bSummary, setB2bSummary] = useState('');
  const [b2bError, setB2bError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedContactId(availableContacts[0]?.id ?? '');
  }, [company.id, availableContacts.length]);

  useEffect(() => {
    if (!linkedContacts.some((lc) => lc.contact.id === b2bContactId)) {
      setB2bContactId(linkedContacts[0]?.contact.id ?? '');
    }
  }, [company.id, linkedContacts.length]);

  const handleAddContactLink = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedContactId || !roleInput.trim()) return;
    await onLinkContactToCompany({
      organizationId,
      companyId: company.id,
      contactId: selectedContactId,
      role: roleInput.trim(),
      department: deptInput.trim() || 'Général',
      isPrimary: isPrimaryInput,
    });
    setRoleInput('');
    setDeptInput('');
    setIsPrimaryInput(false);
  };

  const handleAddB2BInteraction = async (e: FormEvent) => {
    e.preventDefault();
    setB2bError(null);
    if (!b2bContactId) {
      setB2bError(
        'Règle B2B : vous devez sélectionner un contact associé à cette entreprise.'
      );
      return;
    }
    await onCreateInteraction({
      organizationId,
      scope: 'B2B',
      companyId: company.id,
      contactId: b2bContactId,
      channel: b2bChannel,
      subject: b2bSubject.trim(),
      summary: b2bSummary.trim(),
      occurredAt: new Date().toISOString().slice(0, 10),
      authorName: 'Équipe ORVEX',
    });
    setB2bSubject('');
    setB2bSummary('');
  };

  const formatRevenue = (amount: number) =>
    new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(amount);

  return (
    <div className="space-y-6">
      {/* Record Header */}
      <div className="rounded-xl border border-[#E2E0D8] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={onBackToList}
              className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#525D70] hover:text-[#101827] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Retour à la liste
            </button>
            <div className="flex items-center gap-2.5 text-xs text-[#0E7C70] font-medium">
              <Building2 className="h-4 w-4" />
              <span>Fiche Entreprise (B2B)</span>
              <span aria-hidden="true">·</span>
              <span>{company.status}</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#101827]">
              {company.name}
            </h1>
            <p className="mt-1 text-sm text-[#525D70]">
              {company.legalName} <span aria-hidden="true">·</span> {company.industry}{' '}
              <span aria-hidden="true">·</span> {company.city}
            </p>
          </div>

          <div className="text-left sm:text-right space-y-1 font-mono text-xs text-[#525D70] tabular-nums">
            <div>SIRET : {company.siret}</div>
            <div>Effectif : {company.employeeCount} pers.</div>
            <div>CA annuel : {formatRevenue(company.annualRevenueEur)}</div>
          </div>
        </div>

        {/* Internal sheet tabs */}
        <div
          role="tablist"
          aria-label="Onglets de la fiche entreprise"
          className="mt-6 flex items-center gap-1 border-t border-[#E2E0D8] pt-4 overflow-x-auto"
        >
          <SheetTabButton
            active={subTab === 'overview'}
            onClick={() => onSelectSubTab('overview')}
            label="Aperçu"
          />
          <SheetTabButton
            active={subTab === 'contacts'}
            onClick={() => onSelectSubTab('contacts')}
            label={`Contacts associés (${linkedContacts.length})`}
          />
          <SheetTabButton
            active={subTab === 'interactions'}
            onClick={() => onSelectSubTab('interactions')}
            label={`Interactions B2B (${companyInteractions.length})`}
          />
        </div>
      </div>

      {/* Sub-tab Content */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-xl border border-[#E2E0D8] bg-white p-6 space-y-5">
            <h2 className="text-base font-semibold text-[#101827]">
              Informations générales
            </h2>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#E2E0D8] pt-4 text-sm">
              <div>
                <dt className="text-xs text-[#525D70]">Raison sociale</dt>
                <dd className="mt-1 font-medium text-[#101827]">{company.legalName}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">SIRET</dt>
                <dd className="mt-1 font-mono text-[#101827] tabular-nums">
                  {company.siret}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Secteur</dt>
                <dd className="mt-1 text-[#101827]">{company.industry}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Localisation</dt>
                <dd className="mt-1 text-[#101827]">
                  {company.city}, {company.country}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Email général</dt>
                <dd className="mt-1 text-[#101827]">{company.email || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Téléphone standard</dt>
                <dd className="mt-1 font-mono text-[#101827] tabular-nums">
                  {company.phone || '—'}
                </dd>
              </div>
            </dl>
            <div className="border-t border-[#E2E0D8] pt-4">
              <h3 className="text-xs font-medium text-[#525D70]">Notes de compte</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#101827]">
                {company.notes || 'Aucune note saisie.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E0D8] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#101827]">
                Interlocuteurs clés
              </h2>
              <button
                type="button"
                onClick={() => onSelectSubTab('contacts')}
                className="text-xs font-medium text-[#0E7C70] hover:underline"
              >
                Gérer
              </button>
            </div>
            {linkedContacts.length === 0 ? (
              <p className="text-sm text-[#525D70]">
                Aucun contact rattaché à cette entreprise.
              </p>
            ) : (
              <ul className="divide-y divide-[#E2E0D8]">
                {linkedContacts.map(({ link, contact }) => (
                  <li key={link.id} className="py-3 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenRecord(
                          'contact',
                          contact.id,
                          `${contact.firstName} ${contact.lastName}`,
                          'Contact'
                        )
                      }
                      className="text-sm font-semibold text-[#101827] hover:text-[#0E7C70] transition-colors text-left"
                    >
                      {contact.firstName} {contact.lastName}
                    </button>
                    <p className="text-xs text-[#525D70]">
                      {link.role} <span aria-hidden="true">·</span> {link.department}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {subTab === 'contacts' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-xl border border-[#E2E0D8] bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E0D8]">
              <h2 className="text-base font-semibold text-[#101827]">
                Contacts rattachés et rôles dans {company.name}
              </h2>
              <p className="mt-0.5 text-xs text-[#525D70]">
                Un contact peut également exercer d’autres rôles dans d’autres entreprises.
              </p>
            </div>

            {linkedContacts.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#525D70]">
                Aucun contact associé pour le moment. Utilisez le formulaire ci-contre pour en
                rattacher un.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E0D8]">
                {linkedContacts.map(({ link, contact }) => (
                  <div
                    key={link.id}
                    className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[#FAF9F6] transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenRecord(
                              'contact',
                              contact.id,
                              `${contact.firstName} ${contact.lastName}`,
                              'Contact'
                            )
                          }
                          className="inline-flex items-center gap-1 text-sm font-semibold text-[#101827] hover:text-[#0E7C70]"
                        >
                          {contact.firstName} {contact.lastName}
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                        {link.isPrimary && (
                          <span className="text-[11px] font-medium text-[#0E7C70]">
                            · Référent principal
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#101827] font-medium">
                        {link.role}{' '}
                        <span className="font-normal text-[#525D70]">
                          · {link.department} · depuis {link.since}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-[#525D70] font-mono tabular-nums">
                        {contact.email} · {contact.phone}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveLink(link.id)}
                      className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-md border border-[#E2E0D8] px-2.5 py-1.5 text-xs text-[#525D70] hover:border-red-300 hover:text-red-700 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Détacher</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Associate existing contact form */}
          <form
            onSubmit={handleAddContactLink}
            className="rounded-xl border border-[#E2E0D8] bg-white p-6 space-y-4 self-start"
          >
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-[#0E7C70]" />
              <h3 className="text-sm font-semibold text-[#101827]">
                Associer un contact
              </h3>
            </div>
            {availableContacts.length === 0 ? (
              <p className="text-xs text-[#525D70]">
                Tous les contacts de cette organisation sont déjà associés à {company.name}.
              </p>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Contact existant *
                  </label>
                  <select
                    required
                    value={selectedContactId}
                    onChange={(e) => setSelectedContactId(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  >
                    {availableContacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.firstName} {c.lastName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Rôle dans {company.name} *
                  </label>
                  <input
                    required
                    value={roleInput}
                    onChange={(e) => setRoleInput(e.target.value)}
                    placeholder="Ex. Directeur financier"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Département
                  </label>
                  <input
                    value={deptInput}
                    onChange={(e) => setDeptInput(e.target.value)}
                    placeholder="Ex. Finance & Achats"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-[#101827]">
                  <input
                    type="checkbox"
                    checked={isPrimaryInput}
                    onChange={(e) => setIsPrimaryInput(e.target.checked)}
                    className="rounded border-[#E2E0D8] accent-[#0E7C70]"
                  />
                  Définir comme interlocuteur principal
                </label>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#101827] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E293B] transition-colors"
                >
                  Associer avec ce rôle
                </button>
              </>
            )}
          </form>
        </div>
      )}

      {subTab === 'interactions' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-xl border border-[#E2E0D8] bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E0D8]">
              <h2 className="text-base font-semibold text-[#101827]">
                Interactions B2B — {company.name}
              </h2>
              <p className="mt-0.5 text-xs text-[#525D70]">
                Règle B2B active : chaque interaction lie obligatoirement{' '}
                <strong className="text-[#101827]">{company.name}</strong> et un{' '}
                <strong className="text-[#101827]">contact associé à cette entreprise</strong>.
              </p>
            </div>

            {companyInteractions.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#525D70]">
                Aucune interaction B2B enregistrée pour cette entreprise.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E0D8]">
                {companyInteractions.map((interaction) => {
                  const linked = linkedContacts.find(
                    (lc) =>
                      interaction.scope === 'B2B' &&
                      lc.contact.id === interaction.contactId
                  );
                  return (
                    <div key={interaction.id} className="px-6 py-4 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#101827]">
                          {interaction.subject}
                        </span>
                        <span className="font-mono text-xs text-[#525D70] tabular-nums">
                          {interaction.channel} · {interaction.occurredAt}
                        </span>
                      </div>
                      <p className="text-sm text-[#525D70]">{interaction.summary}</p>
                      <div className="pt-1 text-xs text-[#0E7C70]">
                        Couple B2B : {company.name} +{' '}
                        {linked ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenRecord(
                                'contact',
                                linked.contact.id,
                                `${linked.contact.firstName} ${linked.contact.lastName}`,
                                'Contact'
                              )
                            }
                            className="font-medium underline hover:text-[#101827]"
                          >
                            {linked.contact.firstName} {linked.contact.lastName} (
                            {linked.link.role})
                          </button>
                        ) : (
                          <span>Contact associé</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <form
            onSubmit={handleAddB2BInteraction}
            className="rounded-xl border border-[#E2E0D8] bg-white p-6 space-y-4 self-start"
          >
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="h-4 w-4 text-[#0E7C70]" />
              <h3 className="text-sm font-semibold text-[#101827]">
                Nouvelle interaction B2B
              </h3>
            </div>
            <p className="text-xs text-[#525D70]">
              Entreprise cible : <strong className="text-[#101827]">{company.name}</strong>
            </p>

            {linkedContacts.length === 0 ? (
              <div className="rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-3 text-xs text-[#525D70]">
                Aucun contact associé à cette entreprise. Associez d’abord un contact dans
                l’onglet « Contacts associés » pour respecter la règle B2B.
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Contact associé obligatoire *
                  </label>
                  <select
                    required
                    value={b2bContactId}
                    onChange={(e) => setB2bContactId(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  >
                    {linkedContacts.map(({ contact, link }) => (
                      <option key={contact.id} value={contact.id}>
                        {contact.firstName} {contact.lastName} — {link.role}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Canal
                  </label>
                  <select
                    value={b2bChannel}
                    onChange={(e) =>
                      setB2bChannel(e.target.value as InteractionChannel)
                    }
                    className="w-full rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  >
                    <option value="Email">Email</option>
                    <option value="Téléphone">Téléphone</option>
                    <option value="Réunion">Réunion</option>
                    <option value="Note interne">Note interne</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Objet *
                  </label>
                  <input
                    required
                    value={b2bSubject}
                    onChange={(e) => setB2bSubject(e.target.value)}
                    placeholder="Ex. Point contrat annuel"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Résumé *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={b2bSummary}
                    onChange={(e) => setB2bSummary(e.target.value)}
                    placeholder="Compte rendu de l'échange..."
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>

                {b2bError && (
                  <p className="text-xs font-medium text-red-700">{b2bError}</p>
                )}

                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#101827] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E293B] transition-colors"
                >
                  Enregistrer en exemple B2B
                </button>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. FICHE PARTICULIER (ONGLETS : APERÇU / INTERACTIONS B2C)
 * ========================================================================== */

interface IndividualRecordViewProps {
  individual: Individual;
  organizationId: string;
  interactions: CrmInteraction[];
  subTab: IndividualSubTab;
  onSelectSubTab: (tab: IndividualSubTab) => void;
  onBackToList: () => void;
  onCreateInteraction: RecordSheetProps['onCreateInteraction'];
}

function IndividualRecordView({
  individual,
  organizationId,
  interactions,
  subTab,
  onSelectSubTab,
  onBackToList,
  onCreateInteraction,
}: IndividualRecordViewProps) {
  const b2cInteractions = interactions.filter(
    (i) => i.scope === 'B2C' && i.individualId === individual.id
  );

  const [channel, setChannel] = useState<InteractionChannel>('Téléphone');
  const [subject, setSubject] = useState('');
  const [summary, setSummary] = useState('');

  const handleAddB2C = async (e: FormEvent) => {
    e.preventDefault();
    await onCreateInteraction({
      organizationId,
      scope: 'B2C',
      individualId: individual.id,
      channel,
      subject: subject.trim(),
      summary: summary.trim(),
      occurredAt: new Date().toISOString().slice(0, 10),
      authorName: 'Équipe ORVEX',
    });
    setSubject('');
    setSummary('');
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#E2E0D8] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={onBackToList}
              className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#525D70] hover:text-[#101827] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Retour à la liste
            </button>
            <div className="flex items-center gap-2 text-xs text-[#0E7C70] font-medium">
              <UserCheck className="h-4 w-4" />
              <span>Fiche Particulier (B2C)</span>
              <span aria-hidden="true">·</span>
              <span>{individual.segment}</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#101827]">
              {individual.firstName} {individual.lastName}
            </h1>
            <p className="mt-1 text-sm text-[#525D70]">{individual.city}</p>
          </div>

          <div className="space-y-1 text-left sm:text-right text-xs text-[#525D70]">
            <div className="flex items-center sm:justify-end gap-1.5">
              <Mail className="h-3.5 w-3.5" />
              <span>{individual.email}</span>
            </div>
            <div className="flex items-center sm:justify-end gap-1.5 font-mono tabular-nums">
              <Phone className="h-3.5 w-3.5" />
              <span>{individual.phone || '—'}</span>
            </div>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Onglets de la fiche particulier"
          className="mt-6 flex items-center gap-1 border-t border-[#E2E0D8] pt-4"
        >
          <SheetTabButton
            active={subTab === 'overview'}
            onClick={() => onSelectSubTab('overview')}
            label="Aperçu"
          />
          <SheetTabButton
            active={subTab === 'interactions'}
            onClick={() => onSelectSubTab('interactions')}
            label={`Interactions B2C (${b2cInteractions.length})`}
          />
        </div>
      </div>

      {subTab === 'overview' && (
        <div className="rounded-xl border border-[#E2E0D8] bg-white p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#101827]">
            Coordonnées du particulier
          </h2>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#E2E0D8] pt-4 text-sm">
            <div>
              <dt className="text-xs text-[#525D70]">Nom complet</dt>
              <dd className="mt-1 font-medium text-[#101827]">
                {individual.firstName} {individual.lastName}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#525D70]">Segment</dt>
              <dd className="mt-1 text-[#101827]">{individual.segment}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#525D70]">Email</dt>
              <dd className="mt-1 text-[#101827]">{individual.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#525D70]">Téléphone</dt>
              <dd className="mt-1 font-mono text-[#101827] tabular-nums">
                {individual.phone || '—'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[#525D70]">Adresse postale</dt>
              <dd className="mt-1 flex items-center gap-1.5 text-[#101827]">
                <MapPin className="h-3.5 w-3.5 text-[#737E91]" />
                <span>{individual.address || individual.city}</span>
              </dd>
            </div>
          </dl>
          <div className="border-t border-[#E2E0D8] pt-4">
            <h3 className="text-xs font-medium text-[#525D70]">Notes</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#101827]">
              {individual.notes || 'Aucune note saisie.'}
            </p>
          </div>
        </div>
      )}

      {subTab === 'interactions' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-xl border border-[#E2E0D8] bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E0D8]">
              <h2 className="text-base font-semibold text-[#101827]">
                Interactions B2C — {individual.firstName} {individual.lastName}
              </h2>
              <p className="mt-0.5 text-xs text-[#525D70]">
                Règle B2C active : l’interaction concerne le{' '}
                <strong className="text-[#101827]">particulier seul</strong>, sans
                rattachement à une entreprise ni contact B2B.
              </p>
            </div>

            {b2cInteractions.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#525D70]">
                Aucune interaction B2C enregistrée pour ce particulier.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E0D8]">
                {b2cInteractions.map((interaction) => (
                  <div key={interaction.id} className="px-6 py-4 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#101827]">
                        {interaction.subject}
                      </span>
                      <span className="font-mono text-xs text-[#525D70] tabular-nums">
                        {interaction.channel} · {interaction.occurredAt}
                      </span>
                    </div>
                    <p className="text-sm text-[#525D70]">{interaction.summary}</p>
                    <p className="pt-1 text-xs text-[#0E7C70]">
                      Cible B2C directe : {individual.firstName} {individual.lastName}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleAddB2C}
            className="rounded-xl border border-[#E2E0D8] bg-white p-6 space-y-4 self-start"
          >
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="h-4 w-4 text-[#0E7C70]" />
              <h3 className="text-sm font-semibold text-[#101827]">
                Nouvelle interaction B2C
              </h3>
            </div>
            <p className="text-xs text-[#525D70]">
              Particulier seul :{' '}
              <strong className="text-[#101827]">
                {individual.firstName} {individual.lastName}
              </strong>
            </p>
            <div>
              <label className="block text-xs font-medium text-[#101827] mb-1">Canal</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as InteractionChannel)}
                className="w-full rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
              >
                <option value="Téléphone">Téléphone</option>
                <option value="Email">Email</option>
                <option value="Réunion">Réunion</option>
                <option value="Note interne">Note interne</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101827] mb-1">Objet *</label>
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ex. Confirmation rendez-vous"
                className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101827] mb-1">
                Résumé *
              </label>
              <textarea
                required
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Détails de l’échange B2C..."
                className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#101827] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E293B] transition-colors"
            >
              Enregistrer en exemple B2C
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. FICHE CONTACT (ONGLETS : APERÇU / ENTREPRISES & RÔLES / INTERACTIONS B2B)
 * ========================================================================== */

interface ContactRecordViewProps {
  contact: Contact;
  organizationId: string;
  allCompanies: Company[];
  links: ContactCompanyLink[];
  interactions: CrmInteraction[];
  subTab: ContactSubTab;
  onSelectSubTab: (tab: ContactSubTab) => void;
  onBackToList: () => void;
  onOpenRecord: RecordSheetProps['onOpenRecord'];
  onLinkContactToCompany: RecordSheetProps['onLinkContactToCompany'];
  onRemoveLink: RecordSheetProps['onRemoveLink'];
}

function ContactRecordView({
  contact,
  organizationId,
  allCompanies,
  links,
  interactions,
  subTab,
  onSelectSubTab,
  onBackToList,
  onOpenRecord,
  onLinkContactToCompany,
  onRemoveLink,
}: ContactRecordViewProps) {
  const contactLinks = links.filter((l) => l.contactId === contact.id);
  const affiliations = contactLinks
    .map((link) => {
      const company = allCompanies.find((c) => c.id === link.companyId);
      return company ? { link, company } : null;
    })
    .filter((item): item is { link: ContactCompanyLink; company: Company } => item !== null);

  const availableCompanies = allCompanies.filter(
    (c) => !contactLinks.some((l) => l.companyId === c.id)
  );

  const contactInteractions = interactions.filter(
    (i) => i.scope === 'B2B' && i.contactId === contact.id
  );

  const [selectedCompanyId, setSelectedCompanyId] = useState(
    availableCompanies[0]?.id ?? ''
  );
  const [roleInput, setRoleInput] = useState('');
  const [deptInput, setDeptInput] = useState('');
  const [isPrimaryInput, setIsPrimaryInput] = useState(false);

  useEffect(() => {
    setSelectedCompanyId(availableCompanies[0]?.id ?? '');
  }, [contact.id, availableCompanies.length]);

  const handleAttachCompany = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId || !roleInput.trim()) return;
    await onLinkContactToCompany({
      organizationId,
      contactId: contact.id,
      companyId: selectedCompanyId,
      role: roleInput.trim(),
      department: deptInput.trim() || 'Général',
      isPrimary: isPrimaryInput,
    });
    setRoleInput('');
    setDeptInput('');
    setIsPrimaryInput(false);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#E2E0D8] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={onBackToList}
              className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#525D70] hover:text-[#101827] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Retour à la liste
            </button>
            <div className="flex items-center gap-2 text-xs text-[#0E7C70] font-medium">
              <Users className="h-4 w-4" />
              <span>Fiche Contact B2B</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {affiliations.length}{' '}
                {affiliations.length > 1 ? 'entreprises associées' : 'entreprise associée'}
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#101827]">
              {contact.firstName} {contact.lastName}
            </h1>
            <p className="mt-1 text-sm text-[#525D70]">
              Canal privilégié : {contact.preferredChannel}
            </p>
          </div>

          <div className="space-y-1 text-left sm:text-right text-xs text-[#525D70]">
            <div className="flex items-center sm:justify-end gap-1.5">
              <Mail className="h-3.5 w-3.5" />
              <span>{contact.email}</span>
            </div>
            <div className="flex items-center sm:justify-end gap-1.5 font-mono tabular-nums">
              <Phone className="h-3.5 w-3.5" />
              <span>{contact.phone || '—'}</span>
            </div>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Onglets de la fiche contact"
          className="mt-6 flex items-center gap-1 border-t border-[#E2E0D8] pt-4 overflow-x-auto"
        >
          <SheetTabButton
            active={subTab === 'overview'}
            onClick={() => onSelectSubTab('overview')}
            label="Aperçu"
          />
          <SheetTabButton
            active={subTab === 'companies'}
            onClick={() => onSelectSubTab('companies')}
            label={`Entreprises & rôles (${affiliations.length})`}
          />
          <SheetTabButton
            active={subTab === 'interactions'}
            onClick={() => onSelectSubTab('interactions')}
            label={`Interactions B2B (${contactInteractions.length})`}
          />
        </div>
      </div>

      {subTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-xl border border-[#E2E0D8] bg-white p-6 space-y-5">
            <h2 className="text-base font-semibold text-[#101827]">Profil du contact</h2>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#E2E0D8] pt-4 text-sm">
              <div>
                <dt className="text-xs text-[#525D70]">Prénom &amp; Nom</dt>
                <dd className="mt-1 font-medium text-[#101827]">
                  {contact.firstName} {contact.lastName}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Canal privilégié</dt>
                <dd className="mt-1 text-[#101827]">{contact.preferredChannel}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Email direct</dt>
                <dd className="mt-1 text-[#101827]">{contact.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#525D70]">Téléphone direct</dt>
                <dd className="mt-1 font-mono text-[#101827] tabular-nums">
                  {contact.phone || '—'}
                </dd>
              </div>
            </dl>
            <div className="border-t border-[#E2E0D8] pt-4">
              <h3 className="text-xs font-medium text-[#525D70]">Notes</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#101827]">
                {contact.notes || 'Aucune note saisie.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E0D8] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#101827]">
                Mandats actuels
              </h2>
              <button
                type="button"
                onClick={() => onSelectSubTab('companies')}
                className="text-xs font-medium text-[#0E7C70] hover:underline"
              >
                Gérer
              </button>
            </div>
            {affiliations.length === 0 ? (
              <p className="text-sm text-[#525D70]">Aucune entreprise associée.</p>
            ) : (
              <ul className="divide-y divide-[#E2E0D8]">
                {affiliations.map(({ link, company }) => (
                  <li key={link.id} className="py-3 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenRecord('company', company.id, company.name, 'Entreprise')
                      }
                      className="text-sm font-semibold text-[#101827] hover:text-[#0E7C70] transition-colors text-left"
                    >
                      {company.name}
                    </button>
                    <p className="text-xs text-[#525D70]">{link.role}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {subTab === 'companies' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-xl border border-[#E2E0D8] bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E0D8]">
              <h2 className="text-base font-semibold text-[#101827]">
                Entreprises rattachées et rôles exercés
              </h2>
              <p className="mt-0.5 text-xs text-[#525D70]">
                {contact.firstName} {contact.lastName} peut être rattaché(e) à plusieurs
                entreprises avec une fonction distincte dans chacune.
              </p>
            </div>

            {affiliations.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#525D70]">
                Ce contact n’est rattaché à aucune entreprise pour le moment.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E0D8]">
                {affiliations.map(({ link, company }) => (
                  <div
                    key={link.id}
                    className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[#FAF9F6] transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenRecord('company', company.id, company.name, 'Entreprise')
                          }
                          className="inline-flex items-center gap-1 text-sm font-semibold text-[#101827] hover:text-[#0E7C70]"
                        >
                          {company.name}
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                        {link.isPrimary && (
                          <span className="text-[11px] font-medium text-[#0E7C70]">
                            · Rattachement principal
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-[#101827]">
                        Rôle : {link.role}{' '}
                        <span className="font-normal text-[#525D70]">
                          · {link.department} · depuis {link.since}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-[#525D70]">
                        {company.industry} · {company.city}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveLink(link.id)}
                      className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-md border border-[#E2E0D8] px-2.5 py-1.5 text-xs text-[#525D70] hover:border-red-300 hover:text-red-700 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Détacher</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleAttachCompany}
            className="rounded-xl border border-[#E2E0D8] bg-white p-6 space-y-4 self-start"
          >
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-[#0E7C70]" />
              <h3 className="text-sm font-semibold text-[#101827]">
                Associer à une entreprise
              </h3>
            </div>

            {availableCompanies.length === 0 ? (
              <p className="text-xs text-[#525D70]">
                Ce contact est déjà rattaché à toutes les entreprises de l’organisation.
              </p>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Entreprise *
                  </label>
                  <select
                    required
                    value={selectedCompanyId}
                    onChange={(e) => setSelectedCompanyId(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  >
                    {availableCompanies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Rôle dans cette entreprise *
                  </label>
                  <input
                    required
                    value={roleInput}
                    onChange={(e) => setRoleInput(e.target.value)}
                    placeholder="Ex. Conseiller technique"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Département
                  </label>
                  <input
                    value={deptInput}
                    onChange={(e) => setDeptInput(e.target.value)}
                    placeholder="Ex. Direction"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-[#101827]">
                  <input
                    type="checkbox"
                    checked={isPrimaryInput}
                    onChange={(e) => setIsPrimaryInput(e.target.checked)}
                    className="rounded border-[#E2E0D8] accent-[#0E7C70]"
                  />
                  Rattachement principal
                </label>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#101827] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E293B] transition-colors"
                >
                  Ajouter ce mandat
                </button>
              </>
            )}
          </form>
        </div>
      )}

      {subTab === 'interactions' && (
        <div className="rounded-xl border border-[#E2E0D8] bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E0D8]">
            <h2 className="text-base font-semibold text-[#101827]">
              Interactions B2B impliquant {contact.firstName} {contact.lastName}
            </h2>
            <p className="mt-0.5 text-xs text-[#525D70]">
              Chaque interaction B2B associe explicitement une entreprise et ce contact.
            </p>
          </div>

          {contactInteractions.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#525D70]">
              Aucune interaction B2B enregistrée pour ce contact. Ouvrez l’une de ses
              entreprises associées pour consigner un échange B2B.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E0D8]">
              {contactInteractions.map((interaction) => {
                if (interaction.scope !== 'B2B') return null;
                const comp = allCompanies.find((c) => c.id === interaction.companyId);
                const roleLink = contactLinks.find(
                  (l) => l.companyId === interaction.companyId
                );
                return (
                  <div key={interaction.id} className="px-6 py-4 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#101827]">
                        {interaction.subject}
                      </span>
                      <span className="font-mono text-xs text-[#525D70] tabular-nums">
                        {interaction.channel} · {interaction.occurredAt}
                      </span>
                    </div>
                    <p className="text-sm text-[#525D70]">{interaction.summary}</p>
                    {comp && (
                      <div className="pt-1 text-xs text-[#0E7C70]">
                        Entreprise :{' '}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenRecord('company', comp.id, comp.name, 'Entreprise')
                          }
                          className="font-medium underline hover:text-[#101827]"
                        >
                          {comp.name}
                        </button>
                        {roleLink ? ` (en qualité de : ${roleLink.role})` : ''}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SheetTabButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
        active
          ? 'bg-[#101827] text-white'
          : 'text-[#525D70] hover:bg-[#F4F3EF] hover:text-[#101827]'
      }`}
    >
      {label}
    </button>
  );
}
