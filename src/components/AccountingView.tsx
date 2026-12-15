import { ChangeEvent, FormEvent, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  History,
  Landmark,
  Lock,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Settings2,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  buildAccountingEntriesCsv,
  computeAccountingPeriodSummary,
  computeCashflowByMonth,
  computeCategoryBreakdown,
  computeEntryAmountsFromExclTax,
  computeSupplierBreakdown,
  resolveFiscalYearRange,
} from '../services/accountingMath';
import { formatBillingMoney } from '../services/billingMath';
import {
  AccountingAttachment,
  AccountingCategory,
  AccountingEntry,
  AccountingEntryStatus,
  AccountingEntryType,
  AccountingReconciliation,
  AccountingSettings,
  AccountingSupplier,
  CreateAccountingCategoryInput,
  CreateAccountingEntryInput,
  CreateAccountingSupplierInput,
  ReconcileEntryInput,
  UpdateDraftAccountingEntryInput,
  UploadAccountingAttachmentInput,
} from '../types/accounting';
import {
  AuditLogEntry,
  Company,
  Contact,
  ContactCompanyLink,
  RecordEntityType,
  TeamMember,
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

type AccountingTab =
  | 'entries'
  | 'suppliers'
  | 'reconciliation'
  | 'reports'
  | 'settings';

interface AccountingViewProps {
  organizationId: string;
  organizationName: string;
  currentUser: TeamMember;
  settings: AccountingSettings;
  categories: AccountingCategory[];
  suppliers: AccountingSupplier[];
  entries: AccountingEntry[];
  attachments: AccountingAttachment[];
  reconciliations: AccountingReconciliation[];
  auditLogs: AuditLogEntry[];
  companies: Company[];
  contacts: Contact[];
  links: ContactCompanyLink[];
  onOpenRecord: (
    entityType: RecordEntityType,
    entityId: string,
    label: string,
    sublabel: string
  ) => void;
  onUpdateSettings: (next: AccountingSettings) => Promise<void>;
  onCreateCategory: (input: CreateAccountingCategoryInput) => Promise<void>;
  onToggleCategoryActive: (categoryId: string, isActive: boolean) => Promise<void>;
  onCreateSupplier: (input: CreateAccountingSupplierInput) => Promise<void>;
  onCreateEntry: (
    input: CreateAccountingEntryInput,
    pendingFile?: File | null
  ) => Promise<void>;
  onUpdateDraftEntry: (input: UpdateDraftAccountingEntryInput) => Promise<void>;
  onValidateEntry: (entryId: string) => Promise<void>;
  onReverseEntry: (entryId: string, reason: string) => Promise<void>;
  onAddAttachment: (input: UploadAccountingAttachmentInput) => Promise<void>;
  onDeleteAttachment: (attachmentId: string) => Promise<void>;
  onOpenAttachment: (attachment: AccountingAttachment) => Promise<void>;
  onReconcileEntry: (input: ReconcileEntryInput) => Promise<void>;
  onUnreconcileEntry: (entryId: string) => Promise<void>;
}

const MONTH_OPTIONS = [
  { value: 1, label: 'Janvier' },
  { value: 2, label: 'Février' },
  { value: 3, label: 'Mars' },
  { value: 4, label: 'Avril' },
  { value: 5, label: 'Mai' },
  { value: 6, label: 'Juin' },
  { value: 7, label: 'Juillet' },
  { value: 8, label: 'Août' },
  { value: 9, label: 'Septembre' },
  { value: 10, label: 'Octobre' },
  { value: 11, label: 'Novembre' },
  { value: 12, label: 'Décembre' },
];

export function AccountingView({
  organizationId,
  organizationName,
  currentUser,
  settings,
  categories,
  suppliers,
  entries,
  attachments,
  reconciliations,
  auditLogs,
  companies,
  contacts,
  links,
  onOpenRecord,
  onUpdateSettings,
  onCreateCategory,
  onToggleCategoryActive,
  onCreateSupplier,
  onCreateEntry,
  onUpdateDraftEntry,
  onValidateEntry,
  onReverseEntry,
  onAddAttachment,
  onDeleteAttachment,
  onOpenAttachment,
  onReconcileEntry,
  onUnreconcileEntry,
}: AccountingViewProps) {
  const isAdmin = currentUser.crmRole === 'Admin';
  const fiscalRange = useMemo(
    () => resolveFiscalYearRange(settings, '2026-12-15'),
    [settings]
  );

  const [activeTab, setActiveTab] = useState<AccountingTab>('entries');
  const [periodStart, setPeriodStart] = useState(fiscalRange.startDate);
  const [periodEnd, setPeriodEnd] = useState(fiscalRange.endDate);
  const [typeFilter, setTypeFilter] = useState<'all' | AccountingEntryType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountingEntryStatus>('all');
  const [statementRef, setStatementRef] = useState('REL-BNK-2026-12');
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  // Entry create/edit modal
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [entryType, setEntryType] = useState<AccountingEntryType>('Dépense');
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [entryLabel, setEntryLabel] = useState('');
  const [entryDescription, setEntryDescription] = useState('');
  const [entryCategoryId, setEntryCategoryId] = useState('');
  const [entrySupplierId, setEntrySupplierId] = useState('');
  const [entryMethod, setEntryMethod] = useState('Virement bancaire');
  const [entryRef, setEntryRef] = useState('');
  const [entryAmountExclTax, setEntryAmountExclTax] = useState('0');
  const [entryTaxRatePct, setEntryTaxRatePct] = useState(
    String(settings.defaultTaxRatePct)
  );
  const [entryCreateStatus, setEntryCreateStatus] = useState<'Brouillon' | 'Validée'>(
    'Brouillon'
  );
  const [pendingReceiptFile, setPendingReceiptFile] = useState<File | null>(null);

  // Reverse entry modal
  const [reverseTarget, setReverseTarget] = useState<AccountingEntry | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  // Attachments modal
  const [attachmentEntry, setAttachmentEntry] = useState<AccountingEntry | null>(null);

  // Supplier modal
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [supCrmCompanyId, setSupCrmCompanyId] = useState('');
  const [supCrmContactId, setSupCrmContactId] = useState('');
  const [supName, setSupName] = useState('');
  const [supTaxId, setSupTaxId] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supCity, setSupCity] = useState('');
  const [supDefaultCatId, setSupDefaultCatId] = useState('');
  const [supNotes, setSupNotes] = useState('');

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catCode, setCatCode] = useState('');
  const [catName, setCatName] = useState('');
  const [catKind, setCatKind] = useState<AccountingEntryType>('Dépense');
  const [catDesc, setCatDesc] = useState('');

  // Settings form state
  const [cfgCurrency, setCfgCurrency] = useState(settings.currencyCode);
  const [cfgTaxLabel, setCfgTaxLabel] = useState(settings.taxLabel);
  const [cfgTaxRate, setCfgTaxRate] = useState(String(settings.defaultTaxRatePct));
  const [cfgStartMonth, setCfgStartMonth] = useState(
    String(settings.fiscalYearStartMonth)
  );
  const [cfgStartDay, setCfgStartDay] = useState(String(settings.fiscalYearStartDay));
  const [cfgPrefix, setCfgPrefix] = useState(settings.entryPrefix);

  const summary = useMemo(
    () =>
      computeAccountingPeriodSummary({
        entries,
        reconciliations,
        currencyCode: settings.currencyCode,
        periodStart,
        periodEnd,
      }),
    [entries, reconciliations, settings.currencyCode, periodStart, periodEnd]
  );

  const cashflowMonths = useMemo(
    () => computeCashflowByMonth({ entries, periodStart, periodEnd }),
    [entries, periodStart, periodEnd]
  );

  const expenseByCategory = useMemo(
    () =>
      computeCategoryBreakdown({
        entries,
        categories,
        kind: 'Dépense',
        periodStart,
        periodEnd,
      }),
    [entries, categories, periodStart, periodEnd]
  );

  const supplierBreakdown = useMemo(
    () =>
      computeSupplierBreakdown({
        entries,
        suppliers,
        periodStart,
        periodEnd,
      }),
    [entries, suppliers, periodStart, periodEnd]
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const supplierMap = useMemo(
    () => new Map(suppliers.map((s) => [s.id, s])),
    [suppliers]
  );
  const companyMap = useMemo(
    () => new Map(companies.map((c) => [c.id, c])),
    [companies]
  );
  const reconciliationByEntryId = useMemo(
    () => new Map(reconciliations.map((r) => [r.entryId, r])),
    [reconciliations]
  );

  const attachmentsByEntryId = useMemo(() => {
    const map = new Map<string, AccountingAttachment[]>();
    for (const att of attachments) {
      const list = map.get(att.entryId) ?? [];
      list.push(att);
      map.set(att.entryId, list);
    }
    return map;
  }, [attachments]);

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (periodStart && e.entryDate < periodStart) return false;
      if (periodEnd && e.entryDate > periodEnd) return false;
      if (typeFilter !== 'all' && e.entryType !== typeFilter) return false;
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      return true;
    });
  }, [entries, periodStart, periodEnd, typeFilter, statusFilter]);

  const reconcilableEntries = useMemo(
    () =>
      entries.filter(
        (e) =>
          e.status !== 'Brouillon' &&
          (!periodStart || e.entryDate >= periodStart) &&
          (!periodEnd || e.entryDate <= periodEnd)
      ),
    [entries, periodStart, periodEnd]
  );

  const linkedContactsForSupplierCompany = useMemo(() => {
    if (!supCrmCompanyId) return [];
    const contactIds = new Set(
      links.filter((l) => l.companyId === supCrmCompanyId).map((l) => l.contactId)
    );
    return contacts.filter((c) => contactIds.has(c.id));
  }, [contacts, links, supCrmCompanyId]);

  const openCreateEntryModal = (defaultType: AccountingEntryType = 'Dépense') => {
    setEditingDraftId(null);
    setEntryType(defaultType);
    setEntryDate(new Date().toISOString().slice(0, 10));
    setEntryLabel('');
    setEntryDescription('');
    const firstCat = categories.find((c) => c.kind === defaultType && c.isActive);
    setEntryCategoryId(firstCat?.id ?? '');
    setEntrySupplierId('');
    setEntryMethod('Virement bancaire');
    setEntryRef('');
    setEntryAmountExclTax('');
    setEntryTaxRatePct(String(settings.defaultTaxRatePct));
    setEntryCreateStatus('Brouillon');
    setPendingReceiptFile(null);
    setEntryModalOpen(true);
  };

  const openEditDraftModal = (entry: AccountingEntry) => {
    setEditingDraftId(entry.id);
    setEntryType(entry.entryType);
    setEntryDate(entry.entryDate);
    setEntryLabel(entry.label);
    setEntryDescription(entry.description);
    setEntryCategoryId(entry.categoryId);
    setEntrySupplierId(entry.supplierId ?? '');
    setEntryMethod(entry.paymentMethod);
    setEntryRef(entry.reference);
    setEntryAmountExclTax(String(entry.amountExclTax));
    setEntryTaxRatePct(String(entry.taxRatePct));
    setEntryCreateStatus('Brouillon');
    setPendingReceiptFile(null);
    setEntryModalOpen(true);
  };

  const previewAmounts = computeEntryAmountsFromExclTax(
    Number(entryAmountExclTax) || 0,
    Number(entryTaxRatePct) || 0
  );

  const handleSubmitEntry = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      if (editingDraftId) {
        await onUpdateDraftEntry({
          organizationId,
          entryId: editingDraftId,
          entryType,
          entryDate,
          label: entryLabel,
          description: entryDescription,
          categoryId: entryCategoryId,
          supplierId: entryType === 'Dépense' ? entrySupplierId || undefined : undefined,
          paymentMethod: entryMethod,
          reference: entryRef,
          amountExclTax: Number(entryAmountExclTax),
          taxRatePct: Number(entryTaxRatePct),
        });
        setFeedback({ tone: 'success', text: 'Écriture brouillon mise à jour.' });
      } else {
        await onCreateEntry(
          {
            organizationId,
            entryType,
            status: entryCreateStatus,
            entryDate,
            label: entryLabel,
            description: entryDescription,
            categoryId: entryCategoryId,
            supplierId:
              entryType === 'Dépense' ? entrySupplierId || undefined : undefined,
            paymentMethod: entryMethod,
            reference: entryRef,
            amountExclTax: Number(entryAmountExclTax),
            taxRatePct: Number(entryTaxRatePct),
            validatedByMemberId: currentUser.id,
          },
          pendingReceiptFile
        );
        setFeedback({
          tone: 'success',
          text:
            entryCreateStatus === 'Validée'
              ? 'Écriture créée et validée (verrouillée).'
              : 'Écriture enregistrée en brouillon.',
        });
      }
      setEntryModalOpen(false);
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erreur enregistrement écriture.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleValidate = async (entry: AccountingEntry) => {
    setFeedback(null);
    setBusy(true);
    try {
      await onValidateEntry(entry.id);
      setFeedback({
        tone: 'success',
        text: `Écriture ${entry.entryNumber} validée : elle ne peut plus être modifiée.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Validation impossible.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReverseSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    setFeedback(null);
    setBusy(true);
    try {
      await onReverseEntry(reverseTarget.id, reverseReason);
      setFeedback({
        tone: 'success',
        text: `Écriture inverse créée pour annuler ${reverseTarget.entryNumber}.`,
      });
      setReverseTarget(null);
      setReverseReason('');
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Contre-passation impossible.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleFileUploadForModalEntry = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !attachmentEntry) return;
    setFeedback(null);
    setBusy(true);
    try {
      const localPreviewUrl =
        typeof URL !== 'undefined' && URL.createObjectURL
          ? URL.createObjectURL(file)
          : undefined;
      await onAddAttachment({
        organizationId,
        entryId: attachmentEntry.id,
        fileName: file.name,
        mimeType: file.type || 'application/pdf',
        fileSizeBytes: file.size,
        file,
        localPreviewUrl,
        uploadedByMemberId: currentUser.id,
      });
      setFeedback({
        tone: 'success',
        text: `Justificatif « ${file.name} » joint à ${attachmentEntry.entryNumber}.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Ajout pièce jointe impossible.',
      });
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleSubmitSupplier = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await onCreateSupplier({
        organizationId,
        crmCompanyId: supCrmCompanyId || undefined,
        crmContactId: supCrmContactId || undefined,
        name: supName,
        taxIdentifier: supTaxId,
        email: supEmail,
        phone: supPhone,
        city: supCity,
        defaultCategoryId: supDefaultCatId || undefined,
        notes: supNotes,
      });
      setFeedback({ tone: 'success', text: 'Fournisseur ajouté à la comptabilité.' });
      setSupplierModalOpen(false);
      setSupCrmCompanyId('');
      setSupCrmContactId('');
      setSupName('');
      setSupTaxId('');
      setSupEmail('');
      setSupPhone('');
      setSupCity('');
      setSupNotes('');
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erreur création fournisseur.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitCategory = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await onCreateCategory({
        organizationId,
        code: catCode,
        name: catName,
        kind: catKind,
        description: catDesc,
      });
      setFeedback({ tone: 'success', text: 'Catégorie comptable ajoutée.' });
      setCatModalOpen(false);
      setCatCode('');
      setCatName('');
      setCatDesc('');
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erreur création catégorie.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitSettings = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await onUpdateSettings({
        organizationId,
        currencyCode: cfgCurrency,
        taxLabel: cfgTaxLabel,
        defaultTaxRatePct: Number(cfgTaxRate),
        fiscalYearStartMonth: Number(cfgStartMonth),
        fiscalYearStartDay: Number(cfgStartDay),
        entryPrefix: cfgPrefix,
      });
      setFeedback({
        tone: 'success',
        text: 'Paramètres comptables de l’organisation enregistrés.',
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Mise à jour impossible.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    const csv = buildAccountingEntriesCsv({
      entries: filteredEntries,
      categories,
      suppliers,
      reconciliations,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orvex-comptabilite-${periodStart || 'debut'}-${periodEnd || 'fin'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectCrmCompanyForSupplier = (companyId: string) => {
    setSupCrmCompanyId(companyId);
    setSupCrmContactId('');
    const comp = companyMap.get(companyId);
    if (comp) {
      setSupName(comp.name);
      setSupTaxId(comp.siret || '');
      setSupEmail(comp.email || '');
      setSupPhone(comp.phone || '');
      setSupCity(comp.city || '');
    }
  };

  const availableCategoriesForForm = categories.filter(
    (c) => c.kind === entryType && (c.isActive || c.id === entryCategoryId)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${organizationName} · ${fiscalRange.label} (${settings.currencyCode})`}
        title="Comptabilité simple"
        description="Recettes, dépenses, fournisseurs CRM, rapprochement par période, rapports et écritures immuables."
        withDivider
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5" />
              <span>Exporter CSV</span>
            </Button>
            <Button variant="primary" onClick={() => openCreateEntryModal('Dépense')}>
              <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
              <span>Nouvelle écriture</span>
            </Button>
          </div>
        }
      />

      {feedback && (
        <AlertBanner tone={feedback.tone}>{feedback.text}</AlertBanner>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Recettes validées (TTC)"
          value={formatBillingMoney(summary.revenueInclTax, settings.currencyCode)}
          sublabel={`HT : ${formatBillingMoney(summary.revenueExclTax, settings.currencyCode)}`}
          icon={ArrowDownLeft}
        />
        <StatTile
          label="Dépenses validées (TTC)"
          value={formatBillingMoney(summary.expenseInclTax, settings.currencyCode)}
          sublabel={`HT : ${formatBillingMoney(summary.expenseExclTax, settings.currencyCode)}`}
          icon={ArrowUpRight}
        />
        <StatTile
          label="Résultat net (HT)"
          value={formatBillingMoney(summary.netResultExclTax, settings.currencyCode)}
          sublabel={`Solde ${settings.taxLabel} : ${formatBillingMoney(summary.netTaxBalance, settings.currencyCode)}`}
          icon={Wallet}
        />
        <StatTile
          label="Trésorerie période (TTC)"
          value={formatBillingMoney(summary.netCashflowInclTax, settings.currencyCode)}
          sublabel={`${summary.reconciledCount} rapprochée(s) · ${summary.draftCount} brouillon(s)`}
          icon={Landmark}
        />
      </div>

      {/* Period Filter + Sub-tabs */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <SegmentedControl
          ariaLabel="Sous-vues Comptabilité"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: 'entries', label: `Écritures (${filteredEntries.length})` },
            { value: 'suppliers', label: `Fournisseurs (${suppliers.length})` },
            { value: 'reconciliation', label: 'Rapprochement' },
            { value: 'reports', label: 'Rapports' },
            { value: 'settings', label: 'Paramètres & Audit' },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2 text-xs text-[#525D70]">
          <span>Période :</span>
          <input
            type="date"
            aria-label="Date de début"
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
            className={compactSelectClass}
          />
          <span>au</span>
          <input
            type="date"
            aria-label="Date de fin"
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
            className={compactSelectClass}
          />
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setPeriodStart(fiscalRange.startDate);
              setPeriodEnd(fiscalRange.endDate);
            }}
          >
            Exercice
          </Button>
        </div>
      </div>

      {/* TAB 1: ÉCRITURES (RECETTES & DÉPENSES) */}
      {activeTab === 'entries' && (
        <SurfaceCard>
          <CardSectionHeader
            title="Journal des recettes et dépenses"
            description="Les paiements de factures Ventes génèrent automatiquement une recette validée. Toute écriture validée est immuable : seule une écriture inverse peut l’annuler."
            icon={FileText}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filtrer par type"
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as 'all' | AccountingEntryType)
                  }
                  className={compactSelectClass}
                >
                  <option value="all">Recettes & Dépenses</option>
                  <option value="Recette">Recettes</option>
                  <option value="Dépense">Dépenses</option>
                </select>
                <select
                  aria-label="Filtrer par statut"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | AccountingEntryStatus)
                  }
                  className={compactSelectClass}
                >
                  <option value="all">Tous statuts</option>
                  <option value="Brouillon">Brouillon</option>
                  <option value="Validée">Validée</option>
                  <option value="Annulée">Annulée</option>
                </select>
              </div>
            }
          />

          {filteredEntries.length === 0 ? (
            <EmptyState
              title="Aucune écriture sur cette période"
              description="Créez une dépense/recette ou enregistrez un paiement de facture dans le module Ventes."
              action={
                <Button
                  variant="primary"
                  onClick={() => openCreateEntryModal('Dépense')}
                >
                  Créer une écriture
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E0D8] bg-[#FAF9F6] text-[11px] font-semibold uppercase tracking-wide text-[#525D70]">
                    <th className="py-3 px-4">N° / Date</th>
                    <th className="py-3 px-4">Libellé & Tiers</th>
                    <th className="py-3 px-4">Catégorie</th>
                    <th className="py-3 px-4">Statut</th>
                    <th className="py-3 px-4 text-right">HT</th>
                    <th className="py-3 px-4 text-right">{settings.taxLabel}</th>
                    <th className="py-3 px-4 text-right">TTC</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0D8] text-xs">
                  {filteredEntries.map((entry) => {
                    const cat = categoryMap.get(entry.categoryId);
                    const sup = entry.supplierId
                      ? supplierMap.get(entry.supplierId)
                      : undefined;
                    const entryAtts = attachmentsByEntryId.get(entry.id) ?? [];
                    const isRec = reconciliationByEntryId.has(entry.id);
                    return (
                      <tr key={entry.id} className="hover:bg-[#FAF9F6]/70">
                        <td className="py-3 px-4 whitespace-nowrap align-top">
                          <div className="font-mono font-semibold text-[#101827]">
                            {entry.entryNumber}
                          </div>
                          <div className="text-[11px] text-[#525D70]">
                            {entry.entryDate}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top max-w-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                entry.entryType === 'Recette'
                                  ? 'bg-[#32CDBB]/15 text-[#0E7C70]'
                                  : 'bg-[#101827]/8 text-[#101827]'
                              }`}
                            >
                              {entry.entryType}
                            </span>
                            {entry.sourceModule === 'billing' && (
                              <span className="rounded border border-[#32CDBB]/50 bg-[#32CDBB]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#0E7C70]">
                                Ventes auto
                              </span>
                            )}
                            {entry.isReversal && (
                              <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                Écriture inverse
                              </span>
                            )}
                            {isRec && (
                              <span className="rounded border border-[#E2E0D8] bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] text-[#525D70]">
                                Rapprochée
                              </span>
                            )}
                          </div>
                          <p className="mt-1 font-medium text-[#101827]">
                            {entry.label}
                          </p>
                          {sup && (
                            <p className="text-[11px] text-[#525D70]">
                              Fournisseur : {sup.name}
                            </p>
                          )}
                          {entry.reversalReason && (
                            <p className="text-[11px] text-amber-800 mt-0.5">
                              Motif : {entry.reversalReason}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap text-[#525D70]">
                          {cat ? `${cat.code} · ${cat.name}` : '—'}
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                              entry.status === 'Validée'
                                ? 'border-[#32CDBB]/60 bg-[#32CDBB]/12 text-[#0E7C70]'
                                : entry.status === 'Annulée'
                                  ? 'border-red-200 bg-red-50 text-red-700'
                                  : 'border-[#E2E0D8] bg-[#FAF9F6] text-[#525D70]'
                            }`}
                          >
                            {entry.status !== 'Brouillon' && (
                              <Lock className="h-3 w-3" />
                            )}
                            <span>{entry.status}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 align-top text-right font-mono tabular-nums whitespace-nowrap">
                          {formatBillingMoney(entry.amountExclTax, entry.currencyCode)}
                        </td>
                        <td className="py-3 px-4 align-top text-right font-mono tabular-nums whitespace-nowrap text-[#525D70]">
                          {formatBillingMoney(entry.taxAmount, entry.currencyCode)}
                        </td>
                        <td className="py-3 px-4 align-top text-right font-mono font-semibold tabular-nums whitespace-nowrap text-[#101827]">
                          {formatBillingMoney(entry.amountInclTax, entry.currencyCode)}
                        </td>
                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Pièces justificatives"
                              onClick={() => setAttachmentEntry(entry)}
                            >
                              <Paperclip className="h-3.5 w-3.5" />
                              <span>{entryAtts.length}</span>
                            </Button>

                            {entry.status === 'Brouillon' && (
                              <>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => openEditDraftModal(entry)}
                                >
                                  <Pencil className="h-3 w-3" />
                                  <span>Modifier</span>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline-accent"
                                  disabled={busy}
                                  onClick={() => void handleValidate(entry)}
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>Valider</span>
                                </Button>
                              </>
                            )}

                            {entry.status === 'Validée' &&
                              !entry.isReversal &&
                              !entry.reversedByEntryId && (
                                <Button
                                  size="sm"
                                  variant="danger"
                                  onClick={() => {
                                    setReverseTarget(entry);
                                    setReverseReason('');
                                  }}
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  <span>Annuler (inverse)</span>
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

      {/* TAB 2: FOURNISSEURS EN LIEN AVEC LE CRM */}
      {activeTab === 'suppliers' && (
        <SurfaceCard>
          <CardSectionHeader
            title="Fournisseurs & lien CRM"
            description="Reliez directement vos fournisseurs aux entreprises et contacts du CRM sans dupliquer les fiches."
            icon={Building2}
            action={
              <Button variant="primary" onClick={() => setSupplierModalOpen(true)}>
                <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
                <span>Nouveau fournisseur</span>
              </Button>
            }
          />
          {suppliers.length === 0 ? (
            <EmptyState
              title="Aucun fournisseur enregistré"
              description="Ajoutez un fournisseur ou rattachez une entreprise du CRM."
            />
          ) : (
            <div className="divide-y divide-[#E2E0D8]">
              {suppliers.map((sup) => {
                const crmComp = sup.crmCompanyId
                  ? companyMap.get(sup.crmCompanyId)
                  : undefined;
                const supTotal = entries
                  .filter(
                    (e) =>
                      e.supplierId === sup.id &&
                      e.status !== 'Brouillon' &&
                      e.entryType === 'Dépense'
                  )
                  .reduce((sum, e) => sum + e.amountInclTax, 0);
                return (
                  <div
                    key={sup.id}
                    className="px-6 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#101827]">
                          {sup.name}
                        </span>
                        {crmComp && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenRecord(
                                'company',
                                crmComp.id,
                                crmComp.name,
                                'Entreprise'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-[#32CDBB]/60 bg-[#32CDBB]/12 px-2 py-0.5 text-[11px] font-medium text-[#0E7C70] hover:bg-[#32CDBB]/20"
                          >
                            <span>CRM : {crmComp.name}</span>
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-[#525D70]">
                        {[sup.city, sup.email, sup.taxIdentifier && `ID : ${sup.taxIdentifier}`]
                          .filter(Boolean)
                          .join(' · ') || 'Aucune coordonnée'}
                      </p>
                      {sup.notes && (
                        <p className="text-[11px] text-[#525D70]">{sup.notes}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-semibold text-[#101827] tabular-nums">
                        {formatBillingMoney(supTotal, settings.currencyCode)}
                      </div>
                      <div className="text-[11px] text-[#525D70]">
                        Dépenses validées TTC
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SurfaceCard>
      )}

      {/* TAB 3: RAPPROCHEMENT SIMPLE PAR PÉRIODE */}
      {activeTab === 'reconciliation' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SurfaceCard padded>
              <p className="text-xs text-[#525D70]">Net rapproché (TTC)</p>
              <p className="mt-2 font-mono text-xl font-semibold text-[#0E7C70] tabular-nums">
                {formatBillingMoney(summary.reconciledNetInclTax, settings.currencyCode)}
              </p>
              <p className="mt-1 text-[11px] text-[#525D70]">
                {summary.reconciledCount} écriture(s) pointée(s)
              </p>
            </SurfaceCard>
            <SurfaceCard padded>
              <p className="text-xs text-[#525D70]">Reste à rapprocher (TTC)</p>
              <p className="mt-2 font-mono text-xl font-semibold text-[#101827] tabular-nums">
                {formatBillingMoney(
                  summary.unreconciledNetInclTax,
                  settings.currencyCode
                )}
              </p>
              <p className="mt-1 text-[11px] text-[#525D70]">
                {summary.unreconciledCount} écriture(s) non pointée(s)
              </p>
            </SurfaceCard>
            <SurfaceCard padded>
              <FormField label="Référence de relevé utilisée au pointage">
                <input
                  value={statementRef}
                  onChange={(e) => setStatementRef(e.target.value)}
                  placeholder="REL-BNK-2026-12"
                  className={inputBaseClass}
                />
              </FormField>
            </SurfaceCard>
          </div>

          <SurfaceCard>
            <CardSectionHeader
              title="Rapprochement simple des écritures validées"
              description="Le rapprochement est stocké dans une table dédiée afin de ne jamais altérer les écritures comptables validées."
              icon={Landmark}
            />
            {reconcilableEntries.length === 0 ? (
              <EmptyState
                title="Aucune écriture validée sur cette période"
                description="Validez vos brouillons pour pouvoir les rapprocher."
              />
            ) : (
              <div className="divide-y divide-[#E2E0D8]">
                {reconcilableEntries.map((entry) => {
                  const rec = reconciliationByEntryId.get(entry.id);
                  const signedAmount =
                    entry.entryType === 'Recette'
                      ? entry.amountInclTax
                      : -entry.amountInclTax;
                  return (
                    <div
                      key={entry.id}
                      className="px-6 py-3.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-[#101827]">
                            {entry.entryNumber}
                          </span>
                          <span className="text-[#525D70]">{entry.entryDate}</span>
                          <span className="font-medium text-[#101827] truncate">
                            {entry.label}
                          </span>
                        </div>
                        {rec && (
                          <p className="text-[11px] text-[#0E7C70]">
                            Rapprochée le {rec.reconciledAt} · Relevé :{' '}
                            <strong>{rec.statementReference || '—'}</strong>
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            signedAmount >= 0 ? 'text-[#0E7C70]' : 'text-[#101827]'
                          }`}
                        >
                          {signedAmount >= 0 ? '+' : ''}
                          {formatBillingMoney(signedAmount, entry.currencyCode)}
                        </span>
                        {rec ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            onClick={() => void onUnreconcileEntry(entry.id)}
                          >
                            Dépointer
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline-accent"
                            disabled={busy}
                            onClick={() =>
                              void onReconcileEntry({
                                organizationId,
                                entryId: entry.id,
                                periodStart,
                                periodEnd,
                                statementReference: statementRef,
                                note: 'Pointé en rapprochement simple',
                                reconciledByMemberId: currentUser.id,
                              })
                            }
                          >
                            Rapprocher
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}

      {/* TAB 4: RAPPORTS (RÉSULTAT, TRÉSORERIE, DÉPENSES PAR CATÉGORIE) */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SurfaceCard padded className="space-y-4">
              <h2 className="text-base font-semibold text-[#101827]">
                Compte de résultat simple ({periodStart} → {periodEnd})
              </h2>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-2 border-b border-[#E2E0D8]">
                  <span className="text-[#525D70]">Produits / Recettes (HT)</span>
                  <span className="font-mono font-semibold text-[#0E7C70] tabular-nums">
                    {formatBillingMoney(summary.revenueExclTax, settings.currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#E2E0D8]">
                  <span className="text-[#525D70]">Charges / Dépenses (HT)</span>
                  <span className="font-mono font-semibold text-[#101827] tabular-nums">
                    {formatBillingMoney(summary.expenseExclTax, settings.currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#E2E0D8]">
                  <span className="font-semibold text-[#101827]">
                    Résultat net d’exploitation (HT)
                  </span>
                  <span className="font-mono font-bold text-[#101827] tabular-nums">
                    {formatBillingMoney(summary.netResultExclTax, settings.currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[#525D70]">
                    Solde {settings.taxLabel} (collectée − déductible)
                  </span>
                  <span className="font-mono text-[#525D70] tabular-nums">
                    {formatBillingMoney(summary.netTaxBalance, settings.currencyCode)}
                  </span>
                </div>
              </div>
            </SurfaceCard>

            <SurfaceCard padded className="space-y-4">
              <h2 className="text-base font-semibold text-[#101827]">
                Dépenses par catégorie
              </h2>
              {expenseByCategory.length === 0 ? (
                <p className="text-xs text-[#525D70]">
                  Aucune dépense validée sur la période.
                </p>
              ) : (
                <div className="space-y-3">
                  {expenseByCategory.map((row) => (
                    <div key={row.categoryId} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[#101827]">
                          {row.code} · {row.name} ({row.entryCount})
                        </span>
                        <span className="font-mono tabular-nums text-[#101827]">
                          {formatBillingMoney(row.totalInclTax, settings.currencyCode)} (
                          {row.sharePct.toFixed(1)} %)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F4F3EF] overflow-hidden">
                        <div
                          className="h-full bg-[#32CDBB]"
                          style={{ width: `${Math.min(100, Math.max(2, row.sharePct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SurfaceCard>
          </div>

          <SurfaceCard>
            <CardSectionHeader
              title="Tableau de trésorerie mensuelle (TTC)"
              description="Flux encaissés/décaissés et solde cumulé sur la période sélectionnée."
              action={
                <Button size="sm" variant="secondary" onClick={handleExportCsv}>
                  <Download className="h-3.5 w-3.5" />
                  <span>Exporter CSV</span>
                </Button>
              }
            />
            {cashflowMonths.length === 0 ? (
              <EmptyState title="Aucun mouvement validé sur la période" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E0D8] bg-[#FAF9F6] text-[11px] font-semibold uppercase text-[#525D70]">
                      <th className="py-2.5 px-6">Mois</th>
                      <th className="py-2.5 px-6 text-right">Recettes TTC</th>
                      <th className="py-2.5 px-6 text-right">Dépenses TTC</th>
                      <th className="py-2.5 px-6 text-right">Flux net</th>
                      <th className="py-2.5 px-6 text-right">Solde cumulé</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8]">
                    {cashflowMonths.map((row) => (
                      <tr key={row.monthKey}>
                        <td className="py-2.5 px-6 font-mono font-medium">
                          {row.monthLabel}
                        </td>
                        <td className="py-2.5 px-6 text-right font-mono text-[#0E7C70] tabular-nums">
                          {formatBillingMoney(row.revenueInclTax, settings.currencyCode)}
                        </td>
                        <td className="py-2.5 px-6 text-right font-mono tabular-nums">
                          {formatBillingMoney(row.expenseInclTax, settings.currencyCode)}
                        </td>
                        <td className="py-2.5 px-6 text-right font-mono font-semibold tabular-nums">
                          {formatBillingMoney(row.netFlowInclTax, settings.currencyCode)}
                        </td>
                        <td className="py-2.5 px-6 text-right font-mono font-semibold text-[#101827] tabular-nums">
                          {formatBillingMoney(
                            row.cumulativeBalanceInclTax,
                            settings.currencyCode
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard>
            <CardSectionHeader
              title="Dépenses par fournisseur"
              description="Consolidation des dépenses validées par fournisseur relié au CRM."
            />
            <div className="divide-y divide-[#E2E0D8]">
              {supplierBreakdown.map((row) => (
                <div
                  key={row.supplierId}
                  className="px-6 py-3 flex items-center justify-between text-xs"
                >
                  <span className="font-medium text-[#101827]">
                    {row.name} ({row.entryCount} écriture(s))
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatBillingMoney(row.totalInclTax, settings.currencyCode)}
                  </span>
                </div>
              ))}
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* TAB 5: PARAMÈTRES, CATÉGORIES & JOURNAL D'AUDIT */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          {!isAdmin && (
            <AlertBanner tone="info">
              La configuration comptable, les catégories et le journal d’audit complet
              sont réservés aux comptes <strong>Admin</strong> de l’organisation.
            </AlertBanner>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SurfaceCard padded>
              <div className="flex items-center gap-2 mb-4">
                <Settings2 className="h-4 w-4 text-[#0E7C70]" />
                <h2 className="text-base font-semibold text-[#101827]">
                  Devise, taxe et exercice comptable
                </h2>
              </div>
              <form onSubmit={handleSubmitSettings} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Devise (code ISO)" required>
                    <input
                      value={cfgCurrency}
                      disabled={!isAdmin || busy}
                      onChange={(e) => setCfgCurrency(e.target.value)}
                      placeholder="EUR, CHF, CAD, USD..."
                      className={inputBaseClass}
                    />
                  </FormField>
                  <FormField label="Préfixe écritures" required>
                    <input
                      value={cfgPrefix}
                      disabled={!isAdmin || busy}
                      onChange={(e) => setCfgPrefix(e.target.value)}
                      className={inputBaseClass}
                    />
                  </FormField>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Libellé de taxe" required>
                    <input
                      value={cfgTaxLabel}
                      disabled={!isAdmin || busy}
                      onChange={(e) => setCfgTaxLabel(e.target.value)}
                      placeholder="TVA, TPS, Taxe..."
                      className={inputBaseClass}
                    />
                  </FormField>
                  <FormField label="Taux de taxe par défaut (%)" required>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={cfgTaxRate}
                      disabled={!isAdmin || busy}
                      onChange={(e) => setCfgTaxRate(e.target.value)}
                      className={inputBaseClass}
                    />
                  </FormField>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Mois début exercice" required>
                    <select
                      value={cfgStartMonth}
                      disabled={!isAdmin || busy}
                      onChange={(e) => setCfgStartMonth(e.target.value)}
                      className={selectBaseClass}
                    >
                      {MONTH_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField label="Jour début (1–28)" required>
                    <input
                      type="number"
                      min="1"
                      max="28"
                      value={cfgStartDay}
                      disabled={!isAdmin || busy}
                      onChange={(e) => setCfgStartDay(e.target.value)}
                      className={inputBaseClass}
                    />
                  </FormField>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" disabled={!isAdmin || busy}>
                    Enregistrer la configuration
                  </Button>
                </div>
              </form>
            </SurfaceCard>

            <SurfaceCard>
              <CardSectionHeader
                title="Catégories comptables configurables"
                action={
                  isAdmin ? (
                    <Button
                      size="sm"
                      variant="outline-accent"
                      onClick={() => setCatModalOpen(true)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Ajouter</span>
                    </Button>
                  ) : null
                }
              />
              <div className="divide-y divide-[#E2E0D8] max-h-80 overflow-y-auto orvex-scroll">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="px-6 py-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[#101827]">
                          {cat.code}
                        </span>
                        <span className="font-medium text-[#101827] truncate">
                          {cat.name}
                        </span>
                        <span className="text-[11px] text-[#525D70]">({cat.kind})</span>
                      </div>
                    </div>
                    {isAdmin && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void onToggleCategoryActive(cat.id, !cat.isActive)
                        }
                      >
                        {cat.isActive ? 'Désactiver' : 'Activer'}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </SurfaceCard>
          </div>

          {isAdmin && (
            <SurfaceCard>
              <CardSectionHeader
                title="Journal d’audit comptable (immuable)"
                description="Historique des validations, contre-passations, rapprochements et modifications de paramètres."
                icon={History}
              />
              {auditLogs.length === 0 ? (
                <EmptyState title="Aucun événement comptable journalisé" />
              ) : (
                <div className="divide-y divide-[#E2E0D8]">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="px-6 py-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <span className="font-mono font-semibold text-[#101827]">
                          {log.action}
                        </span>
                        <p className="text-[11px] text-[#525D70] truncate">
                          {log.actorEmail || 'system'} ·{' '}
                          {JSON.stringify(log.metadata)}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] text-[#525D70] shrink-0">
                        {log.createdAt}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </SurfaceCard>
          )}
        </div>
      )}

      {/* MODAL: CRÉER / MODIFIER BROUILLON D'ÉCRITURE */}
      <ModalDialog
        open={entryModalOpen}
        title={
          editingDraftId
            ? 'Modifier l’écriture (brouillon)'
            : 'Nouvelle écriture comptable'
        }
        subtitle={`Devise : ${settings.currencyCode} · ${settings.taxLabel}`}
        onClose={() => setEntryModalOpen(false)}
      >
        <form onSubmit={handleSubmitEntry} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Type d’écriture" required>
              <select
                value={entryType}
                onChange={(e) => {
                  const nextType = e.target.value as AccountingEntryType;
                  setEntryType(nextType);
                  const first = categories.find(
                    (c) => c.kind === nextType && c.isActive
                  );
                  setEntryCategoryId(first?.id ?? '');
                }}
                className={selectBaseClass}
              >
                <option value="Dépense">Dépense</option>
                <option value="Recette">Recette</option>
              </select>
            </FormField>
            <FormField label="Date" required>
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
          </div>

          <FormField label="Libellé" required>
            <input
              required
              value={entryLabel}
              onChange={(e) => setEntryLabel(e.target.value)}
              placeholder="Ex. Abonnement Cloud ou Prestation conseil"
              className={inputBaseClass}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Catégorie" required>
              <select
                required
                value={entryCategoryId}
                onChange={(e) => setEntryCategoryId(e.target.value)}
                className={selectBaseClass}
              >
                <option value="">Sélectionner...</option>
                {availableCategoriesForForm.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.name}
                  </option>
                ))}
              </select>
            </FormField>

            {entryType === 'Dépense' && (
              <FormField label="Fournisseur (optionnel)">
                <select
                  value={entrySupplierId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setEntrySupplierId(id);
                    const sup = supplierMap.get(id);
                    if (sup?.defaultCategoryId) {
                      setEntryCategoryId(sup.defaultCategoryId);
                    }
                  }}
                  className={selectBaseClass}
                >
                  <option value="">Aucun fournisseur</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label={`Montant HT (${settings.currencyCode})`} required>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={entryAmountExclTax}
                onChange={(e) => setEntryAmountExclTax(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
            <FormField label={`Taux ${settings.taxLabel} (%)`} required>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={entryTaxRatePct}
                onChange={(e) => setEntryTaxRatePct(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
          </div>

          <div className="rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] px-4 py-2.5 flex items-center justify-between text-xs">
            <span className="text-[#525D70]">
              {settings.taxLabel} :{' '}
              <strong className="font-mono text-[#101827]">
                {formatBillingMoney(previewAmounts.taxAmount, settings.currencyCode)}
              </strong>
            </span>
            <span className="text-[#525D70]">
              Total TTC :{' '}
              <strong className="font-mono text-[#0E7C70]">
                {formatBillingMoney(previewAmounts.amountInclTax, settings.currencyCode)}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Mode de règlement">
              <input
                value={entryMethod}
                onChange={(e) => setEntryMethod(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
            <FormField label="Référence pièce">
              <input
                value={entryRef}
                onChange={(e) => setEntryRef(e.target.value)}
                placeholder="FAC-F-2026-01"
                className={inputBaseClass}
              />
            </FormField>
          </div>

          <FormField label="Notes / description">
            <textarea
              rows={2}
              value={entryDescription}
              onChange={(e) => setEntryDescription(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>

          {!editingDraftId && (
            <>
              <FormField label="Pièce justificative (PDF / Image, stockage privé)">
                <input
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/webp"
                  onChange={(e) => setPendingReceiptFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-[#525D70]"
                />
              </FormField>

              <FormField label="Statut à l’enregistrement">
                <select
                  value={entryCreateStatus}
                  onChange={(e) =>
                    setEntryCreateStatus(e.target.value as 'Brouillon' | 'Validée')
                  }
                  className={selectBaseClass}
                >
                  <option value="Brouillon">Brouillon (modifiable)</option>
                  <option value="Validée">Validée immédiatement (immuable)</option>
                </select>
              </FormField>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEntryModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {editingDraftId ? 'Enregistrer le brouillon' : 'Enregistrer l’écriture'}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* MODAL: CONTRE-PASSATION (ÉCRITURE INVERSE) */}
      <ModalDialog
        open={reverseTarget !== null}
        title="Annuler par écriture inverse"
        subtitle={
          reverseTarget
            ? `Écriture ${reverseTarget.entryNumber} · ${formatBillingMoney(reverseTarget.amountInclTax, reverseTarget.currencyCode)}`
            : undefined
        }
        onClose={() => setReverseTarget(null)}
      >
        <form onSubmit={handleReverseSubmit} className="space-y-4">
          <AlertBanner tone="warning">
            Une écriture validée ne peut jamais être modifiée ni supprimée. Cette
            action crée une écriture inverse négative et marque l’originale comme
            annulée dans le journal d’audit.
          </AlertBanner>
          <FormField label="Motif d’annulation obligatoire" required>
            <input
              required
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="Ex. Erreur de saisie de montant ou double facturation"
              className={inputBaseClass}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setReverseTarget(null)}>
              Fermer
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              Créer l’écriture inverse
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* MODAL: PIÈCES JUSTIFICATIVES */}
      <ModalDialog
        open={attachmentEntry !== null}
        title="Pièces justificatives"
        subtitle={
          attachmentEntry
            ? `${attachmentEntry.entryNumber} · Statut : ${attachmentEntry.status}`
            : undefined
        }
        onClose={() => setAttachmentEntry(null)}
      >
        {attachmentEntry && (
          <div className="space-y-4">
            {attachmentEntry.status !== 'Brouillon' ? (
              <AlertBanner tone="info">
                Écriture verrouillée ({attachmentEntry.status}) : les pièces
                justificatives ne peuvent plus être ajoutées ni supprimées.
              </AlertBanner>
            ) : (
              <FormField label="Joindre un justificatif (stockage privé par organisation)">
                <input
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/webp"
                  disabled={busy}
                  onChange={handleFileUploadForModalEntry}
                  className="block w-full text-xs text-[#525D70]"
                />
              </FormField>
            )}

            {(attachmentsByEntryId.get(attachmentEntry.id) ?? []).length === 0 ? (
              <p className="text-xs text-[#525D70]">
                Aucune pièce justificative jointe à cette écriture.
              </p>
            ) : (
              <div className="divide-y divide-[#E2E0D8] border border-[#E2E0D8] rounded-lg">
                {(attachmentsByEntryId.get(attachmentEntry.id) ?? []).map((att) => (
                  <div
                    key={att.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#101827] truncate">
                        {att.fileName}
                      </p>
                      <p className="text-[11px] text-[#525D70]">
                        {(att.fileSizeBytes / 1024).toFixed(1)} Ko · {att.createdAt}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        size="sm"
                        variant="outline-accent"
                        onClick={() => void onOpenAttachment(att)}
                      >
                        Ouvrir
                      </Button>
                      {attachmentEntry.status === 'Brouillon' && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => void onDeleteAttachment(att.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </ModalDialog>

      {/* MODAL: NOUVEAU FOURNISSEUR (LIEN CRM) */}
      <ModalDialog
        open={supplierModalOpen}
        title="Nouveau fournisseur"
        subtitle="Reliez une entreprise du CRM ou saisissez un fournisseur dédié"
        onClose={() => setSupplierModalOpen(false)}
      >
        <form onSubmit={handleSubmitSupplier} className="space-y-4">
          <FormField label="Entreprise du CRM (optionnel, évite la duplication)">
            <select
              value={supCrmCompanyId}
              onChange={(e) => selectCrmCompanyForSupplier(e.target.value)}
              className={selectBaseClass}
            >
              <option value="">Fournisseur hors CRM</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.city})
                </option>
              ))}
            </select>
          </FormField>

          {supCrmCompanyId && (
            <FormField label="Contact CRM associé à cette entreprise">
              <select
                value={supCrmContactId}
                onChange={(e) => setSupCrmContactId(e.target.value)}
                className={selectBaseClass}
              >
                <option value="">Aucun contact spécifique</option>
                {linkedContactsForSupplierCompany.map((ct) => (
                  <option key={ct.id} value={ct.id}>
                    {ct.firstName} {ct.lastName}
                  </option>
                ))}
              </select>
            </FormField>
          )}

          <FormField label="Nom du fournisseur" required>
            <input
              required
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Identifiant fiscal (SIRET / IDE / NIF)">
              <input
                value={supTaxId}
                onChange={(e) => setSupTaxId(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
            <FormField label="Ville">
              <input
                value={supCity}
                onChange={(e) => setSupCity(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="E-mail facturation">
              <input
                type="email"
                value={supEmail}
                onChange={(e) => setSupEmail(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
            <FormField label="Catégorie par défaut">
              <select
                value={supDefaultCatId}
                onChange={(e) => setSupDefaultCatId(e.target.value)}
                className={selectBaseClass}
              >
                <option value="">Aucune</option>
                {categories
                  .filter((c) => c.kind === 'Dépense' && c.isActive)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name}
                    </option>
                  ))}
              </select>
            </FormField>
          </div>

          <FormField label="Notes">
            <textarea
              rows={2}
              value={supNotes}
              onChange={(e) => setSupNotes(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSupplierModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              Ajouter le fournisseur
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* MODAL: NOUVELLE CATÉGORIE */}
      <ModalDialog
        open={catModalOpen}
        title="Nouvelle catégorie comptable"
        onClose={() => setCatModalOpen(false)}
      >
        <form onSubmit={handleSubmitCategory} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Code" required>
              <input
                required
                value={catCode}
                onChange={(e) => setCatCode(e.target.value)}
                placeholder="DEP-04"
                className={inputBaseClass}
              />
            </FormField>
            <FormField label="Type" required>
              <select
                value={catKind}
                onChange={(e) => setCatKind(e.target.value as AccountingEntryType)}
                className={selectBaseClass}
              >
                <option value="Dépense">Dépense</option>
                <option value="Recette">Recette</option>
              </select>
            </FormField>
          </div>
          <FormField label="Nom de la catégorie" required>
            <input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Ex. Marketing & Événements"
              className={inputBaseClass}
            />
          </FormField>
          <FormField label="Description">
            <input
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCatModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              Créer la catégorie
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
