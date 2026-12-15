import { computeProportionalPaymentBreakdown } from './accountingMath';

export interface InvoicePaymentRecordedEvent {
  organizationId: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceTitle: string;
  paymentId: string;
  companyId?: string;
  individualId?: string;
  amountInclTax: number;
  amountExclTax: number;
  taxAmount: number;
  effectiveTaxRatePct: number;
  currencyCode: string;
  paidAt: string;
  method: string;
  reference: string;
}

export interface IBillingAccountingBridge {
  onInvoicePaymentRecorded(event: InvoicePaymentRecordedEvent): Promise<void>;
}

const registeredBridges = new Set<IBillingAccountingBridge>();

export function registerBillingAccountingBridge(
  bridge: IBillingAccountingBridge
): () => void {
  registeredBridges.add(bridge);
  return () => {
    registeredBridges.delete(bridge);
  };
}

export async function emitInvoicePaymentRecorded(params: {
  organizationId: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceTitle: string;
  paymentId: string;
  companyId?: string;
  individualId?: string;
  paymentAmountInclTax: number;
  invoiceSubtotalExclTax: number;
  invoiceTotalInclTax: number;
  currencyCode: string;
  paidAt: string;
  method: string;
  reference: string;
}): Promise<void> {
  if (registeredBridges.size === 0) return;

  const breakdown = computeProportionalPaymentBreakdown({
    paymentAmountInclTax: params.paymentAmountInclTax,
    invoiceSubtotalExclTax: params.invoiceSubtotalExclTax,
    invoiceTotalInclTax: params.invoiceTotalInclTax,
  });

  const event: InvoicePaymentRecordedEvent = {
    organizationId: params.organizationId,
    invoiceId: params.invoiceId,
    invoiceNumber: params.invoiceNumber,
    invoiceTitle: params.invoiceTitle,
    paymentId: params.paymentId,
    companyId: params.companyId,
    individualId: params.individualId,
    amountInclTax: params.paymentAmountInclTax,
    amountExclTax: breakdown.amountExclTax,
    taxAmount: breakdown.taxAmount,
    effectiveTaxRatePct: breakdown.effectiveTaxRatePct,
    currencyCode: params.currencyCode,
    paidAt: params.paidAt,
    method: params.method,
    reference: params.reference,
  };

  for (const bridge of registeredBridges) {
    await bridge.onInvoicePaymentRecorded(event);
  }
}
