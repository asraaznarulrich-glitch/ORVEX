import {
  ArrowRight,
  Building2,
  GitBranch,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Company,
  Contact,
  ContactCompanyLink,
  CrmInteraction,
  CrmNavSection,
  Individual,
  Organization,
  RecordEntityType,
} from '../types/crm';

interface OverviewViewProps {
  organization: Organization;
  companies: Company[];
  individuals: Individual[];
  contacts: Contact[];
  links: ContactCompanyLink[];
  interactions: CrmInteraction[];
  onNavigateSection: (section: CrmNavSection) => void;
  onOpenRecord: (
    entityType: RecordEntityType,
    entityId: string,
    label: string,
    sublabel: string
  ) => void;
}

export function OverviewView({
  organization,
  companies,
  individuals,
  contacts,
  links,
  interactions,
  onNavigateSection,
  onOpenRecord,
}: OverviewViewProps) {
  const multiCompanyContacts = contacts.filter(
    (c) => links.filter((l) => l.contactId === c.id).length > 1
  );

  const b2bCount = interactions.filter((i) => i.scope === 'B2B').length;
  const b2cCount = interactions.filter((i) => i.scope === 'B2C').length;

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

  return (
    <div className="space-y-8">
      {/* Organization context header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-[#E2E0D8] pb-5">
        <div>
          <p className="text-xs font-medium text-[#0E7C70]">
            Vue d’ensemble CRM · {organization.sector}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#101827] text-balance">
            {organization.name}
          </h1>
        </div>
        <div className="text-xs text-[#525D70] font-mono tabular-nums">
          organizationId : {organization.id}
        </div>
      </div>

      {/* 4-column metric strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigateSection('companies')}
          className="group rounded-xl border border-[#E2E0D8] bg-white p-5 text-left transition-colors hover:border-[#101827]/30"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#525D70]">Entreprises (B2B)</span>
            <Building2 className="h-4 w-4 text-[#0E7C70]" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-[#101827] tabular-nums">
            {companies.length}
          </p>
          <p className="mt-2 flex items-center gap-1 text-xs font-medium text-[#0E7C70] group-hover:underline">
            <span>Ouvrir le répertoire</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('individuals')}
          className="group rounded-xl border border-[#E2E0D8] bg-white p-5 text-left transition-colors hover:border-[#101827]/30"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#525D70]">Particuliers (B2C)</span>
            <UserCheck className="h-4 w-4 text-[#0E7C70]" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-[#101827] tabular-nums">
            {individuals.length}
          </p>
          <p className="mt-2 flex items-center gap-1 text-xs font-medium text-[#0E7C70] group-hover:underline">
            <span>Ouvrir le répertoire</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('contacts')}
          className="group rounded-xl border border-[#E2E0D8] bg-white p-5 text-left transition-colors hover:border-[#101827]/30"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#525D70]">Contacts associés</span>
            <Users className="h-4 w-4 text-[#0E7C70]" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-[#101827] tabular-nums">
            {contacts.length}
          </p>
          <p className="mt-2 text-xs text-[#525D70] tabular-nums">
            dont {multiCompanyContacts.length} multi-entreprises
          </p>
        </button>

        <div className="rounded-xl border border-[#E2E0D8] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#525D70]">Interactions d’exemple</span>
            <GitBranch className="h-4 w-4 text-[#0E7C70]" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-[#101827] tabular-nums">
            {interactions.length}
          </p>
          <p className="mt-2 text-xs text-[#525D70] tabular-nums">
            {b2bCount} B2B · {b2cCount} B2C
          </p>
        </div>
      </div>

      {/* B2B / B2C structural rule & Multi-company contacts highlight */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E2E0D8] bg-white p-6">
          <h2 className="text-base font-semibold text-[#101827]">
            Règle des interactions CRM
          </h2>
          <p className="mt-1 text-sm text-[#525D70]">
            Modélisation stricte appliquée à toutes les fiches et prête pour les politiques
            Supabase.
          </p>

          <div className="mt-5 divide-y divide-[#E2E0D8] border-t border-b border-[#E2E0D8]">
            <div className="py-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#101827]">
                  Périmètre B2B
                </span>
                <span className="font-mono text-xs text-[#0E7C70]">
                  companyId + contactId
                </span>
              </div>
              <p className="mt-1 text-sm text-[#525D70]">
                Une interaction B2B associe obligatoirement une{' '}
                <strong className="font-medium text-[#101827]">entreprise</strong> et un{' '}
                <strong className="font-medium text-[#101827]">
                  contact rattaché à cette entreprise
                </strong>
                .
              </p>
            </div>

            <div className="py-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#101827]">
                  Périmètre B2C
                </span>
                <span className="font-mono text-xs text-[#0E7C70]">
                  individualId seul
                </span>
              </div>
              <p className="mt-1 text-sm text-[#525D70]">
                Une interaction B2C cible un{' '}
                <strong className="font-medium text-[#101827]">particulier seul</strong>,
                sans lien société ni contact intermédiaire.
              </p>
            </div>
          </div>
        </section>

        {/* Multi-company contacts quick access */}
        <section className="rounded-xl border border-[#E2E0D8] bg-white p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#101827]">
                Contacts multi-entreprises
              </h2>
              <p className="mt-1 text-sm text-[#525D70]">
                Un même contact peut détenir un rôle différent par entreprise.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('contacts')}
              className="text-xs font-medium text-[#0E7C70] hover:underline whitespace-nowrap shrink-0"
            >
              Voir tout
            </button>
          </div>

          <div className="mt-5 divide-y divide-[#E2E0D8]">
            {multiCompanyContacts.length === 0 ? (
              <p className="py-4 text-sm text-[#525D70]">
                Aucun contact multi-entreprises dans cette organisation.
              </p>
            ) : (
              multiCompanyContacts.map((contact) => {
                const contactLinks = links.filter((l) => l.contactId === contact.id);
                return (
                  <div
                    key={contact.id}
                    className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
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
                      <ul className="mt-1 space-y-0.5 text-xs text-[#525D70]">
                        {contactLinks.map((lnk) => (
                          <li key={lnk.id} className="truncate">
                            <span className="font-medium text-[#101827]">
                              {getCompanyName(lnk.companyId)}
                            </span>{' '}
                            <span aria-hidden="true">·</span> {lnk.role}
                          </li>
                        ))}
                      </ul>
                    </div>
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
                      className="rounded-md border border-[#E2E0D8] px-2.5 py-1 text-xs font-medium text-[#101827] hover:bg-[#F4F3EF] transition-colors whitespace-nowrap shrink-0"
                    >
                      Ouvrir la fiche
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Recent interactions table */}
      <section className="rounded-xl border border-[#E2E0D8] bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[#E2E0D8]">
          <div>
            <h2 className="text-base font-semibold text-[#101827]">
              Journal d’interactions d’exemple
            </h2>
            <p className="text-xs text-[#525D70]">
              Cliquez sur un tiers pour ouvrir sa fiche en onglet.
            </p>
          </div>
          <span className="text-xs font-mono text-[#525D70] tabular-nums">
            {interactions.length} entrées
          </span>
        </div>

        {interactions.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-[#525D70]">
            Aucune interaction enregistrée pour cette organisation.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E0D8] bg-[#FAF9F6] text-[12px] font-medium text-[#525D70]">
                  <th className="py-2.5 pl-6 pr-4">Périmètre</th>
                  <th className="py-2.5 px-4">Cible (Règle B2B / B2C)</th>
                  <th className="py-2.5 px-4">Canal</th>
                  <th className="py-2.5 px-4">Objet</th>
                  <th className="py-2.5 pl-4 pr-6 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8] text-sm">
                {interactions.slice(0, 6).map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF9F6] transition-colors">
                    <td className="py-3 pl-6 pr-4 font-mono text-xs font-semibold text-[#0E7C70] whitespace-nowrap">
                      {item.scope}
                    </td>
                    <td className="py-3 px-4">
                      {item.scope === 'B2B' ? (
                        <div className="flex flex-wrap items-center gap-1.5 text-sm">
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
                          <span className="text-[#A9B1BE]" aria-hidden="true">
                            +
                          </span>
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
                            className="text-[#525D70] hover:text-[#101827] hover:underline"
                          >
                            {getContactName(item.contactId)}
                          </button>
                        </div>
                      ) : (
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
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#525D70] whitespace-nowrap">
                      {item.channel}
                    </td>
                    <td className="py-3 px-4 text-[#101827] max-w-md truncate">
                      {item.subject}
                    </td>
                    <td className="py-3 pl-4 pr-6 text-right font-mono text-xs text-[#525D70] tabular-nums whitespace-nowrap">
                      {item.occurredAt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
