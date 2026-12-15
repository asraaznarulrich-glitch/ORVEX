import { useMemo, useState } from 'react';
import { ArrowUpRight, Plus, Search } from 'lucide-react';
import {
  Company,
  CompanyStatus,
  Contact,
  ContactCompanyLink,
  Individual,
  IndividualSegment,
  RecordEntityType,
} from '../types/crm';
import {
  Button,
  EmptyState,
  PageHeader,
  SegmentedControl,
  SurfaceCard,
  inputBaseClass,
} from './ui/DesignSystem';

interface CommonDirectoryProps {
  onOpenRecord: (
    entityType: RecordEntityType,
    entityId: string,
    label: string,
    sublabel: string
  ) => void;
}

interface CompaniesDirectoryProps extends CommonDirectoryProps {
  companies: Company[];
  links: ContactCompanyLink[];
  onCreateClick: () => void;
}

export function CompaniesDirectoryView({
  companies,
  links,
  onOpenRecord,
  onCreateClick,
}: CompaniesDirectoryProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Toutes' | CompanyStatus>('Toutes');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((company) => {
      const matchesStatus =
        statusFilter === 'Toutes' || company.status === statusFilter;
      const matchesQuery =
        !q ||
        company.name.toLowerCase().includes(q) ||
        company.industry.toLowerCase().includes(q) ||
        company.city.toLowerCase().includes(q) ||
        company.siret.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [companies, search, statusFilter]);

  const statuses: Array<{ value: 'Toutes' | CompanyStatus; label: string }> = [
    { value: 'Toutes', label: 'Toutes' },
    { value: 'Actif', label: 'Actif' },
    { value: 'Prospect', label: 'Prospect' },
    { value: 'Partenaire', label: 'Partenaire' },
    { value: 'En pause', label: 'En pause' },
  ];

  const formatRevenue = (amount: number) =>
    new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(amount);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Entreprises (B2B)"
        description="Comptes professionnels rattachés à l’organisation courante."
        actions={
          <Button variant="primary" onClick={onCreateClick}>
            <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
            <span>Nouvelle entreprise</span>
          </Button>
        }
      />

      {/* Filters toolbar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-xs">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525D70]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher nom, secteur, SIRET, ville..."
            className={`${inputBaseClass} pl-9`}
          />
        </div>

        <SegmentedControl
          ariaLabel="Filtrer par statut d’entreprise"
          value={statusFilter}
          options={statuses}
          onChange={setStatusFilter}
        />
      </div>

      {/* Data table */}
      <SurfaceCard>
        {filtered.length === 0 ? (
          <EmptyState
            title="Aucune entreprise ne correspond à ces critères."
            description="Modifiez votre filtre ou créez une fiche entreprise dans cette organisation."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('Toutes');
                }}
              >
                Réinitialiser les filtres
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto orvex-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E0D8] bg-[#FAF9F6] text-[12px] font-medium text-[#525D70]">
                  <th className="py-2.5 pl-5 pr-4">Entreprise</th>
                  <th className="py-2.5 px-4">Secteur · Ville</th>
                  <th className="py-2.5 px-4">SIRET</th>
                  <th className="py-2.5 px-4">Statut</th>
                  <th className="py-2.5 px-4 text-right">Contacts</th>
                  <th className="py-2.5 px-4 text-right">CA annuel</th>
                  <th className="py-2.5 pl-4 pr-5 text-right">Fiche</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8] text-sm">
                {filtered.map((company) => {
                  const contactCount = links.filter(
                    (l) => l.companyId === company.id
                  ).length;
                  return (
                    <tr
                      key={company.id}
                      onClick={() =>
                        onOpenRecord('company', company.id, company.name, 'Entreprise')
                      }
                      className="cursor-pointer hover:bg-[#FAF9F6] transition-colors"
                    >
                      <td className="py-3 pl-5 pr-4">
                        <div className="font-semibold text-[#101827]">{company.name}</div>
                        <div className="text-xs text-[#525D70]">{company.legalName}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#525D70] whitespace-nowrap">
                        {company.industry} <span aria-hidden="true">·</span> {company.city}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#525D70] tabular-nums whitespace-nowrap">
                        {company.siret}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#101827] whitespace-nowrap">
                        {company.status}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#101827] tabular-nums">
                        {contactCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#101827] tabular-nums whitespace-nowrap">
                        {formatRevenue(company.annualRevenueEur)}
                      </td>
                      <td className="py-3 pl-4 pr-5 text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0E7C70] whitespace-nowrap">
                          Ouvrir
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}

interface IndividualsDirectoryProps extends CommonDirectoryProps {
  individuals: Individual[];
  onCreateClick: () => void;
}

export function IndividualsDirectoryView({
  individuals,
  onOpenRecord,
  onCreateClick,
}: IndividualsDirectoryProps) {
  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'Tous' | IndividualSegment>('Tous');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return individuals.filter((ind) => {
      const matchesSegment = segmentFilter === 'Tous' || ind.segment === segmentFilter;
      const matchesQuery =
        !q ||
        `${ind.firstName} ${ind.lastName}`.toLowerCase().includes(q) ||
        ind.email.toLowerCase().includes(q) ||
        ind.city.toLowerCase().includes(q);
      return matchesSegment && matchesQuery;
    });
  }, [individuals, search, segmentFilter]);

  const segments: Array<{ value: 'Tous' | IndividualSegment; label: string }> = [
    { value: 'Tous', label: 'Tous' },
    { value: 'Client', label: 'Client' },
    { value: 'Prospect', label: 'Prospect' },
    { value: 'VIP', label: 'VIP' },
    { value: 'Ancien client', label: 'Ancien client' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Particuliers (B2C)"
        description="Personnes physiques suivies directement sans rattachement entreprise."
        actions={
          <Button variant="primary" onClick={onCreateClick}>
            <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
            <span>Nouveau particulier</span>
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-xs">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525D70]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher nom, email, ville..."
            className={`${inputBaseClass} pl-9`}
          />
        </div>

        <SegmentedControl
          ariaLabel="Filtrer par segment particulier"
          value={segmentFilter}
          options={segments}
          onChange={setSegmentFilter}
        />
      </div>

      {/* Table */}
      <SurfaceCard>
        {filtered.length === 0 ? (
          <EmptyState
            title="Aucun particulier ne correspond à ces critères."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setSegmentFilter('Tous');
                }}
              >
                Réinitialiser les filtres
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto orvex-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E0D8] bg-[#FAF9F6] text-[12px] font-medium text-[#525D70]">
                  <th className="py-2.5 pl-5 pr-4">Particulier</th>
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 px-4">Téléphone</th>
                  <th className="py-2.5 px-4">Ville</th>
                  <th className="py-2.5 px-4">Segment</th>
                  <th className="py-2.5 pl-4 pr-5 text-right">Fiche</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8] text-sm">
                {filtered.map((ind) => (
                  <tr
                    key={ind.id}
                    onClick={() =>
                      onOpenRecord(
                        'individual',
                        ind.id,
                        `${ind.firstName} ${ind.lastName}`,
                        'Particulier'
                      )
                    }
                    className="cursor-pointer hover:bg-[#FAF9F6] transition-colors"
                  >
                    <td className="py-3 pl-5 pr-4 font-semibold text-[#101827] whitespace-nowrap">
                      {ind.firstName} {ind.lastName}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#525D70]">{ind.email}</td>
                    <td className="py-3 px-4 font-mono text-xs text-[#525D70] tabular-nums whitespace-nowrap">
                      {ind.phone}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#525D70] whitespace-nowrap">
                      {ind.city}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-[#101827] whitespace-nowrap">
                      {ind.segment}
                    </td>
                    <td className="py-3 pl-4 pr-5 text-right">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0E7C70] whitespace-nowrap">
                        Ouvrir
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}

interface ContactsDirectoryProps extends CommonDirectoryProps {
  contacts: Contact[];
  companies: Company[];
  links: ContactCompanyLink[];
  onCreateClick: () => void;
}

export function ContactsDirectoryView({
  contacts,
  companies,
  links,
  onOpenRecord,
  onCreateClick,
}: ContactsDirectoryProps) {
  const [search, setSearch] = useState('');
  const [affiliationFilter, setAffiliationFilter] = useState<
    'Tous' | 'Multi-entreprises' | 'Mono-entreprise'
  >('Tous');

  const getCompanyName = (companyId: string) =>
    companies.find((c) => c.id === companyId)?.name ?? 'Entreprise';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((contact) => {
      const contactLinks = links.filter((l) => l.contactId === contact.id);
      const matchesAffiliation =
        affiliationFilter === 'Tous' ||
        (affiliationFilter === 'Multi-entreprises' && contactLinks.length > 1) ||
        (affiliationFilter === 'Mono-entreprise' && contactLinks.length <= 1);

      const companyAndRolesText = contactLinks
        .map((l) => `${getCompanyName(l.companyId)} ${l.role}`)
        .join(' ')
        .toLowerCase();

      const matchesQuery =
        !q ||
        `${contact.firstName} ${contact.lastName}`.toLowerCase().includes(q) ||
        contact.email.toLowerCase().includes(q) ||
        companyAndRolesText.includes(q);

      return matchesAffiliation && matchesQuery;
    });
  }, [contacts, links, companies, search, affiliationFilter]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contacts B2B"
        description="Interlocuteurs rattachés à une ou plusieurs entreprises avec un rôle distinct par société."
        actions={
          <Button variant="primary" onClick={onCreateClick}>
            <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
            <span>Nouveau contact</span>
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-xs">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525D70]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher contact, entreprise, rôle..."
            className={`${inputBaseClass} pl-9`}
          />
        </div>

        <SegmentedControl
          ariaLabel="Filtrer par nombre d’entreprises associées"
          value={affiliationFilter}
          options={[
            { value: 'Tous', label: 'Tous' },
            { value: 'Multi-entreprises', label: 'Multi-entreprises' },
            { value: 'Mono-entreprise', label: 'Mono-entreprise' },
          ]}
          onChange={setAffiliationFilter}
        />
      </div>

      {/* Contacts Table */}
      <SurfaceCard>
        {filtered.length === 0 ? (
          <EmptyState
            title="Aucun contact ne correspond à ces critères."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setAffiliationFilter('Tous');
                }}
              >
                Réinitialiser les filtres
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto orvex-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E0D8] bg-[#FAF9F6] text-[12px] font-medium text-[#525D70]">
                  <th className="py-2.5 pl-5 pr-4">Contact</th>
                  <th className="py-2.5 px-4">Entreprises &amp; Rôles</th>
                  <th className="py-2.5 px-4">Coordonnées</th>
                  <th className="py-2.5 px-4 text-right">Mandats</th>
                  <th className="py-2.5 pl-4 pr-5 text-right">Fiche</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8] text-sm">
                {filtered.map((contact) => {
                  const contactLinks = links.filter((l) => l.contactId === contact.id);
                  return (
                    <tr
                      key={contact.id}
                      onClick={() =>
                        onOpenRecord(
                          'contact',
                          contact.id,
                          `${contact.firstName} ${contact.lastName}`,
                          'Contact'
                        )
                      }
                      className="cursor-pointer hover:bg-[#FAF9F6] transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-4 align-top">
                        <div className="font-semibold text-[#101827] whitespace-nowrap">
                          {contact.firstName} {contact.lastName}
                        </div>
                        <div className="mt-0.5 text-xs text-[#525D70]">
                          Canal : {contact.preferredChannel}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        {contactLinks.length === 0 ? (
                          <span className="text-xs text-[#525D70]">
                            Aucune entreprise associée
                          </span>
                        ) : (
                          <ul className="space-y-1">
                            {contactLinks.map((lnk) => (
                              <li key={lnk.id} className="text-xs text-[#525D70]">
                                <span className="font-medium text-[#101827]">
                                  {getCompanyName(lnk.companyId)}
                                </span>{' '}
                                <span aria-hidden="true">·</span> {lnk.role}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="text-xs text-[#525D70]">{contact.email}</div>
                        <div className="mt-0.5 font-mono text-xs text-[#525D70] tabular-nums">
                          {contact.phone}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-mono text-xs text-[#101827] tabular-nums">
                        {contactLinks.length}
                      </td>
                      <td className="py-3.5 pl-4 pr-5 align-top text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0E7C70] whitespace-nowrap">
                          Ouvrir
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
