import CashEditor from "./CashEditor";
import TransferEditor from "./TransferEditor";
import CreditNoteEditor from "./CreditNoteEditor";
import AdvancePaymentEditor from "./AdvancePaymentEditor";
import CheckEditor from "./CheckEditor";
import ThirdPartyCheckEditor from "./ThirdPartyCheckEditor";
import CreditCardEditor from "./CreditCardEditor";
import WithholdingEditor from "./WithholdingEditor";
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
  check: { type: "check", label: "Cheque o talón", Editor: CheckEditor,
    configured: o => o.check_media ?? [],
    sourceLabel: (o, i) => o.check_accounts?.find(a => a.id === i.account_id)?.name ?? i.account_id ?? "—" },
  card: { type: "card", label: "Tarjeta de crédito", Editor: CreditCardEditor,
    configured: o => o.card_media ?? [],
    sourceLabel: (o, i) => {
      const medium = o.card_media?.find(m => m.id === i.payment_medium_id);
      const plan = medium?.plans.find(p => p.id === i.plan_id);
      return medium && plan ? `${medium.financial_entity_name} — ${plan.name}` : i.plan_id ?? "—";
    } },
  withholding: { type: "withholding", label: "Retención recibida", Editor: WithholdingEditor,
    configured: o => o.withholding_media ?? [],
    sourceLabel: (o, i) => o.withholding_schemas?.find(a => a.id === i.withholding_schema_id)?.name ?? i.withholding_schema_id ?? "—" },
  third_party_check: { type: "third_party_check", label: "Cheque de tercero", Editor: ThirdPartyCheckEditor,
    configured: () => [],
    sourceLabel: (o, i) => o.third_party_check_sources?.find(a => a.id === i.source_id)?.name ?? i.source_id ?? "—" },
};
export function availableEditors(options: OprcPaymentOptions, receipt: boolean) {
  // Un backend anterior sólo implementaba efectivo y transferencia.
  const types = options.available_types ?? ["cash", "transfer"];
  return Object.values(paymentEditors).filter(e => types.includes(e.type) && (receipt || (e.type !== "card" && e.type !== "withholding")) &&
    (!receipt || e.configured(options).length > 0));
}
