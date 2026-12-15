import {
  ArrowRight,
  Building2,
  CheckSquare,
  Kanban,
  MessageSquare,
  UserCheck,
  Users,
} from 'lucide-react';
import { computeCrmDashboardMetrics } from '../services/dashboardMetrics';
import {
  Company,
  Contact,
  ContactCompanyLink,
  CrmInteraction,
  CrmNavSection,
  CrmTask,
  Individual,
  Lead,
  Opportunity,
  Organization,
  RecordEntityType,
  TeamMember,
} from '../types/crm';
import {
  Button,
  CardSectionHeader,
  EmptyState,
  PageHeader,
  StatTile,
  SurfaceCard,
} from './ui/DesignSystem';

interface OverviewViewProps {
  isSupabaseMode?: boolean;
  organization: Organization;
  companies: Company[];
  individuals: Individual[];
  contacts: Contact[];
  links: ContactCompanyLink[];
  leads: Lead[];
  opportunities: Opportunity[];
  interactions: CrmInteraction[];
  tasks: CrmTask[];
  teamMembers: TeamMember[];
  onNavigateSection: (section: CrmNavSection) => void;
  onOpenRecord: (
    entityType: RecordEntityType,
    entityId: string,
    label: string,
    sublabel: string
  ) => void;
}

