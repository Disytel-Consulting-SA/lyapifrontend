import { useState } from "react";
import { Box, Button, MenuItem, TextField } from "@mui/material";
import type { OprcOption } from "../../../api/libertyaApi";
import ReferenceZoom from "../../../components/ReferenceZoom";
import { money } from "./types";
import type { EditorProps } from "./types";

export function OptionField({ label, value, options, disabled, onChange, zoomTable, zoomSales }: {
  label: string; value: number | ""; options: OprcOption[]; disabled: boolean;
  onChange: (value: number | "") => void;
  zoomTable?: string; zoomSales?: boolean;
}) {
  const field = <TextField size="small" fullWidth select label={label} value={value} disabled={disabled}
    onChange={e => onChange(e.target.value === "" ? "" : Number(e.target.value))}
    slotProps={{ inputLabel: { shrink: true } }}>
    <MenuItem value="">Seleccione</MenuItem>
    {options.map(a => <MenuItem key={a.id} value={a.id}>{a.name}{"available" in a ? ` — ${money(a.available as number | string)}` : ""}</MenuItem>)}
  </TextField>;
  return zoomTable ? <ReferenceZoom table={zoomTable} recordId={value} sales={zoomSales}>{field}</ReferenceZoom> : field;
}
export function usePaymentFields(props: EditorProps, configured: OprcOption[]) {
  const [medium, setMedium] = useState<number | "">(props.initial?.payment_medium_id ?? "");
  const [amount, setAmount] = useState(props.initial?.amount ?? "");
  const normalized = amount.trim().replace(",", ".");
  const valid = (!props.receipt || configured.some(m => m.id === medium)) &&
    /^\d+(\.\d{1,8})?$/.test(normalized) && Number.isFinite(Number(normalized)) && Number(normalized) > 0;
  return { medium, setMedium, amount, setAmount, normalized, valid,
    paymentMediumId: props.receipt && medium !== "" ? medium : undefined };
}
export function PaymentFields({ props, fields, configured, valid, onSubmit, maximum, showMedium = true, showUseBalance = true }: {
  props: EditorProps; fields: ReturnType<typeof usePaymentFields>; configured: OprcOption[];
  valid: boolean; onSubmit: () => Promise<boolean>; maximum?: number | string; showMedium?: boolean; showUseBalance?: boolean;
}) {
  const balance = Number(props.balance ?? 0) + Number(props.initial?.amount ?? 0);
  const suggested = Math.min(balance, maximum == null ? balance : Number(maximum));
  return <>
    {props.receipt && showMedium && <OptionField zoomTable="C_POSPaymentMedium" label="Medio de cobro" value={fields.medium} options={configured}
      disabled={props.busy} onChange={fields.setMedium} />}
    <TextField size="small" label={`Importe ${props.currency}`} value={fields.amount} disabled={props.busy}
      onChange={e => fields.setAmount(e.target.value)} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
    <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
      {showUseBalance && !props.foreignCurrency && <Button onClick={() => fields.setAmount(String(Number(suggested.toFixed(8))))}
        disabled={props.busy || suggested <= 0 || !Number.isFinite(suggested)}>Usar saldo</Button>}
      <Button variant="contained" disabled={props.busy || props.rateValid === false || !valid || !fields.valid}
        onClick={() => void onSubmit()}>{props.initial ? "Guardar" : "Agregar"}</Button>
      {props.onCancel && <Button disabled={props.busy} onClick={props.onCancel}>Cancelar</Button>}
    </Box>
  </>;
}
