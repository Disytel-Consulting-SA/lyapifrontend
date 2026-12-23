import { useState } from "react";
import { Alert, Box, Button, IconButton, MenuItem, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography } from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import type { OprcPaymentMedium, OprcPreview } from "../../api/libertyaApi";

const money = (value: number | string | undefined) => Number(value ?? 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 8 });
interface Props {
  receipt: boolean;
  date: string;
  result: OprcPreview;
  media: OprcPaymentMedium[];
  busy: boolean;
  onChange: (media: OprcPaymentMedium[]) => Promise<boolean>;
}
export default function OprcPayments({ receipt, date, result, media, busy, onChange }: Props) {
  const [type, setType] = useState<OprcPaymentMedium["type"]>("cash");
  const [account, setAccount] = useState<number | "">("");
  const [medium, setMedium] = useState<number | "">("");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [transferDate, setTransferDate] = useState(date);
  const options = result.payment_options;
  if (!options) return <Alert severity="warning">No se pudieron recuperar las opciones de medios de pago.</Alert>;
  const accounts = type === "cash" ? options.cash_accounts : options.bank_accounts;
  const configured = type === "cash" ? options.cash_media : options.transfer_media;
  const normalized = amount.trim().replace(",", ".");
  const valid = accounts.some(a => a.id === account) && (!receipt || configured.some(m => m.id === medium)) &&
    /^\d+(\.\d{1,8})?$/.test(normalized) && Number(normalized) > 0 &&
    (type === "cash" || (!!reference.trim() && !!transferDate));
  async function add() {
    if (!valid || account === "") return;
    if (await onChange([...media, { type, account_id: account, amount: normalized,
      payment_medium_id: medium === "" ? undefined : medium,
      ...(type === "transfer" ? { reference: reference.trim(), date: transferDate } : {}) }])) {
      setAmount(""); setReference("");
    }
  }
  return <Box sx={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
    <Box sx={{ p: 2, display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3,minmax(0,1fr))" }, gap: 1.5 }}>
      <TextField size="small" select label="Tipo" value={type} disabled={busy} onChange={e => {
        setType(e.target.value as OprcPaymentMedium["type"]); setAccount(""); setMedium("");
      }}>
        <MenuItem value="cash">Efectivo</MenuItem><MenuItem value="transfer">Transferencia bancaria</MenuItem>
      </TextField>
      <TextField size="small" select label={type === "cash" ? "Caja" : "Cuenta bancaria"} value={account} disabled={busy}
        onChange={e => setAccount(e.target.value === "" ? "" : Number(e.target.value))} slotProps={{ inputLabel: { shrink: true } }}>
        <MenuItem value="">Seleccione</MenuItem>{accounts.map(a => <MenuItem key={a.id} value={a.id}>{a.name}</MenuItem>)}
      </TextField>
      {receipt && <TextField size="small" select label="Medio de cobro" value={medium} disabled={busy}
        onChange={e => setMedium(e.target.value === "" ? "" : Number(e.target.value))} slotProps={{ inputLabel: { shrink: true } }}>
        <MenuItem value="">Seleccione</MenuItem>{configured.map(a => <MenuItem key={a.id} value={a.id}>{a.name}</MenuItem>)}
      </TextField>}
      {type === "transfer" && <>
        <TextField size="small" label="Número de transferencia" value={reference} disabled={busy}
          onChange={e => setReference(e.target.value)} slotProps={{ htmlInput: { maxLength: 255 } }} />
        <TextField size="small" type="date" label="Fecha transferencia" value={transferDate} disabled={busy}
          onChange={e => setTransferDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      </>}
      <TextField size="small" label={`Importe ${result.currency}`} value={amount} disabled={busy}
        onChange={e => setAmount(e.target.value)} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
      <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
        <Button onClick={() => setAmount(String(result.payment_balance ?? 0))} disabled={busy || Number(result.payment_balance ?? 0) <= 0}>Usar saldo</Button>
        <Button variant="contained" disabled={busy || !valid} onClick={() => void add()}>Agregar</Button>
      </Box>
    </Box>
    {!accounts.length && <Alert severity="info" sx={{ mx: 2, mb: 1 }}>{type === "cash" ? "No hay cajas abiertas para la fecha, organización y moneda seleccionadas." : "No hay cuentas bancarias disponibles para esta organización y moneda."}</Alert>}
    {receipt && !configured.length && <Alert severity="info" sx={{ mx: 2, mb: 1 }}>No hay medios de cobro configurados y autorizados para este tipo.</Alert>}
    <TableContainer sx={{ flex: 1, minHeight: 0 }}>
      <Table size="small" stickyHeader>
        <TableHead><TableRow><TableCell>Tipo</TableCell><TableCell>Cuenta</TableCell>{receipt && <TableCell>Medio de cobro</TableCell>}<TableCell>Referencia</TableCell><TableCell align="right">Importe {result.currency}</TableCell><TableCell /></TableRow></TableHead>
        <TableBody>
          {media.map((item, index) => <TableRow key={index}>
            <TableCell>{item.type === "cash" ? "Efectivo" : "Transferencia"}</TableCell>
            <TableCell>{(item.type === "cash" ? options.cash_accounts : options.bank_accounts).find(a => a.id === item.account_id)?.name ?? item.account_id}</TableCell>
            {receipt && <TableCell>{(item.type === "cash" ? options.cash_media : options.transfer_media).find(m => m.id === item.payment_medium_id)?.name}</TableCell>}
            <TableCell>{item.reference ?? "—"}{item.date && <> · {item.date.split("-").reverse().join("/")}</>}</TableCell>
            <TableCell align="right">{money(item.amount)}</TableCell>
            <TableCell align="right"><Tooltip title="Quitar medio"><span><IconButton size="small" disabled={busy} onClick={() => void onChange(media.filter((_, i) => i !== index))}><DeleteOutlineIcon /></IconButton></span></Tooltip></TableCell>
          </TableRow>)}
          {!media.length && <TableRow><TableCell colSpan={receipt ? 6 : 5} align="center" sx={{ py: 4, color: "text.secondary" }}>Sin medios de pago agregados.</TableCell></TableRow>}
        </TableBody>
      </Table>
    </TableContainer>
    <Box sx={{ px: 2, py: 1.5, display: "flex", gap: 2, flexWrap: "wrap", justifyContent: "flex-end", borderTop: 1, borderColor: "divider" }}>
      <Typography>Medios de pago: {result.currency} {money(result.payment_total)}</Typography>
      {receipt && <Typography>Descuentos: {result.currency} {money(result.payment_discounts)}</Typography>}
      <Typography variant="h6" color={Number(result.payment_balance) === 0 ? "success.main" : "text.primary"}>Saldo provisorio: {result.currency} {money(result.payment_balance)}</Typography>
    </Box>
    <Alert severity="info" sx={{ mx: 2, mb: 1 }}>Simulación sin emisión. Retenciones e imputación definitiva pendientes de implementación.</Alert>
  </Box>;
}
