import {
  Activity,
  Building2,
  Calculator,
  CheckSquare,
  ChevronDown,
  Database,
  ExternalLink,
  FolderKanban,
  Kanban,
  LayoutGrid,
  LogOut,
  MessageSquare,
  PlusCircle,
  Receipt,
  Shield,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { CrmNavSection, Organization, TeamMember } from '../types/crm';

interface SidebarProps {
  isSupabaseMode?: boolean;
  authEmail?: string;
  organizations: Organization[];
  activeOrganizationId: string;
  onSelectOrganization: (organizationId: string) => void;
  onCreateOrganization?: () => void;
  onSignOut?: () => void;
  teamMembers: TeamMember[];
  activeUserId: string;
  onSelectUser: (memberId: string) => void;
  activeSection: CrmNavSection;
  hasActiveRecordTab: boolean;
  onSelectSection: (section: CrmNavSection) => void;
  onOpenClientPortal: () => void;
  counts: {
    companies: number;
    individuals: number;
    contacts: number;
    opportunities: number;
    interactions: number;
    tasks: number;
    billing?: number;
    projects?: number;
    accounting?: number;
  };
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  isSupabaseMode = false,
  authEmail,
  organizations,
  activeOrganizationId,
  onSelectOrganization,
  onCreateOrganization,
  onSignOut,
  teamMembers,
  activeUserId,
  onSelectUser,
  activeSection,
  hasActiveRecordTab,
  onSelectSection,
  onOpenClientPortal,
  counts,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const activeOrg = organizations.find((o) => o.id === activeOrganizationId);
  const activeUser = teamMembers.find((m) => m.id === activeUserId) ?? teamMembers[0];

  const navItems: Array<{
    id: CrmNavSection;
    label: string;
    icon: typeof LayoutGrid;
    count?: number;
    badge?: string;
  }> = [
    { id: 'overview', label: 'Tableau de bord', icon: LayoutGrid },
    { id: 'companies', label: 'Entreprises', icon: Building2, count: counts.companies },
    { id: 'individuals', label: 'Particuliers', icon: UserCheck, count: counts.individuals },
    { id: 'contacts', label: 'Contacts', icon: Users, count: counts.contacts },
    { id: 'pipeline', label: 'Prospects & Pipeline', icon: Kanban, count: counts.opportunities },
    { id: 'billing', label: 'Ventes & Facturation', icon: Receipt, count: counts.billing },
    { id: 'accounting', label: 'Comptabilité', icon: Calculator, count: counts.accounting },
    { id: 'projects', label: 'Projets & Tâches', icon: FolderKanban, count: counts.projects },
    { id: 'interactions', label: 'Interactions', icon: MessageSquare, count: counts.interactions },
    { id: 'tasks', label: 'Tâches', icon: CheckSquare, count: counts.tasks },
    {
      id: 'admin',
      label: 'Portail & Permissions',
      icon: Shield,
      badge: activeUser?.crmRole === 'Admin' ? 'Admin' : 'Restreint',
    },
    {
      id: 'status',
      label: 'État & Journaux',
      icon: Activity,
    },
  ];

  const sidebarContent = (
    <div className="flex h-full w-[264px] flex-col bg-[#101827] text-[#F4F3EF]">
      {/* Brand mark */}
      <div className="flex items-center justify-between px-5 pt-6 pb-5 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="2"
              y="2"
              width="24"
              height="24"
              rx="6"
              stroke="#32CDBB"
              strokeWidth="2"
            />
            <circle cx="14" cy="14" r="5" stroke="#F4F3EF" strokeWidth="2" />
            <path d="M18 10L22 6" stroke="#32CDBB" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            ORVEX
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fermer le menu latéral"
          className="lg:hidden rounded-md p-1.5 text-[#A9B1BE] hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Multi-organization switcher (organizationId scoping) */}
      <div className="px-4 py-3.5 border-b border-white/10 space-y-3">
        <div>
          <label
            htmlFor="orvex-org-selector"
            className="block text-[11px] font-medium text-[#A9B1BE] mb-1"
          >
            Espace organisation
          </label>
          <div className="relative">
            <select
              id="orvex-org-selector"
              value={activeOrganizationId}
              onChange={(e) => onSelectOrganization(e.target.value)}
              className="w-full appearance-none rounded-lg border border-white/15 bg-white/5 px-3 py-2 pr-8 text-xs font-medium text-white outline-none transition-colors hover:border-[#32CDBB]/60 focus-visible:border-[#32CDBB] focus-visible:ring-1 focus-visible:ring-[#32CDBB]"
            >
              {organizations.map((org) => (
                <option key={org.id} value={org.id} className="bg-[#101827] text-white">
                  {org.name}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A9B1BE]"
            />
          </div>
          {activeOrg && (
            <p className="mt-1 truncate font-mono text-[10px] text-[#A9B1BE]">
              ID : {activeOrg.id}
            </p>
          )}
          {isSupabaseMode && onCreateOrganization && (
            <button
              type="button"
              onClick={onCreateOrganization}
              className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#32CDBB] hover:underline"
            >
              <PlusCircle className="h-3 w-3" />
              <span>Nouvelle organisation / invitation</span>
            </button>
          )}
        </div>

        {/* User session section (authenticated Supabase user vs simulated demo selector) */}
        {isSupabaseMode ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#A9B1BE]">
                Compte authentifié
              </span>
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1 text-[11px] text-[#A9B1BE] hover:text-white"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Déconnexion</span>
                </button>
              )}
            </div>
            <p className="truncate text-xs font-semibold text-white">
              {activeUser?.name ?? authEmail ?? 'Collaborateur'}
            </p>
            {authEmail && (
              <p className="truncate text-[11px] text-[#A9B1BE]">{authEmail}</p>
            )}
            {activeUser && (
              <p className="text-[11px] text-[#32CDBB]">
                {activeUser.crmRole === 'Admin'
                  ? 'Rôle : Admin (configuration générale)'
                  : 'Rôle : Utilisateur (vues privées)'}
              </p>
            )}
          </div>
        ) : (
          <div>
            <label
              htmlFor="orvex-user-selector"
              className="block text-[11px] font-medium text-[#A9B1BE] mb-1"
            >
              Session simulée (sans auth réelle)
            </label>
            <div className="relative">
              <select
                id="orvex-user-selector"
                value={activeUser?.id ?? ''}
                onChange={(e) => onSelectUser(e.target.value)}
                className="w-full appearance-none rounded-lg border border-white/15 bg-white/5 px-3 py-2 pr-8 text-xs font-medium text-white outline-none transition-colors hover:border-[#32CDBB]/60 focus-visible:border-[#32CDBB] focus-visible:ring-1 focus-visible:ring-[#32CDBB]"
              >
                {teamMembers.map((member) => (
                  <option key={member.id} value={member.id} className="bg-[#101827] text-white">
                    {member.name} ({member.crmRole})
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A9B1BE]"
              />
            </div>
            {activeUser && (
              <p className="mt-1 text-[11px] text-[#32CDBB]">
                {activeUser.crmRole === 'Admin'
                  ? 'Rôle : Admin (configuration générale)'
                  : 'Rôle : Utilisateur (vues privées)'}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Primary CRM navigation */}
      <nav aria-label="Navigation CRM" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto orvex-scroll">
        <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[#A9B1BE]">
          Module CRM interne
        </p>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = !hasActiveRecordTab && activeSection === item.id;
          const isContextSection = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              className={`group flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#32CDBB]/15 text-white'
                  : isContextSection
                    ? 'bg-white/5 text-white'
                    : 'text-[#A9B1BE] hover:bg-white/5 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive
                      ? 'text-[#32CDBB]'
                      : 'text-[#A9B1BE] group-hover:text-white'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' ? (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive ? 'text-[#32CDBB]' : 'text-[#A9B1BE]'
                  }`}
                >
                  {item.count}
                </span>
              ) : item.badge ? (
                <span className="text-[11px] text-[#A9B1BE]">{item.badge}</span>
              ) : null}
            </button>
          );
        })}

        <div className="pt-4">
          <button
            type="button"
            onClick={() => {
              onOpenClientPortal();
              onCloseMobile();
            }}
            className="flex w-full items-center justify-between rounded-lg border border-[#32CDBB]/40 bg-[#32CDBB]/10 px-3 py-2.5 text-xs font-semibold text-[#32CDBB] hover:bg-[#32CDBB]/20 transition-colors whitespace-nowrap"
          >
            <span>Ouvrir le portail client</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </nav>

      {/* Clear Sample Data notice vs Connected Supabase badge */}
      <div className="px-4 py-3.5 border-t border-white/10">
        <div className="rounded-lg border border-[#32CDBB]/35 bg-[#32CDBB]/10 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#32CDBB]">
            <Database className="h-3.5 w-3.5 shrink-0" />
            <span>{isSupabaseMode ? 'Supabase connecté' : 'Données d’exemple'}</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[#A9B1BE]">
            {isSupabaseMode
              ? 'PostgreSQL, Auth et sécurité par ligne (RLS) actifs.'
              : 'Permissions simulées sans auth réelle, ni base de données ni Firebase.'}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent lateral navigation */}
      <aside className="hidden lg:block shrink-0 border-r border-[#101827]">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#101827]/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full shadow-2xl">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
