import { useState } from "react";
import { Alert, TextField } from "@mui/material";
import { OptionField, PaymentFields, usePaymentFields } from "./PaymentFields";
import type { EditorProps } from "./types";

function dueDate(issued: string, days?: string): string {
  const n = Number(days);
  if (!issued || days == null || !Number.isInteger(n) || n < 0) return issued;
  const date = new Date(issued + "T00:00:00Z");
  if (!Number.isFinite(date.getTime())) return issued;
  date.setUTCDate(date.getUTCDate() + n);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : issued;
}
export default function CheckEditor(props: EditorProps) {
  const configurations = props.options.check_media ?? [];
  const accounts = props.options.check_accounts ?? [];
  const banks = props.options.check_banks ?? [];
  const fields = usePaymentFields(props, configurations);
  const [account, setAccount] = useState<number | "">(props.initial?.account_id ?? "");
  const [reference, setReference] = useState(props.initial?.reference ?? "");
  const [issued, setIssued] = useState(props.initial?.date ?? props.date);
  const [due, setDue] = useState(props.initial?.due_date ?? props.date);
  const [payee, setPayee] = useState(props.initial?.payee ?? "");
  const [bankName, setBankName] = useState(props.initial?.bank_name ?? "");
  const [bankId, setBankId] = useState<number | "">(props.initial?.bank_id ?? "");
  const [taxId, setTaxId] = useState(props.initial?.drawer_tax_id ?? "");
  const [description, setDescription] = useState(props.initial?.description ?? "");
  const selected = accounts.find(a => a.id === account);
  const medium = configurations.find(m => m.id === fields.medium);
  const automatic = !props.receipt && !!selected && !selected.manual_number;
  const normalized = props.receipt && medium?.normalized_bank;
  const fixedBank = normalized ? (medium?.bank_id ?? 0) > 0 : !!medium?.bank_name;
  const effectiveBankId = normalized && fixedBank ? medium?.bank_id : bankId === "" ? undefined : bankId;
  const effectiveBankName = !normalized && fixedBank ? medium?.bank_name ?? "" : bankName;
  const bankValid = !props.receipt || !medium?.mandatory_bank ||
    (normalized ? banks.some(b => b.id === effectiveBankId) : !!effectiveBankName.trim());
  const datesValid = !!issued && !!due && due >= issued && (!props.receipt ||
    medium?.check_deadline == null || due <= dueDate(issued, medium.check_deadline));
  return <>
    {props.receipt && <OptionField zoomTable="C_POSPaymentMedium" label="Medio de cobro" value={fields.medium} options={configurations}
      disabled={props.busy} onChange={id => {
        fields.setMedium(id); setBankId(""); setBankName("");
        setDue(dueDate(issued, configurations.find(m => m.id === id)?.check_deadline));
      }} />}
    <OptionField zoomTable={props.receipt ? "C_BankAccount" : "C_BankAccountDoc"} label={props.receipt ? "Cuenta de cheques en cartera" : "Chequera"} value={account} options={accounts}
      disabled={props.busy} onChange={id => {
        setAccount(id);
        const selectedAccount = accounts.find(a => a.id === id);
        setReference(!props.receipt && selectedAccount?.next_number != null ? String(selectedAccount.next_number) : "");
      }} />
    <TextField size="small" label={automatic ? "Próximo número (provisorio)" : "Número de cheque"}
      value={automatic ? String(selected?.next_number ?? "") : reference}
      disabled={props.busy || automatic} onChange={e => setReference(e.target.value)} slotProps={{ htmlInput: { maxLength: 20 } }} />
    <TextField size="small" type="date" label="Fecha de emisión" value={issued} disabled={props.busy}
      onChange={e => { setIssued(e.target.value); if (props.receipt) setDue(dueDate(e.target.value, medium?.check_deadline)); }}
      slotProps={{ inputLabel: { shrink: true } }} />
    <TextField size="small" type="date" label="Fecha de pago / vencimiento" value={due} disabled={props.busy}
      onChange={e => setDue(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
    {normalized ? <OptionField zoomTable="C_Bank" label="Banco" value={effectiveBankId ?? ""} options={banks}
      disabled={props.busy || fixedBank} onChange={setBankId} /> :
      <TextField size="small" label="Banco" value={effectiveBankName} disabled={props.busy || fixedBank}
        onChange={e => setBankName(e.target.value)} slotProps={{ htmlInput: { maxLength: 255 } }} />}
    <TextField size="small" label="A la orden de" value={payee} disabled={props.busy}
      onChange={e => setPayee(e.target.value)} slotProps={{ htmlInput: { maxLength: 60 } }} />
    <TextField size="small" label="CUIT librador" value={taxId} disabled={props.busy}
      onChange={e => setTaxId(e.target.value)} slotProps={{ htmlInput: { maxLength: 255 } }} />
    <TextField size="small" label="Descripción del cheque" value={description} disabled={props.busy}
      onChange={e => setDescription(e.target.value)} slotProps={{ htmlInput: { maxLength: 255 } }} />
    <PaymentFields props={props} fields={fields} configured={configurations} showMedium={false}
      valid={!!selected && (automatic || !!reference.trim()) && datesValid && bankValid}
      onSubmit={() => account === "" ? Promise.resolve(false) : props.onSave({
        type: "check", account_id: account, payment_medium_id: fields.paymentMediumId,
        reference: automatic ? undefined : reference.trim(), date: issued, due_date: due,
        amount: fields.normalized, payee, bank_name: normalized ? undefined : effectiveBankName,
        bank_id: normalized ? effectiveBankId : undefined, drawer_tax_id: taxId, description
      })} />
    {!accounts.length && <Alert severity="info" sx={{ gridColumn: "1 / -1" }}>No hay {props.receipt ? "cuentas de cheques en cartera" : "chequeras"} disponibles para el perfil, organización y moneda.</Alert>}
    {automatic && <Alert severity="info" sx={{ gridColumn: "1 / -1" }}>La numeración real se asignará al emitir. No se reserva durante la simulación.</Alert>}
  </>;
}
