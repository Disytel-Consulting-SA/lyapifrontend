import { useState } from "react";
import { Alert, TextField } from "@mui/material";
import { OptionField, PaymentFields, usePaymentFields } from "./PaymentFields";
import type { EditorProps } from "./types";

export default function TransferEditor(props: EditorProps) {
  const [account, setAccount] = useState<number | "">(props.initial?.account_id ?? "");
  const [reference, setReference] = useState(props.initial?.reference ?? "");
  const [date, setDate] = useState(props.initial?.date ?? props.date);
  const accounts = props.options.bank_accounts;
  const configured = props.options.transfer_media;
  const fields = usePaymentFields(props, configured);
  return <>
    <OptionField zoomTable="C_BankAccount" label="Cuenta bancaria" value={account} options={accounts} disabled={props.busy} onChange={setAccount} />
    <TextField size="small" label="Número de transferencia" value={reference} disabled={props.busy}
      onChange={e => setReference(e.target.value)} slotProps={{ htmlInput: { maxLength: 255 } }} />
    <TextField size="small" type="date" label="Fecha transferencia" value={date} disabled={props.busy}
      onChange={e => setDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
    <PaymentFields props={props} fields={fields} configured={configured}
      valid={accounts.some(a => a.id === account) && !!reference.trim() && !!date}
      onSubmit={() => account === "" ? Promise.resolve(false) : props.onSave({
        type: "transfer", account_id: account, reference: reference.trim(), date,
        amount: fields.normalized, payment_medium_id: fields.paymentMediumId
      })} />
    {!accounts.length && <Alert severity="info" sx={{ gridColumn: "1 / -1" }}>No hay cuentas bancarias disponibles para esta organización y moneda.</Alert>}
  </>;
}
