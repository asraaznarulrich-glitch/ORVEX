import { useState } from 'react';
import { ArrowRight, FileText, Receipt } from 'lucide-react';
import {
  computeDocumentTotals,
  computeInvoiceFinancialSummary,
  formatBillingMoney,
} from '../services/billingMath';
import { Invoice, ManualPayment, Quote } from '../types/billing';
import { Opportunity } from '../types/crm';
import {
  AlertBanner,
  Button,
  CardSectionHeader,
  EmptyState,
  SurfaceCard,
} from './ui/DesignSystem';

interface EntityBillingTabProps {
  entityLabel: string;
  quotes: Quote[];
  invoices: Invoice[];
  payments: ManualPayment[];
  opportunities: Opportunity[];
  onCreateQuoteFromOpportunity: (opportunityId: string) => Promise<void>;
  onConvertQuoteToInvoice: (quoteId: string) => Promise<void>;
  onOpenBillingModule: () => void;
}

export function EntityBillingTab({
  entityLabel,
  quotes,
  invoices,
  payments,
  opportunities,
  onCreateQuoteFromOpportunity,
  onConvertQuoteToInvoice,
  onOpenBillingModule,
}: EntityBillingTabProps) {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleCreateFromOpp = async (opportunityId: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await onCreateQuoteFromOpportunity(opportunityId);
      setSuccessMsg('Devis brouillon créé depuis l’opportunité CRM.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la création du devis.'
      );
    }
  };

  const handleConvert = async (quoteId: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await onConvertQuoteToInvoice(quoteId);
      setSuccessMsg('Devis accepté transformé en facture.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la transformation en facture.'
      );
    }
  };

  return (
    <div className="space-y-4">
      {errorMsg && <AlertBanner tone="error">{errorMsg}</AlertBanner>}
      {successMsg && <AlertBanner tone="success">{successMsg}</AlertBanner>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SurfaceCard>
          <CardSectionHeader
            icon={FileText}
            title={`Devis de ${entityLabel} (${quotes.length})`}
            action={
              <Button variant="secondary" size="sm" onClick={onOpenBillingModule}>
                Ouvrir Ventes &amp; Facturation
              </Button>
            }
          />

          {quotes.length === 0 ? (
            <EmptyState title="Aucun devis associé à cette fiche client." />
          ) : (
            <div className="divide-y divide-[#E2E0D8]">
              {quotes.map((quote) => {
                const totals = computeDocumentTotals(quote.lines);
                return (
                  <div key={quote.id} className="px-6 py-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="font-mono text-xs font-semibold text-[#0E7C70]">
                          {quote.number} · {quote.status}
                        </span>
                        <h3 className="text-sm font-semibold text-[#101827]">
                          {quote.title}
                        </h3>
                      </div>
                      <span className="font-mono text-sm font-semibold text-[#101827] tabular-nums whitespace-nowrap">
                        {formatBillingMoney(totals.totalInclTax, quote.currencyCode)}
                      </span>
                    </div>
                    {quote.status === 'Accepté' && (
                      <div className="flex justify-end">
                        <Button
                          variant="outline-accent"
                          size="sm"
                          onClick={() => void handleConvert(quote.id)}
                        >
                          <span>Transformer en facture</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {opportunities.length > 0 && (
            <div className="border-t border-[#E2E0D8] bg-[#FAF9F6] px-6 py-3.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#525D70]">
                Créer un devis depuis une opportunité :
              </span>
              <div className="flex flex-wrap gap-2">
                {opportunities.map((opp) => (
                  <Button
                    key={opp.id}
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleCreateFromOpp(opp.id)}
                  >
                    + Devis : {opp.title}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard className="self-start">
          <CardSectionHeader
            icon={Receipt}
            title={`Factures de ${entityLabel} (${invoices.length})`}
          />

          {invoices.length === 0 ? (
            <EmptyState title="Aucune facture associée à cette fiche client." />
          ) : (
            <div className="divide-y divide-[#E2E0D8]">
              {invoices.map((inv) => {
                const summary = computeInvoiceFinancialSummary(inv, payments);
                return (
                  <div key={inv.id} className="px-6 py-4 space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="font-mono text-xs font-semibold text-[#0E7C70]">
                          {inv.number} · {summary.effectiveStatus}
                        </span>
                        <h3 className="text-sm font-semibold text-[#101827]">{inv.title}</h3>
                      </div>
                      <span className="font-mono text-sm font-semibold text-[#101827] tabular-nums whitespace-nowrap">
                        {formatBillingMoney(summary.totals.totalInclTax, inv.currencyCode)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525D70] font-mono tabular-nums">
                      <span>Échéance : {inv.dueDate}</span>
                      <span>
                        Payé : {formatBillingMoney(summary.amountPaid, inv.currencyCode)} ·
                        Solde : {formatBillingMoney(summary.balanceDue, inv.currencyCode)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SurfaceCard>
      </div>
    </div>
  );
}