export function OverviewView({
  isSupabaseMode = false,
  organization,
  companies,
  individuals,
  contacts,
  links,
  leads,
  opportunities,
  interactions,
  tasks,
  teamMembers,
  onNavigateSection,
  onOpenRecord,
}: OverviewViewProps) {
  const metrics = computeCrmDashboardMetrics({
    companies,
    individuals,
    contacts,
    links,
    leads,
    opportunities,
    interactions,
    tasks,
    teamMembers,
  });

  const multiCompanyContacts = contacts.filter(
    (c) => links.filter((l) => l.contactId === c.id).length > 1
  );

  const formatEur = (amount: number) =>
    new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(amount);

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

  const maxStageAmount = Math.max(
    1,
    ...metrics.stageSummaries.map((s) => s.totalAmountEur)
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={
          isSupabaseMode
            ? `Tableau de bord · ${organization.sector}`
            : `Tableau de bord calculé sur les données d’exemple · ${organization.sector}`
        }
        title={organization.name}
        rightMeta={
          <span className="text-xs text-[#525D70] font-mono tabular-nums">
            organizationId : {organization.id}
          </span>
        }
        withDivider
      />

      {/* Primary KPI strip computed from sample data */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Pipeline ouvert"
          value={formatEur(metrics.openPipelineAmountEur)}
          sublabel={`Pondéré : ${formatEur(metrics.weightedPipelineAmountEur)} · ${metrics.activeLeadsCount} prospects actifs`}
          icon={Kanban}
          onClick={() => onNavigateSection('pipeline')}
        />
        <StatTile
          label="Opportunités gagnées"
          value={formatEur(metrics.wonAmountEur)}
          sublabel={`Taux de transformation clos : ${metrics.winRatePct}%`}
          icon={ArrowRight}
          onClick={() => onNavigateSection('pipeline')}
        />
        <StatTile
          label="Interactions"
          value={metrics.interactionsTotal}
          sublabel={`${metrics.interactionsB2B} B2B · ${metrics.interactionsB2C} B2C`}
          icon={MessageSquare}
          onClick={() => onNavigateSection('interactions')}
        />
        <StatTile
          label="Tâches ouvertes"
          value={metrics.tasksTodo + metrics.tasksInProgress}
          sublabel={`${metrics.tasksDone} terminées · ${metrics.tasksOverdue} en retard`}
          icon={CheckSquare}
          onClick={() => onNavigateSection('tasks')}
        />
      </div>

      {/* Directory quick stats row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigateSection('companies')}
          className="flex items-center justify-between rounded-xl border border-[#E2E0D8] bg-white px-5 py-4 text-left hover:border-[#101827]/30 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Building2 className="h-4 w-4 text-[#0E7C70]" />
            <span className="text-sm font-medium text-[#101827]">Entreprises (B2B)</span>
          </div>
          <span className="font-mono text-lg font-semibold text-[#101827] tabular-nums">
            {metrics.companiesCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('individuals')}
          className="flex items-center justify-between rounded-xl border border-[#E2E0D8] bg-white px-5 py-4 text-left hover:border-[#101827]/30 transition-colors"
        >
          <div className="flex items-center gap-3">
            <UserCheck className="h-4 w-4 text-[#0E7C70]" />
            <span className="text-sm font-medium text-[#101827]">Particuliers (B2C)</span>
          </div>
          <span className="font-mono text-lg font-semibold text-[#101827] tabular-nums">
            {metrics.individualsCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('contacts')}
          className="flex items-center justify-between rounded-xl border border-[#E2E0D8] bg-white px-5 py-4 text-left hover:border-[#101827]/30 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Users className="h-4 w-4 text-[#0E7C70]" />
            <span className="text-sm font-medium text-[#101827]">
              Contacts ({metrics.multiCompanyContactsCount} multi-entreprises)
            </span>
          </div>
          <span className="font-mono text-lg font-semibold text-[#101827] tabular-nums">
            {metrics.contactsCount}
          </span>
        </button>
      </div>

      {/* Pipeline distribution by stage + Tasks by assignee */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SurfaceCard>
          <CardSectionHeader
            title="Répartition du pipeline par étape"
            description="Calculée en direct à partir des opportunités de l’organisation."
            action={
              <button
                type="button"
                onClick={() => onNavigateSection('pipeline')}
                className="text-xs font-medium text-[#0E7C70] hover:underline whitespace-nowrap"
              >
                Ouvrir le pipeline
              </button>
            }
          />

          <div className="p-6 space-y-3.5">
            {metrics.stageSummaries.map((stage) => {
              const widthPct = Math.round((stage.totalAmountEur / maxStageAmount) * 100);
              return (
                <div key={stage.stage} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#101827]">
                      {stage.stage}{' '}
                      <span className="font-mono text-[#525D70] tabular-nums">
                        ({stage.count})
                      </span>
                    </span>
                    <span className="font-mono font-medium text-[#101827] tabular-nums">
                      {formatEur(stage.totalAmountEur)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#F4F3EF]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        stage.stage === 'Perdue' ? 'bg-[#A9B1BE]' : 'bg-[#32CDBB]'
                      }`}
                      style={{
                        width: `${stage.totalAmountEur > 0 ? Math.max(4, widthPct) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </SurfaceCard>

        <SurfaceCard>
          <CardSectionHeader
            title="Charge des tâches par responsable"
            description="1 responsable unique par tâche · suivi des rôles d’observateur."
            action={
              <button
                type="button"
                onClick={() => onNavigateSection('tasks')}
                className="text-xs font-medium text-[#0E7C70] hover:underline whitespace-nowrap"
              >
                Voir les tâches
              </button>
            }
          />

          <div className="p-6 overflow-x-auto orvex-scroll">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E0D8] text-[#525D70]">
                  <th className="py-2 pr-3 font-medium">Membre</th>
                  <th className="py-2 px-3 text-right font-medium">En cours / À faire</th>
                  <th className="py-2 px-3 text-right font-medium">Terminées</th>
                  <th className="py-2 pl-3 text-right font-medium">Observateur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8]">
                {metrics.workloadByMember.map((row) => (
                  <tr key={row.memberId}>
                    <td className="py-2.5 pr-3 font-medium text-[#101827]">
                      {row.memberName}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#101827] tabular-nums">
                      {row.openTasks}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#0E7C70] tabular-nums">
                      {row.completedTasks}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono text-[#525D70] tabular-nums">
                      {row.observingCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SurfaceCard>
      </div>

      {/* Multi-company contacts + Recent interactions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SurfaceCard>
          <CardSectionHeader
            title="Contacts multi-entreprises"
            description="Rôles distincts exercés dans plusieurs entreprises."
            action={
              <button
                type="button"
                onClick={() => onNavigateSection('contacts')}
                className="text-xs font-medium text-[#0E7C70] hover:underline whitespace-nowrap"
              >
                Voir tout
              </button>
            }
          />

          <div className="divide-y divide-[#E2E0D8]">
            {multiCompanyContacts.length === 0 ? (
              <EmptyState title="Aucun contact multi-entreprises dans cette organisation." />
            ) : (
              multiCompanyContacts.map((contact) => {
                const contactLinks = links.filter((l) => l.contactId === contact.id);
                return (
                  <div
                    key={contact.id}
                    className="flex flex-wrap items-start justify-between gap-4 px-6 py-4"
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
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        onOpenRecord(
                          'contact',
                          contact.id,
                          `${contact.firstName} ${contact.lastName}`,
                          'Contact'
                        )
                      }
                    >
                      Ouvrir la fiche
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        </SurfaceCard>

        <SurfaceCard>
          <CardSectionHeader
            title="Interactions récentes"
            description={metrics.interactionsByChannel
              .map((c) => `${c.channel} : ${c.count}`)
              .join(' · ')}
            action={
              <button
                type="button"
                onClick={() => onNavigateSection('interactions')}
                className="text-xs font-medium text-[#0E7C70] hover:underline whitespace-nowrap"
              >
                Historique
              </button>
            }
          />

          {interactions.length === 0 ? (
            <EmptyState title="Aucune interaction enregistrée." />
          ) : (
            <div className="divide-y divide-[#E2E0D8]">
              {interactions.slice(0, 5).map((item) => (
                <div key={item.id} className="px-6 py-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#0E7C70]">
                      {item.scope} · {item.channel}
                    </span>
                    <span className="font-mono text-[#525D70] tabular-nums">
                      {item.occurredAt}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#101827] truncate">
                    {item.subject}
                  </p>
                  <div className="text-[#525D70]">
                    {item.scope === 'B2B' ? (
                      <>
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
                          className="font-medium text-[#101827] hover:underline"
                        >
                          {getCompanyName(item.companyId)}
                        </button>{' '}
                        +{' '}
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
                          className="hover:underline"
                        >
                          {getContactName(item.contactId)}
                        </button>
                      </>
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
                        className="font-medium text-[#101827] hover:underline"
                      >
                        {getIndividualName(item.individualId)}
                      </button>
                    )}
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
