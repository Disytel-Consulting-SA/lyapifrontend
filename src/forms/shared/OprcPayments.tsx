import { useState } from "react";
import { Alert, Box, Button, IconButton, MenuItem, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography } from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import type { OprcPaymentMedium, OprcPaymentType, OprcPreview, OprcPaymentSuggestionRequest } from "../../api/libertyaApi";
import { availableEditors, paymentEditors } from "./payments/registry";
import { money } from "./payments/types";
import ReferenceZoom, { ReferenceZoomContext } from "../../components/ReferenceZoom";
import { OptionField } from "./payments/PaymentFields";

interface Props {
  receipt: boolean;
  date: string;
  result: OprcPreview;
  media: OprcPaymentMedium[];
  busy: boolean;
  dimensions: { campaign_id?: number; project_id?: number };
  onDimensionsChange: (dimensions: Props["dimensions"]) => void;
  onCurrencyChange: (currencyId: number) => Promise<boolean>;
  onRefresh: () => void;
  onSuggest: (candidate: OprcPaymentSuggestionRequest, existing: OprcPaymentMedium[]) => Promise<string>;
  onChange: (media: OprcPaymentMedium[]) => Promise<boolean>;
}
export default function OprcPayments({ receipt, date, result, media, busy, dimensions, onDimensionsChange, onCurrencyChange, onChange, onRefresh, onSuggest }: Props) {
  const [type, setType] = useState<OprcPaymentType>("cash");
  const [editing, setEditing] = useState<number | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [rateDraft, setRateDraft] = useState<string | null>(null);
  const mainOptions = result.payment_options;
  const selectedCurrencyId = mainOptions?.currency_id ?? result.currency_id;
  const editorCurrencyId = editing === null ? selectedCurrencyId : media[editing]?.currency_id ?? result.currency_id;
  const options = result.payment_options_by_currency?.[String(editorCurrencyId)] ?? mainOptions;
  if (!options) return <Alert severity="warning">No se pudieron recuperar las opciones de medios de pago.</Alert>;
  const editors = availableEditors(options, receipt);
  const active = editors.find(e => e.type === type) ?? (editing === null ? editors[0] : undefined);
  const Editor = active?.Editor;
  const currencyOptions = result.payment_currencies ?? [{ id: result.currency_id, name: result.currency, rate: "1" }];
  const editorCurrency = currencyOptions.find(c => c.id === editorCurrencyId);
  const foreign = editorCurrencyId !== result.currency_id;
  const manualRate = foreign && !!active &&
    (active.type === "cash" || active.type === "transfer" || (active.type === "check" && !receipt));
  const historicalRate = foreign && active?.type === "advance";
  const manualOverride = rateDraft ?? (editing === null ? undefined : media[editing]?.exchange_rate);
  const rate = manualOverride ?? editorCurrency?.rate ?? "";
  const normalizedRate = (manualOverride ?? "").trim().replace(",", ".");
  const hasManualOverride = manualRate && normalizedRate !== "";
  const rateValid = !foreign || historicalRate ||
    (hasManualOverride ? /^\d+(\.\d{1,8})?$/.test(normalizedRate) && Number(normalizedRate) > 0 &&
        normalizedRate.replace(".", "").length <= 20 : Number(editorCurrency?.rate ?? 0) > 0);
  const showEquivalent = foreign || media.some(item => (item.currency_id ?? result.currency_id) !== result.currency_id);
  function resetEditor() {
    setEditing(null);
    setRateDraft(null);
    setEpoch(e => e + 1);
  }
  async function save(item: OprcPaymentMedium) {
    if (!rateValid) return false;
    const value = { ...item, currency_id: result.payment_currencies ? editorCurrencyId : undefined,
      exchange_rate: hasManualOverride ? normalizedRate : undefined };
    const next = editing === null ? [...media, value] : media.map((m, i) => i === editing ? value : m);
    const ok = await onChange(next);
    if (ok) resetEditor();
    return ok;
  }
  return <ReferenceZoomContext.Provider value={{ sales: receipt, refresh: onRefresh, disabled: busy }}><Box sx={{ display: "flex", flexDirection: "column", flex: "1 0 auto" }}>
    <Box sx={{ px: 1.5, pt: 0.5, display: "flex", justifyContent: "flex-end" }}><Button size="small" disabled={busy} onClick={onRefresh}>Actualizar listas</Button></Box>
    {(mainOptions?.dimensions?.campaigns !== undefined || mainOptions?.dimensions?.projects !== undefined) &&
      <Box sx={{ px: 1.5, pt: 0.75, display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2,minmax(0,1fr))" }, rowGap: 0.75, columnGap: 1.5 }}>
        {mainOptions?.dimensions?.campaigns !== undefined &&
          <OptionField zoomTable="C_Campaign" label="Campaña" value={dimensions.campaign_id ?? ""} options={mainOptions.dimensions.campaigns}
            disabled={busy || media.length > 0} onChange={id => onDimensionsChange({ ...dimensions, campaign_id: id === "" ? undefined : id })} />}
        {mainOptions?.dimensions?.projects !== undefined &&
          <OptionField zoomTable="C_Project" label="Proyecto" value={dimensions.project_id ?? ""} options={mainOptions.dimensions.projects}
            disabled={busy || media.length > 0} onChange={id => onDimensionsChange({ ...dimensions, project_id: id === "" ? undefined : id })} />}
      </Box>}
    {result.payment_currencies && <Box sx={{ px: 1.5, pt: 0.75, display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3,minmax(0,1fr))" }, rowGap: 0.75, columnGap: 1.5 }}>
      <ReferenceZoom table="C_Currency" recordId={editorCurrencyId}><TextField size="small" select label="Moneda del medio de pago" value={editorCurrencyId} disabled={busy || editing !== null}
        onChange={e => { void onCurrencyChange(Number(e.target.value)).then(ok => { if (ok) resetEditor(); }); }}>
        {currencyOptions.map(c => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
      </TextField></ReferenceZoom>
      {foreign && active && <TextField size="small" label={`Tasa del medio (${result.currency}/${editorCurrency?.name ?? ""})`}
        value={historicalRate ? (editing === null ? "Histórica del anticipo" : result.payment_details?.[editing]?.exchange_rate ?? "Histórica del anticipo") :
          manualRate ? rate : editorCurrency?.rate ?? ""}
        disabled={busy} error={!rateValid} onChange={e => setRateDraft(e.target.value)}
        slotProps={{ input: { readOnly: !manualRate }, inputLabel: { shrink: true }, htmlInput: { inputMode: "decimal" } }}
        helperText={!rateValid ? (manualRate ? "Ingrese una tasa válida o configure la tasa del día." : "Configure una tasa del día para esta moneda.") : historicalRate ?
          "La determina CORE al aplicar el anticipo." : manualRate ? "Tasa independiente del comprobante. Vacíe para usar la tasa del día." : "Tasa de conversión de CORE."} />}
    </Box>}
    {Editor && active ? <Box sx={{ p: 1.5, display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3,minmax(0,1fr))" }, rowGap: 0.75, columnGap: 1.5 }}>
      <TextField size="small" select label="Tipo" value={active.type} disabled={busy || editing !== null} onChange={e => {
        setType(e.target.value as OprcPaymentType);
        resetEditor();
      }}>
        {editors.map(e => <MenuItem key={e.type} value={e.type}>{e.label}</MenuItem>)}
      </TextField>
      <Editor key={`${editorCurrencyId}:${active.type}:${epoch}`} options={options} receipt={receipt} date={date} currency={editorCurrency?.name ?? result.currency}
        busy={busy} foreignCurrency={foreign} rateValid={rateValid} initial={editing === null ? undefined : media[editing]}
        onSuggest={details => onSuggest({ ...details, type: active.type, currency_id: editorCurrencyId,
          exchange_rate: hasManualOverride ? normalizedRate : undefined }, media.filter((_, index) => index !== editing))}
        onSave={save} onCancel={editing === null ? undefined : resetEditor} />
    </Box> : <Alert severity="info" sx={{ m: 2 }}>{editing === null ? "No hay tipos de pago habilitados que estén implementados para este contexto." : "El tipo del medio a editar ya no está habilitado."}{editing !== null && <Button onClick={resetEditor} disabled={busy}>Cancelar edición</Button>}</Alert>}
    <TableContainer sx={{ flex: "1 0 auto", minHeight: 120, maxHeight: "55vh" }}>
      <Table size="small" stickyHeader>
        <TableHead><TableRow><TableCell>Tipo</TableCell><TableCell>Cuenta / documento</TableCell>{receipt && <TableCell>Medio de cobro</TableCell>}<TableCell>Referencia</TableCell><TableCell align="right">Importe</TableCell>{showEquivalent && <TableCell align="right">Equivalente {result.currency}</TableCell>}<TableCell /></TableRow></TableHead>
        <TableBody>
          {media.map((item, index) => {
            const definition = paymentEditors[item.type];
            const itemCurrency = item.currency_id ?? result.currency_id;
            const itemOptions = result.payment_options_by_currency?.[String(itemCurrency)] ?? options;
            const detail = result.payment_details?.[index];
            const code = currencyOptions.find(c => c.id === itemCurrency)?.name ?? result.currency;
            return <TableRow key={index} selected={editing === index}>
              <TableCell>{definition.label}</TableCell>
              <TableCell>{definition.sourceLabel(itemOptions, item)}</TableCell>
              {receipt && <TableCell>{definition.configured(itemOptions).find(m => m.id === item.payment_medium_id)?.name ?? "—"}</TableCell>}
              <TableCell>{item.reference ?? (item.type === "check" && !receipt ? "Automático" : "—")}{item.date && <> · {item.date.split("-").reverse().join("/")}</>}{item.due_date && <> · Vto. {item.due_date.split("-").reverse().join("/")}</>}{item.coupon_batch && <> · Lote {item.coupon_batch}</>}</TableCell>
              <TableCell align="right">{code} {money(item.amount)}</TableCell>
              {showEquivalent && <TableCell align="right">{detail ? money(detail.company_amount) : "—"}
                {itemCurrency !== result.currency_id && detail?.exchange_rate && <Typography variant="caption" sx={{ display: "block", color: "text.secondary" }}>Tasa {detail.exchange_rate}</Typography>}
              </TableCell>}
              <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                <Tooltip title="Editar medio"><span><IconButton size="small" aria-label="Editar medio" disabled={busy || editing !== null || !availableEditors(itemOptions, receipt).some(e => e.type === item.type)}
                  onClick={() => { setType(item.type); setEditing(index); setRateDraft(null); setEpoch(e => e + 1); }}><EditIcon /></IconButton></span></Tooltip>
                <Tooltip title="Quitar medio"><span><IconButton size="small" aria-label="Quitar medio" disabled={busy || editing !== null}
                  onClick={() => void onChange(media.filter((_, i) => i !== index))}><DeleteIcon /></IconButton></span></Tooltip>
              </TableCell>
            </TableRow>;
          })}
          {!receipt && result.automatic_withholdings?.map((item, index) =>
            <TableRow key={`withholding-${index}`}>
              <TableCell>Retención automática</TableCell><TableCell>{item.name}</TableCell>
              <TableCell>Calculada por CORE</TableCell><TableCell align="right">{result.currency} {money(item.amount)}</TableCell>
              {showEquivalent && <TableCell align="right">{money(item.amount)}</TableCell>}
              <TableCell />
            </TableRow>)}
          {!media.length && !result.automatic_withholdings?.length && <TableRow><TableCell colSpan={(receipt ? 6 : 5) + (showEquivalent ? 1 : 0)} align="center" sx={{ py: 4, color: "text.secondary" }}>Sin medios de pago agregados.</TableCell></TableRow>}
        </TableBody>
      </Table>
    </TableContainer>
  </Box></ReferenceZoomContext.Provider>;
}

/** Totales fuera del área desplazable del editor y de la tabla. */
export function OprcPaymentSummary({ receipt, result }: Pick<Props, "receipt" | "result">) {
  return <>
    <Box sx={{ px: 1.5, py: 1, display: "flex", gap: 2, flexWrap: "wrap", justifyContent: "flex-end", borderTop: 1, borderColor: "divider" }}>
      {result.exchange_difference != null &&
        (result.document_exchange_rate || Number(result.exchange_difference) !== 0) &&
        <Typography>Diferencia de cambio: {result.currency} {money(result.exchange_difference)}</Typography>}
      <Typography>Medios de pago: {result.currency} {money(result.payment_total)}</Typography>
      {result.withholding_total != null &&
        <Typography>Retenciones: {result.currency} {money(result.withholding_total)}</Typography>}
      {receipt && result.overdue_charge != null && Number(result.overdue_charge) !== 0 &&
        <Typography>Cargo por vencimiento (incluido en total): {result.currency} {money(result.overdue_charge)}</Typography>}
      {receipt && <Typography>{Number(result.payment_discounts) < 0 ? "Recargos" : "Descuentos"}: {result.currency} {money(Math.abs(Number(result.payment_discounts ?? 0)))}</Typography>}
      <Typography variant="h6" color={Number(result.payment_balance) === 0 ? "success.main" : "text.primary"}>Saldo provisorio: {result.currency} {money(result.payment_balance)}</Typography>
    </Box>
    {result.issuance?.eligible ? <Alert severity="success" sx={{ mx: 1.5, mb: 0.5 }}>Operación lista para confirmar y emitir.</Alert> :
      <Alert severity="info" sx={{ mx: 1.5, mb: 0.5 }}>{result.issuance?.reason ?? "Simulación sin emisión. Recalcule para verificar disponibilidad de emisión."}</Alert>}
  </>;
}
