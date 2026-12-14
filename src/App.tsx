import { useCallback, useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { CreateEntityModal, CreateModalKind } from './components/CreateEntityModal';
import {
  CompaniesDirectoryView,
  ContactsDirectoryView,
  IndividualsDirectoryView,
} from './components/DirectoryViews';
import { OverviewView } from './components/OverviewView';
import { RecordSheet } from './components/RecordSheet';
import { RecordTabsBar } from './components/RecordTabsBar';
import { Sidebar } from './components/Sidebar';
import { crmRepository } from './services/crmRepository';
import {
  Company,
  Contact,
  ContactCompanyLink,
  CreateCompanyInput,
  CreateContactCompanyLinkInput,
  CreateContactInput,
  CreateIndividualInput,
  CreateInteractionInput,
  CrmInteraction,
  CrmNavSection,
  Individual,
  OpenRecordTab,
  Organization,
  RecordEntityType,
} from './types/crm';

export default function App() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeOrganizationId, setActiveOrganizationId] = useState<string>('org_orvex_paris');

  const [companies, setCompanies] = useState<Company[]>([]);
  const [individuals, setIndividuals] = useState<Individual[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [links, setLinks] = useState<ContactCompanyLink[]>([]);
  const [interactions, setInteractions] = useState<CrmInteraction[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeSection, setActiveSection] = useState<CrmNavSection>('overview');
  const [openTabs, setOpenTabs] = useState<OpenRecordTab[]>([]);
  const [activeTabKey, setActiveTabKey] = useState<string | null>(null);

  const [createModalKind, setCreateModalKind] = useState<CreateModalKind>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadOrganizationData = useCallback(async (orgId: string) => {
    setLoading(true);
    try {
      const [orgs, comps, inds, conts, lnks, ints] = await Promise.all([
        crmRepository.listOrganizations(),
        crmRepository.listCompanies(orgId),
        crmRepository.listIndividuals(orgId),
        crmRepository.listContacts(orgId),
        crmRepository.listAllLinks(orgId),
        crmRepository.listInteractions(orgId),
      ]);
      setOrganizations(orgs);
      setCompanies(comps);
      setIndividuals(inds);
      setContacts(conts);
      setLinks(lnks);
      setInteractions(ints);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrganizationData(activeOrganizationId);
  }, [activeOrganizationId, loadOrganizationData]);

  const handleSelectOrganization = (orgId: string) => {
    setActiveOrganizationId(orgId);
    // Clear open record tabs from the previous tenant to enforce organization isolation
    setOpenTabs([]);
    setActiveTabKey(null);
  };

  const handleSelectSection = (section: CrmNavSection) => {
    setActiveSection(section);
    setActiveTabKey(null);
  };

  const handleOpenRecord = (
    entityType: RecordEntityType,
    entityId: string,
    label: string,
    sublabel: string
  ) => {
    const key = `${entityType}:${entityId}`;
    setOpenTabs((prev) => {
      if (prev.some((t) => t.key === key)) {
        return prev;
      }
      return [...prev, { key, entityType, entityId, label, sublabel }];
    });
    setActiveTabKey(key);
  };

  const handleCloseTab = (key: string) => {
    setOpenTabs((prev) => {
      const idx = prev.findIndex((t) => t.key === key);
      const next = prev.filter((t) => t.key !== key);
      if (activeTabKey === key) {
        const fallback = next[idx] ?? next[idx - 1] ?? null;
        setActiveTabKey(fallback ? fallback.key : null);
      }
      return next;
    });
  };

  const handleCloseAllTabs = () => {
    setOpenTabs([]);
    setActiveTabKey(null);
  };

  const handleCreateCompany = async (input: CreateCompanyInput) => {
    const created = await crmRepository.createCompany(input);
    await loadOrganizationData(activeOrganizationId);
    handleOpenRecord('company', created.id, created.name, 'Entreprise');
  };

  const handleCreateIndividual = async (input: CreateIndividualInput) => {
    const created = await crmRepository.createIndividual(input);
    await loadOrganizationData(activeOrganizationId);
    handleOpenRecord(
      'individual',
      created.id,
      `${created.firstName} ${created.lastName}`,
      'Particulier'
    );
  };

  const handleCreateContact = async (input: CreateContactInput) => {
    const created = await crmRepository.createContact(input);
    await loadOrganizationData(activeOrganizationId);
    handleOpenRecord(
      'contact',
      created.id,
      `${created.firstName} ${created.lastName}`,
      'Contact'
    );
  };

  const handleLinkContactToCompany = async (input: CreateContactCompanyLinkInput) => {
    await crmRepository.linkContactToCompany(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleRemoveLink = async (linkId: string) => {
    await crmRepository.removeContactCompanyLink(activeOrganizationId, linkId);
    await loadOrganizationData(activeOrganizationId);
  };

  const handleCreateInteraction = async (input: CreateInteractionInput) => {
    await crmRepository.createInteraction(input);
    await loadOrganizationData(activeOrganizationId);
  };

  const activeOrganization = organizations.find((o) => o.id === activeOrganizationId);
  const activeTab = openTabs.find((t) => t.key === activeTabKey) ?? null;

  const sectionTitle: Record<CrmNavSection, string> = {
    overview: 'Vue d’ensemble',
    companies: 'Entreprises',
    individuals: 'Particuliers',
    contacts: 'Contacts',
  };

  return (
    <div className="flex min-h-screen bg-[#F4F3EF] text-[#101827]">
      <Sidebar
        organizations={organizations}
        activeOrganizationId={activeOrganizationId}
        onSelectOrganization={handleSelectOrganization}
        activeSection={activeSection}
        hasActiveRecordTab={activeTab !== null}
        onSelectSection={handleSelectSection}
        counts={{
          companies: companies.length,
          individuals: individuals.length,
          contacts: contacts.length,
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Workspace Bar */}
        <header className="flex items-center justify-between gap-4 border-b border-[#E2E0D8] bg-white px-4 py-3.5 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu latéral"
              className="lg:hidden rounded-md border border-[#E2E0D8] p-2 text-[#101827] hover:bg-[#F4F3EF]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="font-semibold text-[#101827] truncate">
                {activeOrganization?.name ?? 'ORVEX'}
              </span>
              <span className="text-[#A9B1BE]" aria-hidden="true">
                /
              </span>
              <span className="text-[#525D70] truncate">
                {activeTab ? activeTab.label : sectionTitle[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-medium text-[#0E7C70] border border-[#32CDBB]/60 bg-[#32CDBB]/12 rounded-md px-2.5 py-1 whitespace-nowrap">
              Données d’exemple
            </span>
          </div>
        </header>

        {/* Workspace Open Record Tabs Strip */}
        <RecordTabsBar
          activeSection={activeSection}
          openTabs={openTabs}
          activeTabKey={activeTabKey}
          onSelectDirectory={() => setActiveTabKey(null)}
          onSelectTab={(key) => setActiveTabKey(key)}
          onCloseTab={handleCloseTab}
          onCloseAllTabs={handleCloseAllTabs}
        />

        {/* Main CRM Viewport */}
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-7">
          <div className="mx-auto max-w-[1220px]">
            {loading && organizations.length === 0 ? (
              <div className="space-y-4">
                <div className="h-8 w-56 rounded-lg bg-[#E2E0D8]/60" />
                <div className="h-64 rounded-xl border border-[#E2E0D8] bg-white" />
              </div>
            ) : activeTab ? (
              <RecordSheet
                tab={activeTab}
                organizationId={activeOrganizationId}
                companies={companies}
                individuals={individuals}
                contacts={contacts}
                links={links}
                interactions={interactions}
                onBackToList={() => setActiveTabKey(null)}
                onOpenRecord={handleOpenRecord}
                onLinkContactToCompany={handleLinkContactToCompany}
                onRemoveLink={handleRemoveLink}
                onCreateInteraction={handleCreateInteraction}
              />
            ) : activeSection === 'overview' && activeOrganization ? (
              <OverviewView
                organization={activeOrganization}
                companies={companies}
                individuals={individuals}
                contacts={contacts}
                links={links}
                interactions={interactions}
                onNavigateSection={handleSelectSection}
                onOpenRecord={handleOpenRecord}
              />
            ) : activeSection === 'companies' ? (
              <CompaniesDirectoryView
                companies={companies}
                links={links}
                onOpenRecord={handleOpenRecord}
                onCreateClick={() => setCreateModalKind('company')}
              />
            ) : activeSection === 'individuals' ? (
              <IndividualsDirectoryView
                individuals={individuals}
                onOpenRecord={handleOpenRecord}
                onCreateClick={() => setCreateModalKind('individual')}
              />
            ) : (
              <ContactsDirectoryView
                contacts={contacts}
                companies={companies}
                links={links}
                onOpenRecord={handleOpenRecord}
                onCreateClick={() => setCreateModalKind('contact')}
              />
            )}
          </div>
        </main>
      </div>

      <CreateEntityModal
        kind={createModalKind}
        organizationId={activeOrganizationId}
        companies={companies}
        onClose={() => setCreateModalKind(null)}
        onCreateCompany={handleCreateCompany}
        onCreateIndividual={handleCreateIndividual}
        onCreateContact={handleCreateContact}
      />
    </div>
  );
}
