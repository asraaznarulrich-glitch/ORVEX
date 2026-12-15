import { ArrowRight, Clock, FolderKanban } from 'lucide-react';
import {
  computeProjectProgressSummary,
  formatHours,
} from '../services/projectMetrics';
import { Invoice, Quote } from '../types/billing';
import { CrmTask } from '../types/crm';
import {
  Project,
  ProjectMilestone,
  ProjectTeamMember,
  TimeEntry,
} from '../types/projects';
import {
  Button,
  CardSectionHeader,
  EmptyState,
  SurfaceCard,
} from './ui/DesignSystem';

interface EntityProjectsTabProps {
  entityLabel: string;
  projects: Project[];
  milestones: ProjectMilestone[];
  tasks: CrmTask[];
  projectMembers: ProjectTeamMember[];
  timeEntries: TimeEntry[];
  quotes: Quote[];
  invoices: Invoice[];
  onOpenProjectsModule: (projectId?: string) => void;
}

export function EntityProjectsTab({
  entityLabel,
  projects,
  milestones,
  tasks,
  projectMembers,
  timeEntries,
  quotes,
  invoices,
  onOpenProjectsModule,
}: EntityProjectsTabProps) {
  return (
    <SurfaceCard>
      <CardSectionHeader
        icon={FolderKanban}
        title={`Projets de ${entityLabel} (${projects.length})`}
        description="Projets rattachés à ce client CRM et reliés, le cas échéant, à un devis ou une facture sans duplication."
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onOpenProjectsModule(projects[0]?.id)}
          >
            <span>Ouvrir Projets &amp; Tâches</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          title="Aucun projet rattaché à ce client pour le moment."
          description="Créez un projet depuis le module Projets & Tâches ou à partir d’un devis accepté."
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => onOpenProjectsModule()}
            >
              Ouvrir le module Projets
            </Button>
          }
        />
      ) : (
        <div className="divide-y divide-[#E2E0D8]">
          {projects.map((project) => {
            const summary = computeProjectProgressSummary({
              projectId: project.id,
              milestones,
              tasks,
              timeEntries,
            });
            const membersCount = projectMembers.filter(
              (pm) => pm.projectId === project.id
            ).length;
            const linkedQuote = project.quoteId
              ? quotes.find((q) => q.id === project.quoteId)
              : undefined;
            const linkedInvoice = project.invoiceId
              ? invoices.find((inv) => inv.id === project.invoiceId)
              : undefined;

            return (
              <div
                key={project.id}
                className="flex flex-col gap-4 px-6 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[#FAF9F6] transition-colors"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#0E7C70] tabular-nums">
                      {project.code}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#101827]">{project.status}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#525D70] tabular-nums">
                      {project.startDate} → {project.dueDate}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#101827]">
                    {project.name}
                  </h3>
                  {project.description && (
                    <p className="text-xs text-[#525D70] line-clamp-2">
                      {project.description}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs text-[#525D70] font-mono tabular-nums">
                    <span>
                      Tâches : {summary.completedTasks}/{summary.totalTasks} (
                      {summary.progressPct}%)
                    </span>
                    <span>
                      Jalons : {summary.milestonesReached}/{summary.milestonesTotal}
                    </span>
                    <span>Équipe : {membersCount}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-[#0E7C70]" />
                      {formatHours(summary.totalHoursLogged)}
                    </span>
                    {linkedQuote && <span>Devis : {linkedQuote.number}</span>}
                    {linkedInvoice && <span>Facture : {linkedInvoice.number}</span>}
                  </div>
                </div>

                <Button
                  variant="outline-accent"
                  size="sm"
                  onClick={() => onOpenProjectsModule(project.id)}
                  className="self-start sm:self-auto"
                >
                  <span>Ouvrir le projet</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </SurfaceCard>
  );
}
