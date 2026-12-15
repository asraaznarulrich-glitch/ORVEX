import { Building2, LayoutList, UserCheck, Users, X } from 'lucide-react';
import { CrmNavSection, OpenRecordTab } from '../types/crm';

interface RecordTabsBarProps {
  activeSection: CrmNavSection;
  openTabs: OpenRecordTab[];
  activeTabKey: string | null;
  onSelectDirectory: () => void;
  onSelectTab: (key: string) => void;
  onCloseTab: (key: string) => void;
  onCloseAllTabs: () => void;
}

const SECTION_LABELS: Record<CrmNavSection, string> = {
  overview: 'Tableau de bord',
  companies: 'Liste : Entreprises',
  individuals: 'Liste : Particuliers',
  contacts: 'Liste : Contacts',
  pipeline: 'Prospects & Pipeline',
  billing: 'Ventes & Facturation',
  accounting: 'Comptabilité simple',
  projects: 'Projets & Tâches',
  interactions: 'Interactions',
  tasks: 'Tâches CRM',
  admin: 'Portail & Permissions',
  status: 'État & Journaux',
};

export function RecordTabsBar({
  activeSection,
  openTabs,
  activeTabKey,
  onSelectDirectory,
  onSelectTab,
  onCloseTab,
  onCloseAllTabs,
}: RecordTabsBarProps) {
  const getIcon = (type: OpenRecordTab['entityType']) => {
    switch (type) {
      case 'company':
        return Building2;
      case 'individual':
        return UserCheck;
      case 'contact':
        return Users;
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 border-b border-[#E2E0D8] bg-[#FAF9F6] px-4 lg:px-6">
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto orvex-scroll py-1.5">
        {/* Directory root tab */}
        <button
          type="button"
          onClick={onSelectDirectory}
          className={`relative flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeTabKey === null
              ? 'bg-white text-[#101827] border border-[#E2E0D8] shadow-[0_1px_2px_rgba(16,24,39,0.04)]'
              : 'text-[#525D70] hover:text-[#101827] hover:bg-white/60 border border-transparent'
          }`}
        >
          <LayoutList className="h-3.5 w-3.5 shrink-0 text-[#0E7C70]" />
          <span>{SECTION_LABELS[activeSection]}</span>
          {activeTabKey === null && (
            <span
              aria-hidden="true"
              className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#32CDBB]"
            />
          )}
        </button>

        {/* Open record tabs */}
        {openTabs.map((tab) => {
          const Icon = getIcon(tab.entityType);
          const isActive = activeTabKey === tab.key;
          return (
            <div
              key={tab.key}
              className={`relative group flex items-center rounded-md border transition-colors shrink-0 ${
                isActive
                  ? 'bg-white text-[#101827] border-[#E2E0D8] shadow-[0_1px_2px_rgba(16,24,39,0.04)]'
                  : 'bg-transparent text-[#525D70] border-transparent hover:bg-white/60 hover:text-[#101827]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectTab(tab.key)}
                className="flex items-center gap-2 py-2 pl-3 pr-2 text-xs font-medium whitespace-nowrap"
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isActive ? 'text-[#0E7C70]' : 'text-[#525D70]'
                  }`}
                />
                <span className="max-w-[160px] truncate">{tab.label}</span>
                <span className="text-[11px] text-[#525D70] font-normal hidden sm:inline">
                  · {tab.sublabel}
                </span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.key);
                }}
                aria-label={`Fermer la fiche ${tab.label}`}
                className="mr-1.5 rounded p-1 text-[#525D70] hover:bg-[#F4F3EF] hover:text-[#101827] transition-colors"
              >
                <X className="h-3 w-3" />
              </button>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#32CDBB]"
                />
              )}
            </div>
          );
        })}
      </div>

      {openTabs.length > 1 && (
        <button
          type="button"
          onClick={onCloseAllTabs}
          className="text-xs font-medium text-[#525D70] hover:text-[#101827] whitespace-nowrap shrink-0 py-1.5 px-2 transition-colors"
        >
          Fermer les onglets
        </button>
      )}
    </div>
  );
}
