import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Building2,
  CheckCircle2,
  FileText,
  Package,
  Plus,
  Receipt,
  Settings,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  computeBillingOverviewMetrics,
  computeDocumentTotals,
  computeInvoiceFinancialSummary,
  formatBillingMoney,
} from '../services/billingMath';
import {
  BillingLineItem,
  CatalogItem,
  CatalogItemType,
  CreateCatalogItemInput,
  CreateInvoiceInput,
  CreateQuoteInput,
  Invoice,
  InvoiceStatus,
  ManualPayment,
  ManualPaymentMethod,
  OrganizationBillingSettings,
  Quote,
  QuoteStatus,
  RecordManualPaymentInput,
} from '../types/billing';
import {
  Company,
  Contact,
  ContactCompanyLink,
  Individual,
  InteractionScope,
  Opportunity,
  RecordEntityType,
} from '../types/crm';
import {
  AlertBanner,
  Button,
  CardSectionHeader,
  EmptyState,
  FormField,
  ModalDialog,
  PageHeader,
  SegmentedControl,
  StatTile,
  SurfaceCard,
  compactSelectClass,
  inputBaseClass,
  selectBaseClass,
} from './ui/DesignSystem';

interface BillingViewProps {
  organizationId: string;
  organizationName: string;
  settings: OrganizationBillingSettings;
  catalog: CatalogItem[];
  quotes: Quote[];
  invoices: Invoice[];
  payments: ManualPayment[];
  companies: Company[];
  contacts: Contact[];
  individuals: Individual[];
  links: ContactCompanyLink[];
  opportunities: Opportunity[];
  onOpenRecord: (
    entityType: RecordEntityType,
    entityId: string,
    label: string,
    sublabel: string
  ) => void;
  onUpdateSettings: (next: OrganizationBillingSettings) => Promise<void>;
  onCreateCatalogItem: (input: CreateCatalogItemInput) => Promise<void>;
  onToggleCatalogItem: (catalogItemId: string, isActive: boolean) => Promise<void>;
  onCreateQuote: (input: CreateQuoteInput) => Promise<void>;
  onCreateQuoteFromOpportunity: (opportunityId: string) => Promise<void>;
  onUpdateQuoteStatus: (quoteId: string, status: QuoteStatus) => Promise<void>;
  onConvertQuoteToInvoice: (quoteId: string) => Promise<void>;
  onCreateInvoice: (input: CreateInvoiceInput) => Promise<void>;
  onUpdateInvoiceStatus: (
    invoiceId: string,
    status: 'Brouillon' | 'Envoyée' | 'En retard'
  ) => Promise<void>;
  onRecordManualPayment: (input: RecordManualPaymentInput) => Promise<void>;
  onCreateProjectFromQuote?: (quoteId: string) => Promise<void>;
}

type BillingSubTab = 'quotes' | 'invoices' | 'catalog' | 'settings';

type DraftLine = Omit<BillingLineItem, 'id'>;

const INVOICE_STATUS_TEXT_COLOR: Record<InvoiceStatus, string> = {
  Brouillon: 'text-[#525D70]',
  Envoyée: 'text-[#101827]',
  'Partiellement payée': 'text-amber-700',
  Payée: 'text-[#0E7C70]',
  'En retard': 'text-red-700',
};

const QUOTE_STATUS_TEXT_COLOR: Record<QuoteStatus, string> = {
  Brouillon: 'text-[#525D70]',
  Envoyé: 'text-[#101827]',
  Accepté: 'text-[#0E7C70]',
  Refusé: 'text-red-700',
  Converti: 'text-[#0E7C70]',
};

