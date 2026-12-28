import { useState } from "react";
import { Alert, MenuItem, TextField } from "@mui/material";
import { OptionField, PaymentFields, usePaymentFields } from "./PaymentFields";
import type { EditorProps } from "./types";

export default function AdvancePaymentEditor(props: EditorProps) {
  const [kind, setKind] = useState<"payment" | "cash">(props.initial?.source_kind ?? "payment");
  const [source, setSource] = useState<number | "">(props.initial?.source_id ?? "");
  const sources = (kind === "cash" ? props.options.advance_cash_sources : props.options.advance_payment_sources) ?? [];
  const configured = props.options.advance_media ?? [];
  const fields = usePaymentFields(props, configured);
  const selected = sources.find(a => a.id === source);
  return <>
    <TextField size="small" select label="Origen del anticipo" value={kind} disabled={props.busy}
      onChange={e => { setKind(e.target.value === "cash" ? "cash" : "payment"); setSource(""); }}>
      <MenuItem value="payment">Pago / cobro</MenuItem>{!props.foreignCurrency && <MenuItem value="cash">Caja</MenuItem>}
    </TextField>
    <OptionField zoomTable={kind === "cash" ? "C_CashLine" : "C_Payment"} label="Anticipo disponible" value={source} options={sources} disabled={props.busy} onChange={setSource} />
    <PaymentFields props={props} fields={fields} configured={configured}
      suggestionDetails={{ source_id: selected?.id, source_kind: kind }} suggestionReady={!!selected}
      valid={!!selected && Number(fields.normalized) <= Number(selected.available)}
      onSubmit={() => source === "" ? Promise.resolve(false) : props.onSave({
        type: "advance", source_id: source, source_kind: kind, amount: fields.normalized, payment_medium_id: fields.paymentMediumId
      })} />
    {!sources.length && <Alert severity="info" sx={{ gridColumn: "1 / -1" }}>No hay anticipos disponibles para este origen y entidad comercial.</Alert>}
  </>;
}
