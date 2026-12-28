import { useState } from "react";
import { TextField } from "@mui/material";
import { OptionField, PaymentFields, usePaymentFields } from "./PaymentFields";
import type { EditorProps } from "./types";

export default function WithholdingEditor(props: EditorProps) {
  const configured = props.options.withholding_media ?? [];
  const schemas = props.options.withholding_schemas ?? [];
  const fields = usePaymentFields(props, configured);
  const [schema, setSchema] = useState<number | "">(props.initial?.withholding_schema_id ?? "");
  const [reference, setReference] = useState(props.initial?.reference ?? "");
  const [date, setDate] = useState(props.initial?.date ?? props.date);
  const valid = schemas.some(s => s.id === schema) && reference.trim().length > 0 &&
    reference.trim().length <= 60 && !!date;
  return <>
    <OptionField zoomTable="C_RetencionSchema" label="Esquema de retención" options={schemas} value={schema} disabled={props.busy} onChange={setSchema} />
    <TextField size="small" label="Nro. certificado" value={reference} disabled={props.busy}
      onChange={e => setReference(e.target.value)} slotProps={{ htmlInput: { maxLength: 60 } }} />
    <TextField size="small" type="date" label="Fecha de retención" value={date} disabled={props.busy}
      onChange={e => setDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
    <PaymentFields props={props} fields={fields} configured={configured} valid={valid} showUseBalance={false}
      onSubmit={() => schema === "" ? Promise.resolve(false) : props.onSave({
        type: "withholding", withholding_schema_id: schema, payment_medium_id: fields.paymentMediumId,
        reference: reference.trim(), date, amount: fields.normalized
      })} />
  </>;
}
