import { useState } from "react";
import { Alert } from "@mui/material";
import { OptionField, PaymentFields, usePaymentFields } from "./PaymentFields";
import type { EditorProps } from "./types";

export default function CreditNoteEditor(props: EditorProps) {
  const [source, setSource] = useState<number | "">(props.initial?.source_id ?? "");
  const sources = props.options.credit_sources ?? [];
  const configured = props.options.credit_media ?? [];
  const fields = usePaymentFields(props, configured);
  const selected = sources.find(a => a.id === source);
  return <>
    <OptionField zoomTable="C_Invoice" label="Nota de crédito" value={source} options={sources} disabled={props.busy} onChange={setSource} />
    <PaymentFields props={props} fields={fields} configured={configured}
      suggestionDetails={{ source_id: selected?.id }} suggestionReady={!!selected}
      valid={!!selected && Number(fields.normalized) <= Number(selected.available)}
      onSubmit={() => source === "" ? Promise.resolve(false) : props.onSave({
        type: "credit", source_id: source, amount: fields.normalized, payment_medium_id: fields.paymentMediumId
      })} />
    {!sources.length && <Alert severity="info" sx={{ gridColumn: "1 / -1" }}>No hay notas de crédito disponibles para la entidad comercial y condición de pago.</Alert>}
  </>;
}
