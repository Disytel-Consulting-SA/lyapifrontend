import { useState } from "react";
import { Alert } from "@mui/material";
import { OptionField, PaymentFields, usePaymentFields } from "./PaymentFields";
import type { EditorProps } from "./types";

export default function CashEditor(props: EditorProps) {
  const [account, setAccount] = useState<number | "">(props.initial?.account_id ?? "");
  const accounts = props.options.cash_accounts;
  const configured = props.options.cash_media;
  const fields = usePaymentFields(props, configured);
  return <>
    <OptionField zoomTable="C_Cash" label="Caja" value={account} options={accounts} disabled={props.busy} onChange={setAccount} />
    <PaymentFields props={props} fields={fields} configured={configured}
      valid={accounts.some(a => a.id === account)}
      onSubmit={() => account === "" ? Promise.resolve(false) : props.onSave({
        type: "cash", account_id: account, amount: fields.normalized, payment_medium_id: fields.paymentMediumId
      })} />
    {!accounts.length && <Alert severity="info" sx={{ gridColumn: "1 / -1" }}>No hay cajas abiertas para la fecha, organización y moneda seleccionadas.</Alert>}
  </>;
}
