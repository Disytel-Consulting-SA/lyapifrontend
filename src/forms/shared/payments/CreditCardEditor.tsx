import { useState } from "react";
import { Alert, MenuItem, TextField } from "@mui/material";
import { OptionField, PaymentFields, usePaymentFields } from "./PaymentFields";
import { money } from "./types";
import type { EditorProps } from "./types";

export default function CreditCardEditor(props: EditorProps) {
  const configured = props.options.card_media ?? [];
  const banks = props.options.card_banks ?? [];
  const fields = usePaymentFields(props, configured);
  const [planId, setPlanId] = useState<number | "">(props.initial?.plan_id ?? "");
  const [bank, setBank] = useState(props.initial?.card_bank_code ?? "");
  const [last4, setLast4] = useState(props.initial?.card_last4 ?? "");
  const [coupon, setCoupon] = useState(props.initial?.reference ?? "");
  const [batch, setBatch] = useState(props.initial?.coupon_batch ?? "");
  const medium = configured.find(m => m.id === fields.medium);
  const plan = medium?.plans.find(p => p.id === planId);
  const bankCode = medium?.bank_code || bank;
  const valid = !!plan && banks.some(b => b.value === bankCode && b.value !== "") &&
    (last4 === "" || /^[0-9]{4}$/.test(last4)) && coupon.length <= 30 && batch.length <= 30;

  return <>
    <OptionField zoomTable="C_POSPaymentMedium" label="Medio de cobro" value={fields.medium} options={configured}
      disabled={props.busy} onChange={id => {
        fields.setMedium(id);
        const selected = configured.find(m => m.id === id);
        setPlanId(selected?.plans.length === 1 ? selected.plans[0].id : "");
        setBank("");
      }} />
    <TextField size="small" label="Entidad financiera" value={medium?.financial_entity_name ?? ""}
      slotProps={{ input: { readOnly: true }, inputLabel: { shrink: true } }} />
    <OptionField zoomTable="M_EntidadFinancieraPlan" label="Plan" value={planId} options={medium?.plans ?? []}
      disabled={props.busy || !medium} onChange={setPlanId} />
    <TextField size="small" select label="Banco" value={bankCode} disabled={props.busy || !medium || !!medium.bank_code}
      onChange={e => setBank(e.target.value)} slotProps={{ inputLabel: { shrink: true } }}>
      <MenuItem value="">Seleccione</MenuItem>
      {banks.filter(b => b.value !== "").map(b => <MenuItem key={b.value} value={b.value}>{b.name}</MenuItem>)}
    </TextField>
    <TextField size="small" label="Cuotas" value={plan?.installments ?? ""}
      slotProps={{ input: { readOnly: true }, inputLabel: { shrink: true } }} />
    <TextField size="small" label={`Importe por cuota ${props.currency}`}
      value={plan && fields.valid ? money(Number(fields.normalized) / plan.installments) : ""}
      slotProps={{ input: { readOnly: true }, inputLabel: { shrink: true } }} />
    <TextField size="small" label="Últimos 4 dígitos (opcional)" value={last4} disabled={props.busy}
      onChange={e => { if (/^[0-9]{0,4}$/.test(e.target.value)) setLast4(e.target.value); }}
      slotProps={{ htmlInput: { maxLength: 4, inputMode: "numeric" } }} />
    <TextField size="small" label="Número de cupón" value={coupon} disabled={props.busy}
      onChange={e => setCoupon(e.target.value)} slotProps={{ htmlInput: { maxLength: 30 } }} />
    <TextField size="small" label="Número de lote" value={batch} disabled={props.busy}
      onChange={e => setBatch(e.target.value)} slotProps={{ htmlInput: { maxLength: 30 } }} />
    {medium && !medium.plans.length && <Alert severity="warning" sx={{ gridColumn: "1 / -1" }}>No hay planes vigentes disponibles para esta entidad financiera.</Alert>}
    {plan?.has_discount && <Alert severity="info" sx={{ gridColumn: "1 / -1" }}>El plan tiene un esquema de descuentos o recargos. Usar saldo consulta el importe sugerido por CORE.</Alert>}
    <PaymentFields props={props} fields={fields} configured={configured} valid={valid} showMedium={false}
      suggestionDetails={{ plan_id: plan?.id }} suggestionReady={!!plan}
      onSubmit={() => props.onSave({
        type: "card", payment_medium_id: fields.paymentMediumId, plan_id: plan?.id,
        card_bank_code: bankCode, card_last4: last4, reference: coupon.trim(),
        coupon_batch: batch.trim(), amount: fields.normalized,
      })} />
  </>;
}
