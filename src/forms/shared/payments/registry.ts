import CashEditor from "./CashEditor";
import TransferEditor from "./TransferEditor";
import CreditNoteEditor from "./CreditNoteEditor";
import AdvancePaymentEditor from "./AdvancePaymentEditor";
import type { PaymentEditorDefinition } from "./types";
import type { OprcPaymentOptions, OprcPaymentType } from "../../../api/libertyaApi";

export const paymentEditors: Record<OprcPaymentType, PaymentEditorDefinition> = {
  cash: { type: "cash", label: "Efectivo", Editor: CashEditor,
    configured: o => o.cash_media,
    sourceLabel: (o, i) => o.cash_accounts.find(a => a.id === i.account_id)?.name ?? i.account_id ?? "—" },
  transfer: { type: "transfer", label: "Transferencia bancaria", Editor: TransferEditor,
    configured: o => o.transfer_media,
    sourceLabel: (o, i) => o.bank_accounts.find(a => a.id === i.account_id)?.name ?? i.account_id ?? "—" },
  credit: { type: "credit", label: "Nota de crédito", Editor: CreditNoteEditor,
    configured: o => o.credit_media ?? [],
    sourceLabel: (o, i) => o.credit_sources?.find(a => a.id === i.source_id)?.name ?? i.source_id ?? "—" },
  advance: { type: "advance", label: "Aplicar anticipo", Editor: AdvancePaymentEditor,
    configured: o => o.advance_media ?? [],
    sourceLabel: (o, i) => {
      const source = i.source_kind === "cash" ? o.advance_cash_sources : o.advance_payment_sources;
      return source?.find(a => a.id === i.source_id)?.name ?? i.source_id ?? "—";
    } },
};
export function availableEditors(options: OprcPaymentOptions, receipt: boolean) {
  // Un backend anterior sólo implementaba efectivo y transferencia.
  const types = options.available_types ?? ["cash", "transfer"];
  return Object.values(paymentEditors).filter(e => types.includes(e.type) &&
    (!receipt || e.configured(options).length > 0));
}