export function BillingView({
  organizationId,
  organizationName,
  settings,
  catalog,
  quotes,
  invoices,
  payments,
  companies,
  contacts,
  individuals,
  links,
  opportunities,
  onOpenRecord,
  onUpdateSettings,
  onCreateCatalogItem,
  onToggleCatalogItem,
  onCreateQuote,
  onCreateQuoteFromOpportunity,
  onUpdateQuoteStatus,
  onConvertQuoteToInvoice,
  onCreateInvoice,
  onUpdateInvoiceStatus,
  onRecordManualPayment,
  onCreateProjectFromQuote,
}: BillingViewProps) {
  const [subTab, setSubTab] = useState<BillingSubTab>('quotes');
  const [segmentFilter, setSegmentFilter] = useState<'Tous' | InteractionScope>('Tous');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<'Toutes' | InvoiceStatus>(
    'Toutes'
  );
  const [catalogFilter, setCatalogFilter] = useState<'Tous' | CatalogItemType>('Tous');

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Settings form state
  const [draftSettings, setDraftSettings] =
    useState<OrganizationBillingSettings>(settings);

  // Create Catalog modal
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [catSku, setCatSku] = useState('');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catType, setCatType] = useState<CatalogItemType>('Service');
  const [catPrice, setCatPrice] = useState('0');
  const [catUnit, setCatUnit] = useState('unité');
  const [catTax, setCatTax] = useState(String(settings.defaultTaxRatePct));
  const [catError, setCatError] = useState<string | null>(null);

  // Create Quote / Invoice modal
  const [docModalKind, setDocModalKind] = useState<'quote' | 'invoice' | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docSegment, setDocSegment] = useState<InteractionScope>('B2B');
  const [docCompanyId, setDocCompanyId] = useState(companies[0]?.id ?? '');
  const [docContactId, setDocContactId] = useState('');
  const [docIndividualId, setDocIndividualId] = useState(individuals[0]?.id ?? '');
  const [docOpportunityId, setDocOpportunityId] = useState('');
  const [docIssueDate, setDocIssueDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [docDueOrValidDate, setDocDueOrValidDate] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [docLines, setDocLines] = useState<DraftLine[]>([]);
  const [docCatalogPickId, setDocCatalogPickId] = useState('');
  const [docError, setDocError] = useState<string | null>(null);

  // Manual Payment modal
  const [paymentInvoiceId, setPaymentInvoiceId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] =
    useState<ManualPaymentMethod>('Virement bancaire');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState<string | null>(null);

  // Inspect document detail modal
  const [inspectDoc, setInspectDoc] = useState<
    { type: 'quote'; quote: Quote } | { type: 'invoice'; invoice: Invoice } | null
  >(null);

  // Sync state when switching organizations
  useEffect(() => {
    setDraftSettings(settings);
    setCatTax(String(settings.defaultTaxRatePct));
  }, [settings]);

  useEffect(() => {
    const nextComp = companies.some((c) => c.id === docCompanyId)
      ? docCompanyId
      : (companies[0]?.id ?? '');
    setDocCompanyId(nextComp);
    const validCont = links.some(
      (l) => l.companyId === nextComp && l.contactId === docContactId
    );
    if (!validCont) {
      setDocContactId(links.find((l) => l.companyId === nextComp)?.contactId ?? '');
    }
    const nextInd = individuals.some((i) => i.id === docIndividualId)
      ? docIndividualId
      : (individuals[0]?.id ?? '');
    setDocIndividualId(nextInd);
    setActionError(null);
    setActionSuccess(null);
  }, [organizationId, companies, individuals, links, docCompanyId, docContactId, docIndividualId]);

  const metrics = useMemo(
    () =>
      computeBillingOverviewMetrics({
        currencyCode: settings.currencyCode,
        catalog,
        quotes,
        invoices,
        payments,
      }),
    [settings.currencyCode, catalog, quotes, invoices, payments]
  );

  const invoiceSummaries = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeInvoiceFinancialSummary>>();
    for (const inv of invoices) {
      map.set(inv.id, computeInvoiceFinancialSummary(inv, payments));
    }
    return map;
  }, [invoices, payments]);

  const filteredQuotes = useMemo(() => {
    return quotes.filter(
      (q) => segmentFilter === 'Tous' || q.segment === segmentFilter
    );
  }, [quotes, segmentFilter]);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const segOk = segmentFilter === 'Tous' || inv.segment === segmentFilter;
      const summary = invoiceSummaries.get(inv.id);
      const statusOk =
        invoiceStatusFilter === 'Toutes' ||
        summary?.effectiveStatus === invoiceStatusFilter;
      return segOk && statusOk;
    });
  }, [invoices, segmentFilter, invoiceStatusFilter, invoiceSummaries]);

  const filteredCatalog = useMemo(() => {
    return catalog.filter(
      (item) => catalogFilter === 'Tous' || item.itemType === catalogFilter
    );
  }, [catalog, catalogFilter]);

  const companyLinkedContacts = useMemo(() => {
    const linkedIds = links
      .filter((l) => l.companyId === docCompanyId)
      .map((l) => l.contactId);
    return contacts.filter((c) => linkedIds.includes(c.id));
  }, [links, docCompanyId, contacts]);

  const activeCatalogItems = useMemo(
    () => catalog.filter((c) => c.isActive),
    [catalog]
  );

  const docLiveTotals = useMemo(
    () =>
      computeDocumentTotals(
        docLines.map((l, idx) => ({ ...l, id: `preview_${idx}` }))
      ),
    [docLines]
  );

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
  const getOpportunityTitle = (id?: string) =>
    opportunities.find((o) => o.id === id)?.title ?? '';

  const renderClientCell = (doc: {
    segment: InteractionScope;
    companyId?: string;
    contactId?: string;
    individualId?: string;
  }) => {
    if (doc.segment === 'B2B' && doc.companyId) {
      return (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-[#0E7C70]" />
            <button
              type="button"
              onClick={() =>
                onOpenRecord(
                  'company',
                  doc.companyId!,
                  getCompanyName(doc.companyId),
                  'Entreprise'
                )
              }
              className="font-semibold text-[#101827] hover:text-[#0E7C70] hover:underline truncate text-left"
            >
              {getCompanyName(doc.companyId)}
            </button>
          </div>
          {doc.contactId && (
            <button
              type="button"
              onClick={() =>
                onOpenRecord(
                  'contact',
                  doc.contactId!,
                  getContactName(doc.contactId),
                  'Contact'
                )
              }
              className="mt-0.5 block text-[11px] text-[#525D70] hover:text-[#0E7C70] hover:underline truncate text-left"
            >
              B2B · {getContactName(doc.contactId)}
            </button>
          )}
        </div>
      );
    }
    if (doc.individualId) {
      return (
        <div className="flex items-center gap-1.5 text-xs min-w-0">
          <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#0E7C70]" />
          <button
            type="button"
            onClick={() =>
              onOpenRecord(
                'individual',
                doc.individualId!,
                getIndividualName(doc.individualId),
                'Particulier'
              )
            }
            className="font-semibold text-[#101827] hover:text-[#0E7C70] hover:underline truncate text-left"
          >
            {getIndividualName(doc.individualId)}
          </button>
        </div>
      );
    }
    return <span className="text-xs text-[#525D70]">—</span>;
  };

  const addDaysIso = (iso: string, days: number) => {
    const dt = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(dt.getTime())) return iso;
    dt.setUTCDate(dt.getUTCDate() + days);
    return dt.toISOString().slice(0, 10);
  };

  const openDocumentModal = (kind: 'quote' | 'invoice') => {
    const today = new Date().toISOString().slice(0, 10);
    setDocError(null);
    setDocTitle('');
    setDocSegment('B2B');
    const comp = companies[0]?.id ?? '';
    setDocCompanyId(comp);
    setDocContactId(links.find((l) => l.companyId === comp)?.contactId ?? '');
    setDocIndividualId(individuals[0]?.id ?? '');
    setDocOpportunityId('');
    setDocIssueDate(today);
    setDocDueOrValidDate(addDaysIso(today, settings.paymentTermsDays || 30));
    setDocNotes('');
    const firstCatalog = activeCatalogItems[0];
    setDocCatalogPickId(firstCatalog?.id ?? '');
    setDocLines(
      firstCatalog
        ? [
            {
              catalogItemId: firstCatalog.id,
              description: firstCatalog.name,
              quantity: 1,
              unitPriceExclTax: firstCatalog.unitPriceExclTax,
              discountPct: 0,
              taxRatePct: firstCatalog.taxRatePct,
            },
          ]
        : [
            {
              description: '',
              quantity: 1,
              unitPriceExclTax: 0,
              discountPct: 0,
              taxRatePct: settings.defaultTaxRatePct,
            },
          ]
    );
    setDocModalKind(kind);
  };

  const handleApplyOpportunity = (oppId: string) => {
    setDocOpportunityId(oppId);
    const opp = opportunities.find((o) => o.id === oppId);
    if (!opp) return;
    setDocTitle(opp.title);
    setDocSegment(opp.segment);
    if (opp.segment === 'B2B') {
      setDocCompanyId(opp.companyId ?? companies[0]?.id ?? '');
      setDocContactId(
        opp.contactId ??
          links.find((l) => l.companyId === opp.companyId)?.contactId ??
          ''
      );
    } else {
      setDocIndividualId(opp.individualId ?? individuals[0]?.id ?? '');
    }
    setDocLines([
      {
        description: opp.title,
        quantity: 1,
        unitPriceExclTax: opp.amountEur,
        discountPct: 0,
        taxRatePct: settings.defaultTaxRatePct,
      },
    ]);
  };

  const handleAddCatalogLine = () => {
    const item = catalog.find((c) => c.id === docCatalogPickId);
    if (!item) return;
    setDocLines((prev) => [
      ...prev,
      {
        catalogItemId: item.id,
        description: item.name,
        quantity: 1,
        unitPriceExclTax: item.unitPriceExclTax,
        discountPct: 0,
        taxRatePct: item.taxRatePct,
      },
    ]);
  };

  const handleAddBlankLine = () => {
    setDocLines((prev) => [
      ...prev,
      {
        description: '',
        quantity: 1,
        unitPriceExclTax: 0,
        discountPct: 0,
        taxRatePct: settings.defaultTaxRatePct,
      },
    ]);
  };

  const handleSubmitDoc = async (e: FormEvent) => {
    e.preventDefault();
    setDocError(null);
    setActionError(null);
    setActionSuccess(null);
    try {
      if (docModalKind === 'quote') {
        await onCreateQuote({
          organizationId,
          title: docTitle.trim(),
          segment: docSegment,
          companyId: docSegment === 'B2B' ? docCompanyId : undefined,
          contactId: docSegment === 'B2B' && docContactId ? docContactId : undefined,
          individualId: docSegment === 'B2C' ? docIndividualId : undefined,
          opportunityId: docOpportunityId || undefined,
          issueDate: docIssueDate,
          validUntil: docDueOrValidDate,
          status: 'Brouillon',
          lines: docLines,
          notes: docNotes,
        });
        setSubTab('quotes');
        setActionSuccess('Devis créé dans le module Ventes.');
      } else if (docModalKind === 'invoice') {
        await onCreateInvoice({
          organizationId,
          title: docTitle.trim(),
          segment: docSegment,
          companyId: docSegment === 'B2B' ? docCompanyId : undefined,
          contactId: docSegment === 'B2B' && docContactId ? docContactId : undefined,
          individualId: docSegment === 'B2C' ? docIndividualId : undefined,
          opportunityId: docOpportunityId || undefined,
          issueDate: docIssueDate,
          dueDate: docDueOrValidDate,
          status: 'Brouillon',
          lines: docLines,
          notes: docNotes,
        });
        setSubTab('invoices');
        setActionSuccess('Facture brouillon créée.');
      }
      setDocModalKind(null);
    } catch (err) {
      setDocError(
        err instanceof Error ? err.message : 'Erreur lors de la création du document.'
      );
    }
  };

  const handleQuoteStatus = async (quoteId: string, nextStatus: QuoteStatus) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await onUpdateQuoteStatus(quoteId, nextStatus);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Impossible de modifier le statut du devis.'
      );
    }
  };

  const handleConvertQuote = async (quoteId: string) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await onConvertQuoteToInvoice(quoteId);
      setActionSuccess('Devis accepté transformé en facture avec succès.');
      setSubTab('invoices');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Transformation en facture impossible.'
      );
    }
  };

  const handleInvoiceStatus = async (
    invoiceId: string,
    status: 'Brouillon' | 'Envoyée' | 'En retard'
  ) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await onUpdateInvoiceStatus(invoiceId, status);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Impossible de mettre à jour la facture.'
      );
    }
  };

  const openPaymentModal = (invoice: Invoice) => {
    const summary = invoiceSummaries.get(invoice.id);
    setPayError(null);
    setPayAmount(summary ? String(summary.balanceDue) : '');
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayMethod('Virement bancaire');
    setPayRef('');
    setPayNote('');
    setPaymentInvoiceId(invoice.id);
  };

  const handleSubmitPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!paymentInvoiceId) return;
    setPayError(null);
    setActionError(null);
    setActionSuccess(null);
    try {
      await onRecordManualPayment({
        organizationId,
        invoiceId: paymentInvoiceId,
        amount: Number(payAmount),
        paidAt: payDate,
        method: payMethod,
        reference: payRef,
        note: payNote,
      });
      setPaymentInvoiceId(null);
      setActionSuccess('Paiement saisi à la main et solde de facture mis à jour.');
    } catch (err) {
      setPayError(
        err instanceof Error ? err.message : 'Erreur lors de la saisie du paiement.'
      );
    }
  };

  const handleCreateCatalogSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCatError(null);
    try {
      await onCreateCatalogItem({
        organizationId,
        sku: catSku,
        name: catName,
        description: catDesc,
        itemType: catType,
        unitPriceExclTax: Number(catPrice),
        unitLabel: catUnit,
        taxRatePct: Number(catTax),
      });
      setCatalogModalOpen(false);
      setCatSku('');
      setCatName('');
      setCatDesc('');
      setCatPrice('0');
      setActionSuccess('Article ajouté au catalogue.');
    } catch (err) {
      setCatError(
        err instanceof Error ? err.message : 'Erreur lors de l’ajout au catalogue.'
      );
    }
  };

  const handleSaveSettingsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    try {
      await onUpdateSettings(draftSettings);
      setActionSuccess(
        `Paramètres de facturation enregistrés pour ${organizationName} (${draftSettings.currencyCode.toUpperCase()} · ${draftSettings.taxLabel} ${draftSettings.defaultTaxRatePct}%).`
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer les paramètres de facturation.'
      );
    }
  };

  const activePaymentInvoice = paymentInvoiceId
    ? invoices.find((i) => i.id === paymentInvoiceId)
    : null;
  const activePaymentSummary = activePaymentInvoice
    ? invoiceSummaries.get(activePaymentInvoice.id)
    : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Ventes & Facturation · Devise : ${settings.currencyCode} · Taxe par défaut : ${settings.taxLabel} ${settings.defaultTaxRatePct}%`}
        title="Catalogue, devis, factures & paiements"
        description="Module adossé aux clients B2B/B2C et opportunités du CRM sans duplication ni paiement en ligne."
        actions={
          <>
            <Button variant="secondary" onClick={() => openDocumentModal('quote')}>
              <Plus className="h-3.5 w-3.5 text-[#0E7C70]" />
              <span>Nouveau devis</span>
            </Button>
            <Button variant="primary" onClick={() => openDocumentModal('invoice')}>
              <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
              <span>Nouvelle facture</span>
            </Button>
          </>
        }
      />

      {/* Financial KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Total facturé TTC"
          value={formatBillingMoney(metrics.totalInvoicedInclTax, settings.currencyCode)}
          sublabel={`${metrics.invoicesCount} factures (hors brouillons dans le total)`}
          icon={Receipt}
          onClick={() => setSubTab('invoices')}
        />
        <StatTile
          label="Encaissé (saisie manuelle)"
          value={formatBillingMoney(metrics.totalPaid, settings.currencyCode)}
          sublabel="Paiements totaux ou partiels saisis à la main"
          icon={Banknote}
          onClick={() => setSubTab('invoices')}
        />
        <StatTile
          label="Reste à encaisser"
          value={formatBillingMoney(metrics.totalOutstanding, settings.currencyCode)}
          sublabel={
            metrics.overdueCount > 0
              ? `${metrics.overdueCount} en retard (${formatBillingMoney(metrics.overdueAmount, settings.currencyCode)})`
              : 'Aucune facture en retard'
          }
          icon={CheckCircle2}
          onClick={() => {
            setSubTab('invoices');
            if (metrics.overdueCount > 0) setInvoiceStatusFilter('En retard');
          }}
        />
        <StatTile
          label="Devis actifs TTC"
          value={formatBillingMoney(metrics.openQuotesTotalInclTax, settings.currencyCode)}
          sublabel={`${metrics.acceptedQuotesCount} accepté(s) prêt(s) à facturer`}
          icon={FileText}
          onClick={() => setSubTab('quotes')}
        />
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl
          ariaLabel="Sections Ventes et Facturation"
          value={subTab}
          options={[
            { value: 'quotes', label: `Devis (${quotes.length})` },
            { value: 'invoices', label: `Factures & Paiements (${invoices.length})` },
            { value: 'catalog', label: `Catalogue (${catalog.length})` },
            { value: 'settings', label: 'Devise & Taxes' },
          ]}
          onChange={setSubTab}
        />

        {(subTab === 'quotes' || subTab === 'invoices') && (
          <SegmentedControl
            ariaLabel="Filtrer par périmètre client"
            value={segmentFilter}
            options={[
              { value: 'Tous', label: 'Tous' },
              { value: 'B2B', label: 'B2B' },
              { value: 'B2C', label: 'B2C' },
            ]}
            onChange={setSegmentFilter}
          />
        )}
      </div>

      {actionError && <AlertBanner tone="error">{actionError}</AlertBanner>}
      {actionSuccess && <AlertBanner tone="success">{actionSuccess}</AlertBanner>}

      {/* =====================================================================
       * TAB 1 : DEVIS (CREABLES DEPUIS LE CRM / OPPORTUNITÉS + CONVERSION)
       * ==================================================================== */}
      {subTab === 'quotes' && (
        <SurfaceCard>
          <CardSectionHeader
            title="Devis clients (B2B & B2C)"
            description="Créez un devis depuis une opportunité CRM ou directement, puis transformez tout devis « Accepté » en facture."
            action={
              opportunities.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Créer un devis depuis une opportunité CRM"
                    defaultValue=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      void onCreateQuoteFromOpportunity(e.target.value)
                        .then(() =>
                          setActionSuccess(
                            'Devis généré depuis l’opportunité CRM sélectionnée.'
                          )
                        )
                        .catch((err) =>
                          setActionError(
                            err instanceof Error
                              ? err.message
                              : 'Erreur lors de la génération.'
                          )
                        );
                      e.target.value = '';
                    }}
                    className={compactSelectClass}
                  >
                    <option value="">+ Devis depuis une opportunité CRM...</option>
                    {opportunities.map((opp) => (
                      <option key={opp.id} value={opp.id}>
                        {opp.title} ({opp.segment})
                      </option>
                    ))}
                  </select>
                </div>
              ) : undefined
            }
          />

          {filteredQuotes.length === 0 ? (
            <EmptyState
              title="Aucun devis dans cette vue."
              description="Créez un devis libre ou générez-le depuis une opportunité du pipeline CRM."
              action={
                <Button onClick={() => openDocumentModal('quote')}>
                  <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
                  <span>Créer un devis</span>
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto orvex-scroll">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E0D8] bg-[#FAF9F6] text-[12px] font-medium text-[#525D70]">
                    <th className="py-2.5 pl-5 pr-4">Numéro &amp; Intitulé</th>
                    <th className="py-2.5 px-4">Client CRM</th>
                    <th className="py-2.5 px-4">Émission / Validité</th>
                    <th className="py-2.5 px-4 text-right">Total HT</th>
                    <th className="py-2.5 px-4 text-right">Total TTC</th>
                    <th className="py-2.5 px-4">Statut</th>
                    <th className="py-2.5 pl-4 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0D8] text-sm">
                  {filteredQuotes.map((quote) => {
                    const totals = computeDocumentTotals(quote.lines);
                    return (
                      <tr key={quote.id} className="hover:bg-[#FAF9F6] transition-colors">
                        <td className="py-3.5 pl-5 pr-4">
                          <div className="font-mono text-xs font-semibold text-[#0E7C70] tabular-nums">
                            {quote.number}
                          </div>
                          <div className="font-semibold text-[#101827]">{quote.title}</div>
                          {quote.opportunityId && (
                            <div className="mt-0.5 text-[11px] text-[#525D70]">
                              Opportunité : {getOpportunityTitle(quote.opportunityId)}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">{renderClientCell(quote)}</td>
                        <td className="py-3.5 px-4 font-mono text-xs text-[#525D70] tabular-nums whitespace-nowrap">
                          <div>{quote.issueDate}</div>
                          <div className="text-[11px]">val. {quote.validUntil}</div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-[#525D70] tabular-nums whitespace-nowrap">
                          {formatBillingMoney(totals.subtotalExclTax, quote.currencyCode)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-[#101827] tabular-nums whitespace-nowrap">
                          {formatBillingMoney(totals.totalInclTax, quote.currencyCode)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {quote.status === 'Converti' ? (
                            <span className="text-xs font-semibold text-[#0E7C70]">
                              Converti
                            </span>
                          ) : (
                            <select
                              aria-label={`Statut devis ${quote.number}`}
                              value={quote.status}
                              onChange={(e) =>
                                void handleQuoteStatus(
                                  quote.id,
                                  e.target.value as QuoteStatus
                                )
                              }
                              className={`${compactSelectClass} ${QUOTE_STATUS_TEXT_COLOR[quote.status]}`}
                            >
                              <option value="Brouillon">Brouillon</option>
                              <option value="Envoyé">Envoyé</option>
                              <option value="Accepté">Accepté</option>
                              <option value="Refusé">Refusé</option>
                            </select>
                          )}
                        </td>
                        <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setInspectDoc({ type: 'quote', quote })}
                            >
                              Détails
                            </Button>
                            {quote.status === 'Accepté' && (
                              <>
                                {onCreateProjectFromQuote && (
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => {
                                      setActionError(null);
                                      void onCreateProjectFromQuote(quote.id).catch(
                                        (err) =>
                                          setActionError(
                                            err instanceof Error
                                              ? err.message
                                              : 'Impossible de créer le projet.'
                                          )
                                      );
                                    }}
                                  >
                                    Créer un projet
                                  </Button>
                                )}
                                <Button
                                  variant="outline-accent"
                                  size="sm"
                                  onClick={() => void handleConvertQuote(quote.id)}
                                >
                                  <span>Transformer en facture</span>
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                            {quote.status === 'Converti' && quote.convertedInvoiceId && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  const inv = invoices.find(
                                    (i) => i.id === quote.convertedInvoiceId
                                  );
                                  if (inv) {
                                    setInspectDoc({ type: 'invoice', invoice: inv });
                                  } else {
                                    setSubTab('invoices');
                                  }
                                }}
                              >
                                Voir facture
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SurfaceCard>
      )}

      {/* =====================================================================
       * TAB 2 : FACTURES & PAIEMENTS MANUELS
       * ==================================================================== */}
      {subTab === 'invoices' && (
        <SurfaceCard>
          <CardSectionHeader
            title="Factures & encaissements saisis à la main"
            description="Statuts suivis : brouillon, envoyée, partiellement payée, payée, en retard. Aucun paiement automatisé."
            action={
              <select
                aria-label="Filtrer par statut de facture"
                value={invoiceStatusFilter}
                onChange={(e) =>
                  setInvoiceStatusFilter(e.target.value as 'Toutes' | InvoiceStatus)
                }
                className={compactSelectClass}
              >
                <option value="Toutes">Tous les statuts</option>
                <option value="Brouillon">Brouillon</option>
                <option value="Envoyée">Envoyée</option>
                <option value="Partiellement payée">Partiellement payée</option>
                <option value="Payée">Payée</option>
                <option value="En retard">En retard</option>
              </select>
            }
          />

          {filteredInvoices.length === 0 ? (
            <EmptyState title="Aucune facture ne correspond aux filtres sélectionnés." />
          ) : (
            <div className="overflow-x-auto orvex-scroll">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E0D8] bg-[#FAF9F6] text-[12px] font-medium text-[#525D70]">
                    <th className="py-2.5 pl-5 pr-4">Facture</th>
                    <th className="py-2.5 px-4">Client CRM</th>
                    <th className="py-2.5 px-4">Échéance</th>
                    <th className="py-2.5 px-4 text-right">Total TTC</th>
                    <th className="py-2.5 px-4 text-right">Payé</th>
                    <th className="py-2.5 px-4 text-right">Solde dû</th>
                    <th className="py-2.5 px-4">Statut</th>
                    <th className="py-2.5 pl-4 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0D8] text-sm">
                  {filteredInvoices.map((inv) => {
                    const summary = invoiceSummaries.get(inv.id)!;
                    const st = summary.effectiveStatus;
                    return (
                      <tr key={inv.id} className="hover:bg-[#FAF9F6] transition-colors">
                        <td className="py-3.5 pl-5 pr-4">
                          <div className="font-mono text-xs font-semibold text-[#0E7C70] tabular-nums">
                            {inv.number}
                          </div>
                          <div className="font-semibold text-[#101827]">{inv.title}</div>
                          {inv.sourceQuoteId && (
                            <div className="mt-0.5 text-[11px] text-[#525D70]">
                              Issu d’un devis accepté
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">{renderClientCell(inv)}</td>
                        <td className="py-3.5 px-4 font-mono text-xs text-[#525D70] tabular-nums whitespace-nowrap">
                          <div>{inv.dueDate}</div>
                          <div className="text-[11px]">ém. {inv.issueDate}</div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-[#101827] tabular-nums whitespace-nowrap">
                          {formatBillingMoney(summary.totals.totalInclTax, inv.currencyCode)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-[#0E7C70] tabular-nums whitespace-nowrap">
                          {formatBillingMoney(summary.amountPaid, inv.currencyCode)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-[#101827] tabular-nums whitespace-nowrap">
                          {formatBillingMoney(summary.balanceDue, inv.currencyCode)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`text-xs font-semibold ${INVOICE_STATUS_TEXT_COLOR[st]}`}
                          >
                            {st}
                          </span>
                        </td>
                        <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setInspectDoc({ type: 'invoice', invoice: inv })}
                            >
                              Détails
                            </Button>
                            {st === 'Brouillon' && (
                              <Button
                                variant="outline-accent"
                                size="sm"
                                onClick={() => void handleInvoiceStatus(inv.id, 'Envoyée')}
                              >
                                Envoyer
                              </Button>
                            )}
                            {st !== 'Brouillon' && st !== 'Payée' && (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => openPaymentModal(inv)}
                              >
                                <Banknote className="h-3.5 w-3.5 text-[#32CDBB]" />
                                <span>Saisir paiement</span>
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SurfaceCard>
      )}

      {/* =====================================================================
       * TAB 3 : CATALOGUE PRODUITS & SERVICES
       * ==================================================================== */}
      {subTab === 'catalog' && (
        <SurfaceCard>
          <CardSectionHeader
            icon={Package}
            title="Catalogue de produits et services"
            description="Prix HT et taux de taxe propres à chaque article (modifiables par ligne sur chaque devis ou facture)."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  ariaLabel="Filtrer le catalogue par type"
                  value={catalogFilter}
                  options={[
                    { value: 'Tous', label: 'Tous' },
                    { value: 'Produit', label: 'Produits' },
                    { value: 'Service', label: 'Services' },
                  ]}
                  onChange={setCatalogFilter}
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setCatError(null);
                    setCatTax(String(settings.defaultTaxRatePct));
                    setCatalogModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
                  <span>Ajouter un article</span>
                </Button>
              </div>
            }
          />

          {filteredCatalog.length === 0 ? (
            <EmptyState title="Aucun produit ou service enregistré dans le catalogue." />
          ) : (
            <div className="overflow-x-auto orvex-scroll">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E0D8] bg-[#FAF9F6] text-[12px] font-medium text-[#525D70]">
                    <th className="py-2.5 pl-5 pr-4">Référence</th>
                    <th className="py-2.5 px-4">Produit / Service</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4 text-right">Prix unitaire HT</th>
                    <th className="py-2.5 px-4 text-right">Taxe</th>
                    <th className="py-2.5 px-4">État</th>
                    <th className="py-2.5 pl-4 pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0D8] text-sm">
                  {filteredCatalog.map((item) => (
                    <tr key={item.id} className="hover:bg-[#FAF9F6] transition-colors">
                      <td className="py-3.5 pl-5 pr-4 font-mono text-xs text-[#0E7C70] whitespace-nowrap">
                        {item.sku}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#101827]">{item.name}</div>
                        {item.description && (
                          <div className="text-xs text-[#525D70]">{item.description}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#525D70] whitespace-nowrap">
                        {item.itemType} · /{item.unitLabel}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-[#101827] tabular-nums whitespace-nowrap">
                        {formatBillingMoney(item.unitPriceExclTax, settings.currencyCode)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-[#525D70] tabular-nums whitespace-nowrap">
                        {item.taxRatePct} %
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                        <span
                          className={item.isActive ? 'text-[#0E7C70]' : 'text-[#525D70]'}
                        >
                          {item.isActive ? 'Actif' : 'Archivé'}
                        </span>
                      </td>
                      <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            void onToggleCatalogItem(item.id, !item.isActive)
                          }
                        >
                          {item.isActive ? 'Archiver' : 'Réactiver'}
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

      {/* =====================================================================
       * TAB 4 : PARAMÈTRES DEVISE & TAUX DE TAXE PAR ORGANISATION
       * ==================================================================== */}
      {subTab === 'settings' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <SurfaceCard padded className="lg:col-span-2">
            <form onSubmit={handleSaveSettingsSubmit} className="space-y-5">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-[#0E7C70]" />
                <h2 className="text-base font-semibold text-[#101827]">
                  Configuration devise et taxe — {organizationName}
                </h2>
              </div>
              <p className="text-xs text-[#525D70]">
                Chaque organisation (<span className="font-mono">{organizationId}</span>)
                définit librement sa devise et son taux de taxe par défaut, sans aucun
                taux imposé.
              </p>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <FormField
                  label="Code devise (ISO)"
                  required
                  hint="Ex. EUR, CHF, CAD, USD, GBP, MAD"
                >
                  <input
                    required
                    list="orvex-currency-suggestions"
                    value={draftSettings.currencyCode}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        currencyCode: e.target.value.toUpperCase(),
                      })
                    }
                    className={`${inputBaseClass} font-mono uppercase`}
                  />
                  <datalist id="orvex-currency-suggestions">
                    <option value="EUR" />
                    <option value="CHF" />
                    <option value="CAD" />
                    <option value="USD" />
                    <option value="GBP" />
                    <option value="MAD" />
                  </datalist>
                </FormField>

                <FormField label="Libellé de taxe" required hint="Ex. TVA, TPS, Taxe">
                  <input
                    required
                    value={draftSettings.taxLabel}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, taxLabel: e.target.value })
                    }
                    className={inputBaseClass}
                  />
                </FormField>

                <FormField
                  label="Taux de taxe par défaut (%)"
                  required
                  hint="Saisie libre (0, 5.5, 8.1, 10, 20...)"
                >
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={draftSettings.defaultTaxRatePct}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        defaultTaxRatePct: Number(e.target.value),
                      })
                    }
                    className={`${inputBaseClass} font-mono`}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <FormField label="Échéance par défaut (jours)">
                  <input
                    type="number"
                    min="0"
                    value={draftSettings.paymentTermsDays}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        paymentTermsDays: Number(e.target.value),
                      })
                    }
                    className={`${inputBaseClass} font-mono`}
                  />
                </FormField>
                <FormField label="Préfixe devis">
                  <input
                    value={draftSettings.quotePrefix}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, quotePrefix: e.target.value })
                    }
                    className={`${inputBaseClass} font-mono`}
                  />
                </FormField>
                <FormField label="Préfixe factures">
                  <input
                    value={draftSettings.invoicePrefix}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        invoicePrefix: e.target.value,
                      })
                    }
                    className={`${inputBaseClass} font-mono`}
                  />
                </FormField>
              </div>

              <div className="flex justify-end border-t border-[#E2E0D8] pt-4">
                <Button type="submit" variant="primary">
                  Enregistrer les paramètres
                </Button>
              </div>
            </form>
          </SurfaceCard>

          <SurfaceCard padded className="space-y-3 self-start">
            <h3 className="text-sm font-semibold text-[#101827]">
              Règles de facturation actives
            </h3>
            <ul className="space-y-2 text-xs text-[#525D70] leading-relaxed">
              <li>
                · <strong className="text-[#101827]">Zéro duplication client</strong> : les
                devis et factures référencent directement les fiches Entreprise, Contact et
                Particulier du CRM.
              </li>
              <li>
                · <strong className="text-[#101827]">B2B / B2C</strong> : B2B lie une
                entreprise et un contact associé ; B2C cible un particulier seul.
              </li>
              <li>
                · <strong className="text-[#101827]">Taxes multi-taux</strong> : chaque ligne
                peut conserver ou adapter son propre taux de taxe.
              </li>
              <li>
                · <strong className="text-[#101827]">Paiements manuels</strong> : aucune
                passerelle bancaire réelle ; les règlements totaux ou partiels sont saisis
                manuellement.
              </li>
            </ul>
          </SurfaceCard>
        </div>
      )}

      {/* =====================================================================
       * MODALE : AJOUT CATALOGUE
       * ==================================================================== */}
      <ModalDialog
        open={catalogModalOpen}
        title="Nouvel article au catalogue"
        subtitle={organizationId}
        onClose={() => setCatalogModalOpen(false)}
      >
        <form onSubmit={handleCreateCatalogSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Référence (SKU)" required>
              <input
                required
                value={catSku}
                onChange={(e) => setCatSku(e.target.value)}
                placeholder="Ex. SRV-AUDIT-01"
                className={`${inputBaseClass} font-mono uppercase`}
              />
            </FormField>
            <FormField label="Type">
              <select
                value={catType}
                onChange={(e) => setCatType(e.target.value as CatalogItemType)}
                className={selectBaseClass}
              >
                <option value="Service">Service</option>
                <option value="Produit">Produit</option>
              </select>
            </FormField>
          </div>

          <FormField label="Nom du produit ou service" required>
            <input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Ex. Formation exploitation supervision"
              className={inputBaseClass}
            />
          </FormField>

          <FormField label="Description">
            <textarea
              rows={2}
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField label={`Prix HT (${settings.currencyCode})`} required>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={catPrice}
                onChange={(e) => setCatPrice(e.target.value)}
                className={`${inputBaseClass} font-mono`}
              />
            </FormField>
            <FormField label="Unité">
              <input
                value={catUnit}
                onChange={(e) => setCatUnit(e.target.value)}
                placeholder="jour, heure, unité..."
                className={inputBaseClass}
              />
            </FormField>
            <FormField label={`${settings.taxLabel} (%)`} required>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={catTax}
                onChange={(e) => setCatTax(e.target.value)}
                className={`${inputBaseClass} font-mono`}
              />
            </FormField>
          </div>

          {catError && <AlertBanner tone="error">{catError}</AlertBanner>}

          <div className="flex justify-end gap-3 border-t border-[#E2E0D8] pt-4">
            <Button variant="secondary" onClick={() => setCatalogModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary">
              Ajouter au catalogue
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* =====================================================================
       * MODALE : CRÉATION DEVIS OU FACTURE (AVEC LIGNES & CALCULS EN DIRECT)
       * ==================================================================== */}
      <ModalDialog
        open={docModalKind !== null}
        title={docModalKind === 'quote' ? 'Nouveau devis' : 'Nouvelle facture'}
        subtitle={`${settings.currencyCode} · ${organizationId}`}
        onClose={() => setDocModalKind(null)}
      >
        <form onSubmit={handleSubmitDoc} className="space-y-4">
          {docModalKind === 'quote' && opportunities.length > 0 && (
            <FormField label="Pré-remplir depuis une opportunité CRM (optionnel)">
              <select
                value={docOpportunityId}
                onChange={(e) => handleApplyOpportunity(e.target.value)}
                className={selectBaseClass}
              >
                <option value="">Saisie manuelle sans opportunité</option>
                {opportunities.map((opp) => (
                  <option key={opp.id} value={opp.id}>
                    {opp.title} ({opp.segment})
                  </option>
                ))}
              </select>
            </FormField>
          )}

          <FormField label="Intitulé du document" required>
            <input
              required
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Ex. Prestation automatisation ligne 2"
              className={inputBaseClass}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField label="Périmètre client">
              <select
                value={docSegment}
                onChange={(e) => setDocSegment(e.target.value as InteractionScope)}
                className={selectBaseClass}
              >
                <option value="B2B">B2B (Entreprise)</option>
                <option value="B2C">B2C (Particulier)</option>
              </select>
            </FormField>
            <FormField label="Date d’émission">
              <input
                type="date"
                value={docIssueDate}
                onChange={(e) => setDocIssueDate(e.target.value)}
                className={`${inputBaseClass} font-mono text-xs`}
              />
            </FormField>
            <FormField label={docModalKind === 'quote' ? 'Valable jusqu’au' : 'Échéance'}>
              <input
                type="date"
                value={docDueOrValidDate}
                onChange={(e) => setDocDueOrValidDate(e.target.value)}
                className={`${inputBaseClass} font-mono text-xs`}
              />
            </FormField>
          </div>

          {docSegment === 'B2B' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Entreprise CRM" required>
                <select
                  value={docCompanyId}
                  onChange={(e) => {
                    const comp = e.target.value;
                    setDocCompanyId(comp);
                    setDocContactId(
                      links.find((l) => l.companyId === comp)?.contactId ?? ''
                    );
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
              <FormField label="Contact associé CRM">
                <select
                  value={docContactId}
                  onChange={(e) => setDocContactId(e.target.value)}
                  className={selectBaseClass}
                >
                  <option value="">Aucun contact sélectionné</option>
                  {companyLinkedContacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.firstName} {c.lastName}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
          ) : (
            <FormField label="Particulier CRM" required>
              <select
                value={docIndividualId}
                onChange={(e) => setDocIndividualId(e.target.value)}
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

          {/* Lines editor */}
          <div className="border-t border-[#E2E0D8] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#101827]">
                Lignes produits / services
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {activeCatalogItems.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Choisir un article du catalogue"
                      value={docCatalogPickId}
                      onChange={(e) => setDocCatalogPickId(e.target.value)}
                      className={compactSelectClass}
                    >
                      {activeCatalogItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} ({formatBillingMoney(item.unitPriceExclTax, settings.currencyCode)})
                        </option>
                      ))}
                    </select>
                    <Button variant="outline-accent" size="sm" onClick={handleAddCatalogLine}>
                      + Catalogue
                    </Button>
                  </div>
                )}
                <Button variant="secondary" size="sm" onClick={handleAddBlankLine}>
                  + Ligne libre
                </Button>
              </div>
            </div>

            <div className="space-y-3">
              {docLines.map((line, index) => (
                <div
                  key={index}
                  className="rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-3 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      required
                      value={line.description}
                      onChange={(e) =>
                        setDocLines((prev) =>
                          prev.map((l, i) =>
                            i === index ? { ...l, description: e.target.value } : l
                          )
                        )
                      }
                      placeholder="Libellé de la ligne *"
                      className={`${inputBaseClass} text-xs py-1.5`}
                    />
                    {docLines.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Supprimer la ligne ${index + 1}`}
                        onClick={() =>
                          setDocLines((prev) => prev.filter((_, i) => i !== index))
                        }
                        className="rounded p-1.5 text-[#525D70] hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <FormField label="Qté">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={line.quantity}
                        onChange={(e) =>
                          setDocLines((prev) =>
                            prev.map((l, i) =>
                              i === index ? { ...l, quantity: Number(e.target.value) } : l
                            )
                          )
                        }
                        className={`${inputBaseClass} font-mono text-xs py-1.5`}
                      />
                    </FormField>
                    <FormField label="PU HT">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.unitPriceExclTax}
                        onChange={(e) =>
                          setDocLines((prev) =>
                            prev.map((l, i) =>
                              i === index
                                ? { ...l, unitPriceExclTax: Number(e.target.value) }
                                : l
                            )
                          )
                        }
                        className={`${inputBaseClass} font-mono text-xs py-1.5`}
                      />
                    </FormField>
                    <FormField label="Remise %">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        value={line.discountPct}
                        onChange={(e) =>
                          setDocLines((prev) =>
                            prev.map((l, i) =>
                              i === index
                                ? { ...l, discountPct: Number(e.target.value) }
                                : l
                            )
                          )
                        }
                        className={`${inputBaseClass} font-mono text-xs py-1.5`}
                      />
                    </FormField>
                    <FormField label={`${settings.taxLabel} %`}>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.taxRatePct}
                        onChange={(e) =>
                          setDocLines((prev) =>
                            prev.map((l, i) =>
                              i === index
                                ? { ...l, taxRatePct: Number(e.target.value) }
                                : l
                            )
                          )
                        }
                        className={`${inputBaseClass} font-mono text-xs py-1.5`}
                      />
                    </FormField>
                  </div>
                </div>
              ))}
            </div>

            {/* Live totals preview */}
            <div className="rounded-lg border border-[#E2E0D8] bg-white p-3.5 text-xs space-y-1">
              <div className="flex justify-between text-[#525D70]">
                <span>Total HT</span>
                <span className="font-mono tabular-nums text-[#101827]">
                  {formatBillingMoney(docLiveTotals.subtotalExclTax, settings.currencyCode)}
                </span>
              </div>
              {docLiveTotals.taxBreakdown.map((tb) => (
                <div key={tb.ratePct} className="flex justify-between text-[#525D70]">
                  <span>
                    {settings.taxLabel} {tb.ratePct}% (sur{' '}
                    {formatBillingMoney(tb.baseExclTax, settings.currencyCode)})
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatBillingMoney(tb.taxAmount, settings.currencyCode)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between border-t border-[#E2E0D8] pt-1.5 font-semibold text-[#101827]">
                <span>Total TTC</span>
                <span className="font-mono tabular-nums">
                  {formatBillingMoney(docLiveTotals.totalInclTax, settings.currencyCode)}
                </span>
              </div>
            </div>
          </div>

          <FormField label="Notes sur le document">
            <textarea
              rows={2}
              value={docNotes}
              onChange={(e) => setDocNotes(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>

          {docError && <AlertBanner tone="error">{docError}</AlertBanner>}

          <div className="flex justify-end gap-3 border-t border-[#E2E0D8] pt-4">
            <Button variant="secondary" onClick={() => setDocModalKind(null)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary">
              {docModalKind === 'quote' ? 'Créer le devis' : 'Créer la facture'}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* =====================================================================
       * MODALE : SAISIE MANUELLE D'UN PAIEMENT (TOTAL OU PARTIEL)
       * ==================================================================== */}
      <ModalDialog
        open={Boolean(activePaymentInvoice && activePaymentSummary)}
        title={`Saisir un paiement — ${activePaymentInvoice?.number ?? ''}`}
        subtitle={activePaymentInvoice?.title}
        onClose={() => setPaymentInvoiceId(null)}
      >
        {activePaymentInvoice && activePaymentSummary && (
          <form onSubmit={handleSubmitPayment} className="space-y-4">
            <div className="rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-3.5 text-xs space-y-1">
              <div className="flex justify-between text-[#525D70]">
                <span>Total facture TTC</span>
                <span className="font-mono font-semibold text-[#101827] tabular-nums">
                  {formatBillingMoney(
                    activePaymentSummary.totals.totalInclTax,
                    activePaymentInvoice.currencyCode
                  )}
                </span>
              </div>
              <div className="flex justify-between text-[#525D70]">
                <span>Déjà encaissé</span>
                <span className="font-mono text-[#0E7C70] tabular-nums">
                  {formatBillingMoney(
                    activePaymentSummary.amountPaid,
                    activePaymentInvoice.currencyCode
                  )}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E2E0D8] pt-1.5 font-semibold text-[#101827]">
                <span>Solde restant dû</span>
                <span className="font-mono tabular-nums">
                  {formatBillingMoney(
                    activePaymentSummary.balanceDue,
                    activePaymentInvoice.currencyCode
                  )}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline-accent"
                size="sm"
                onClick={() => setPayAmount(String(activePaymentSummary.balanceDue))}
              >
                Paiement total ({formatBillingMoney(activePaymentSummary.balanceDue, activePaymentInvoice.currencyCode)})
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setPayAmount(
                    String(Math.round((activePaymentSummary.balanceDue / 2) * 100) / 100)
                  )
                }
              >
                50 % du solde
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                label={`Montant (${activePaymentInvoice.currencyCode})`}
                required
              >
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={activePaymentSummary.balanceDue}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
              <FormField label="Date d’encaissement" required>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className={`${inputBaseClass} font-mono text-xs`}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Mode de règlement">
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as ManualPaymentMethod)}
                  className={selectBaseClass}
                >
                  <option value="Virement bancaire">Virement bancaire</option>
                  <option value="Chèque">Chèque</option>
                  <option value="Carte (saisie manuelle)">Carte (saisie manuelle)</option>
                  <option value="Prélèvement">Prélèvement</option>
                  <option value="Espèces">Espèces</option>
                </select>
              </FormField>
              <FormField label="Référence">
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="Ex. VIR-2026-104"
                  className={inputBaseClass}
                />
              </FormField>
            </div>

            <FormField label="Note interne de paiement">
              <input
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Ex. Acompte ou règlement final"
                className={inputBaseClass}
              />
            </FormField>

            {payError && <AlertBanner tone="error">{payError}</AlertBanner>}

            <div className="flex justify-end gap-3 border-t border-[#E2E0D8] pt-4">
              <Button variant="secondary" onClick={() => setPaymentInvoiceId(null)}>
                Annuler
              </Button>
              <Button type="submit" variant="primary">
                Enregistrer le paiement
              </Button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* =====================================================================
       * MODALE : DÉTAIL DEVIS OU FACTURE
       * ==================================================================== */}
      <ModalDialog
        open={inspectDoc !== null}
        title={
          inspectDoc
            ? inspectDoc.type === 'quote'
              ? `${inspectDoc.quote.number} — ${inspectDoc.quote.title}`
              : `${inspectDoc.invoice.number} — ${inspectDoc.invoice.title}`
            : ''
        }
        onClose={() => setInspectDoc(null)}
      >
        {inspectDoc && (() => {
          const doc =
            inspectDoc.type === 'quote' ? inspectDoc.quote : inspectDoc.invoice;
          const totals = computeDocumentTotals(doc.lines);
          const invSummary =
            inspectDoc.type === 'invoice'
              ? invoiceSummaries.get(inspectDoc.invoice.id)
              : undefined;
          const invPayments =
            inspectDoc.type === 'invoice'
              ? payments.filter((p) => p.invoiceId === inspectDoc.invoice.id)
              : [];

          return (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E0D8] pb-3">
                <div>{renderClientCell(doc)}</div>
                <div className="text-right font-mono text-[#525D70] tabular-nums">
                  <div>Émis le {doc.issueDate}</div>
                  <div>
                    {inspectDoc.type === 'quote'
                      ? `Valable jusqu’au ${inspectDoc.quote.validUntil}`
                      : `Échéance ${inspectDoc.invoice.dueDate}`}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto orvex-scroll">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E0D8] text-[#525D70]">
                      <th className="py-2 pr-3">Description</th>
                      <th className="py-2 px-2 text-right">Qté</th>
                      <th className="py-2 px-2 text-right">PU HT</th>
                      <th className="py-2 px-2 text-right">Taxe</th>
                      <th className="py-2 pl-2 text-right">Total HT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8]">
                    {doc.lines.map((line, i) => {
                      const calc = totals.lineResults[i];
                      return (
                        <tr key={line.id}>
                          <td className="py-2 pr-3 text-[#101827]">
                            {line.description}
                            {line.discountPct > 0 && (
                              <span className="ml-1 text-[#0E7C70]">
                                (-{line.discountPct}%)
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums">
                            {line.quantity}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums">
                            {formatBillingMoney(line.unitPriceExclTax, doc.currencyCode)}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums">
                            {line.taxRatePct}%
                          </td>
                          <td className="py-2 pl-2 text-right font-mono font-medium tabular-nums">
                            {formatBillingMoney(calc.subtotalExclTax, doc.currencyCode)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-3.5 space-y-1">
                <div className="flex justify-between text-[#525D70]">
                  <span>Total HT</span>
                  <span className="font-mono tabular-nums text-[#101827]">
                    {formatBillingMoney(totals.subtotalExclTax, doc.currencyCode)}
                  </span>
                </div>
                {totals.taxBreakdown.map((tb) => (
                  <div key={tb.ratePct} className="flex justify-between text-[#525D70]">
                    <span>
                      {doc.taxLabel} {tb.ratePct}%
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatBillingMoney(tb.taxAmount, doc.currencyCode)}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-[#E2E0D8] pt-1.5 font-semibold text-[#101827]">
                  <span>Total TTC</span>
                  <span className="font-mono tabular-nums">
                    {formatBillingMoney(totals.totalInclTax, doc.currencyCode)}
                  </span>
                </div>
                {invSummary && (
                  <>
                    <div className="flex justify-between text-[#0E7C70]">
                      <span>Total payé ({invSummary.effectiveStatus})</span>
                      <span className="font-mono tabular-nums">
                        {formatBillingMoney(invSummary.amountPaid, doc.currencyCode)}
                      </span>
                    </div>
                    <div className="flex justify-between font-semibold text-[#101827]">
                      <span>Solde restant dû</span>
                      <span className="font-mono tabular-nums">
                        {formatBillingMoney(invSummary.balanceDue, doc.currencyCode)}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {inspectDoc.type === 'invoice' && (
                <div className="space-y-2">
                  <h4 className="font-semibold text-[#101827]">
                    Historique des paiements ({invPayments.length})
                  </h4>
                  {invPayments.length === 0 ? (
                    <p className="text-[#525D70]">Aucun paiement saisi.</p>
                  ) : (
                    <div className="divide-y divide-[#E2E0D8] rounded-lg border border-[#E2E0D8]">
                      {invPayments.map((p) => (
                        <div
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                        >
                          <div>
                            <span className="font-medium text-[#101827]">{p.method}</span>{' '}
                            <span className="text-[#525D70]">
                              · {p.paidAt} {p.reference ? `· ${p.reference}` : ''}
                            </span>
                            {p.note && <p className="text-[#525D70]">{p.note}</p>}
                          </div>
                          <span className="font-mono font-semibold text-[#0E7C70] tabular-nums">
                            {formatBillingMoney(p.amount, doc.currencyCode)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {doc.notes && (
                <p className="text-[#525D70] border-t border-[#E2E0D8] pt-3">{doc.notes}</p>
              )}
            </div>
          );
        })()}
      </ModalDialog>
    </div>
  );
}
