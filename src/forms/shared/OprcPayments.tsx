import { useState } from "react";
import { Alert, Box, Button, IconButton, MenuItem, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography } from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import type { OprcPaymentMedium, OprcPaymentType, OprcPreview } from "../../api/libertyaApi";
import { availableEditors, paymentEditors } from "./payments/registry";
import { money } from "./payments/types";
import { OptionField } from "./payments/PaymentFields";

interface Props {
  receipt: boolean;
  date: string;
  result: OprcPreview;
  media: OprcPaymentMedium[];
  busy: boolean;
  dimensions: { campaign_id?: number; project_id?: number };
  onDimensionsChange: (dimensions: Props["dimensions"]) => void;
  onChange: (media: OprcPaymentMedium[]) => Promise<boolean>;
}
export default function OprcPayments({ receipt, date, result, media, busy, dimensions, onDimensionsChange, onChange }: Props) {
  const [type, setType] = useState<OprcPaymentType>("cash");
  const [editing, setEditing] = useState<number | null>(null);
  const [epoch, setEpoch] = useState(0);
  const options = result.payment_options;
  if (!options) return <Alert severity="warning">No se pudieron recuperar las opciones de medios de pago.</Alert>;
  const editors = availableEditors(options, receipt);
  const active = editors.find(e => e.type === type) ?? (editing === null ? editors[0] : undefined);
  const Editor = active?.Editor;
  function resetEditor() {
    setEditing(null);
    setEpoch(e => e + 1);
  }
  async function save(item: OprcPaymentMedium) {
    const next = editing === null ? [...media, item] : media.map((m, i) => i === editing ? item : m);
    const ok = await onChange(next);
    if (ok) resetEditor();
    return ok;
  }
  return <Box sx={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
    {(options.dimensions?.campaigns !== undefined || options.dimensions?.projects !== undefined) &&
      <Box sx={{ px: 2, pt: 2, display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2,minmax(0,1fr))" }, gap: 1.5 }}>
        {options.dimensions?.campaigns !== undefined &&
          <OptionField label="Campaña" value={dimensions.campaign_id ?? ""} options={options.dimensions.campaigns}
            disabled={busy || media.length > 0} onChange={id => onDimensionsChange({ ...dimensions, campaign_id: id === "" ? undefined : id })} />}
        {options.dimensions?.projects !== undefined &&
          <OptionField label="Proyecto" value={dimensions.project_id ?? ""} options={options.dimensions.projects}
            disabled={busy || media.length > 0} onChange={id => onDimensionsChange({ ...dimensions, project_id: id === "" ? undefined : id })} />}
      </Box>}
    {Editor && active ? <Box sx={{ p: 2, display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3,minmax(0,1fr))" }, gap: 1.5 }}>
      <TextField size="small" select label="Tipo" value={active.type} disabled={busy || editing !== null} onChange={e => {
        setType(e.target.value as OprcPaymentType);
        resetEditor();
      }}>
        {editors.map(e => <MenuItem key={e.type} value={e.type}>{e.label}</MenuItem>)}
      </TextField>
      <Editor key={`${active.type}:${epoch}`} options={options} receipt={receipt} date={date} currency={result.currency}
        balance={result.payment_balance} busy={busy} initial={editing === null ? undefined : media[editing]}
        onSave={save} onCancel={editing === null ? undefined : resetEditor} />
    </Box> : <Alert severity="info" sx={{ m: 2 }}>{editing === null ? "No hay tipos de pago habilitados que estén implementados para este contexto." : "El tipo del medio a editar ya no está habilitado."}{editing !== null && <Button onClick={resetEditor} disabled={busy}>Cancelar edición</Button>}</Alert>}
    <TableContainer sx={{ flex: 1, minHeight: 0 }}>
      <Table size="small" stickyHeader>
        <TableHead><TableRow><TableCell>Tipo</TableCell><TableCell>Cuenta / documento</TableCell>{receipt && <TableCell>Medio de cobro</TableCell>}<TableCell>Referencia</TableCell><TableCell align="right">Importe {result.currency}</TableCell><TableCell /></TableRow></TableHead>
        <TableBody>
          {media.map((item, index) => {
            const definition = paymentEditors[item.type];
            return <TableRow key={index} selected={editing === index}>
              <TableCell>{definition.label}</TableCell>
              <TableCell>{definition.sourceLabel(options, item)}</TableCell>
              {receipt && <TableCell>{definition.configured(options).find(m => m.id === item.payment_medium_id)?.name ?? "—"}</TableCell>}
              <TableCell>{item.reference ?? (item.type === "check" && !receipt ? "Automático" : "—")}{item.date && <> · {item.date.split("-").reverse().join("/")}</>}{item.due_date && <> · Vto. {item.due_date.split("-").reverse().join("/")}</>}{item.coupon_batch && <> · Lote {item.coupon_batch}</>}</TableCell>
              <TableCell align="right">{money(item.amount)}</TableCell>
              <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                <Tooltip title="Editar medio"><span><IconButton size="small" aria-label="Editar medio" disabled={busy || editing !== null || !editors.some(e => e.type === item.type)}
                  onClick={() => { setType(item.type); setEditing(index); setEpoch(e => e + 1); }}><EditIcon /></IconButton></span></Tooltip>
                <Tooltip title="Quitar medio"><span><IconButton size="small" aria-label="Quitar medio" disabled={busy || editing !== null}
                  onClick={() => void onChange(media.filter((_, i) => i !== index))}><DeleteIcon /></IconButton></span></Tooltip>
              </TableCell>
            </TableRow>;
          })}
          {!media.length && <TableRow><TableCell colSpan={receipt ? 6 : 5} align="center" sx={{ py: 4, color: "text.secondary" }}>Sin medios de pago agregados.</TableCell></TableRow>}
        </TableBody>
      </Table>
    </TableContainer>
    <Box sx={{ px: 2, py: 1.5, display: "flex", gap: 2, flexWrap: "wrap", justifyContent: "flex-end", borderTop: 1, borderColor: "divider" }}>
      {result.exchange_difference != null &&
        (result.document_exchange_rate || Number(result.exchange_difference) !== 0) &&
        <Typography>Diferencia de cambio: {result.currency} {money(result.exchange_difference)}</Typography>}
      <Typography>Medios de pago: {result.currency} {money(result.payment_total)}</Typography>
      {receipt && <Typography>Descuentos: {result.currency} {money(result.payment_discounts)}</Typography>}
      <Typography variant="h6" color={Number(result.payment_balance) === 0 ? "success.main" : "text.primary"}>Saldo provisorio: {result.currency} {money(result.payment_balance)}</Typography>
    </Box>
    <Alert severity="info" sx={{ mx: 2, mb: 1 }}>Simulación sin emisión. Retenciones e imputación definitiva pendientes de implementación.</Alert>
  </Box>;
}
