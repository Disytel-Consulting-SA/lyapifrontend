import { useEffect, useRef, useState } from "react";
import {
  Alert, Autocomplete, Box, Button, Checkbox, CircularProgress,
  FormControlLabel, IconButton, Paper, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography, Tooltip
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import RefreshIcon from "@mui/icons-material/Refresh";
import { getOprcPartners, previewOprc } from "../../api/libertyaApi";
import type { OprcPartner, OprcPreview, OprcRow, OprcSelection } from "../../api/libertyaApi";
import type { FormProps } from "../types";

const rowKey = (row: OprcRow) => `${row.invoice_id}:${row.schedule_id}`;
const money = (value: number | string | null | undefined) =>
  value == null ? "—" : Number(value).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 8 });
const positive = (value: number | string | null) => Number(value ?? 0) > 0;
function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

interface Props extends FormProps {
  receipt: boolean;
}

function AmountField({ row, disabled, onCommit }: {
  row: OprcRow; disabled: boolean; onCommit: (amount: string) => void;
}) {
  const [value, setValue] = useState(String(row.amount ?? 0));
  useEffect(() => setValue(String(row.amount ?? 0)), [row, disabled]);
  return (
    <TextField size="small" value={value} disabled={disabled}
      slotProps={{ htmlInput: { inputMode: "decimal", "aria-label": `Importe ${row.document_no}` } }}
      sx={{ width: 125 }}
      onChange={e => setValue(e.target.value)}
      onBlur={() => {
        const normalized = value.trim().replace(",", ".");
        if (!/^\d+(\.\d{1,8})?$/.test(normalized) || !Number.isFinite(Number(normalized))) {
          setValue(String(row.amount ?? 0));
          return;
        }
        if (Number(normalized) !== Number(row.amount ?? 0)) onCommit(normalized);
        else setValue(String(row.amount ?? 0));
      }}
      onKeyDown={e => { if (e.key === "Enter") e.currentTarget.querySelector("input")?.blur(); }}
    />
  );
}

export default function OprcWindow({ form, receipt, onClose }: Props) {
  const action = receipt ? "Cobrar" : "Pagar";
  const [date, setDate] = useState(today);
  const [allInvoices, setAllInvoices] = useState(true);
  const [partner, setPartner] = useState<OprcPartner | null>(null);
  const [search, setSearch] = useState("");
  const [partners, setPartners] = useState<OprcPartner[]>([]);
  const [partnerLoading, setPartnerLoading] = useState(false);
  const [partnerError, setPartnerError] = useState<string | null>(null);
  const [result, setResult] = useState<OprcPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const selections = useRef<OprcSelection[]>([]);

  useEffect(() => {
    let cancelled = false;
    setPartnerLoading(true);
    setPartnerError(null);
    const timer = window.setTimeout(() => {
      getOprcPartners(form.target_id, search).then(items => {
        if (!cancelled) setPartners(items);
      }).catch(e => {
        if (!cancelled) { setPartners([]); setPartnerError(e instanceof Error ? e.message : String(e)); }
      }).finally(() => { if (!cancelled) setPartnerLoading(false); });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [form.target_id, search]);

  async function load(next: OprcSelection[], reset = false) {
    const id = ++generation.current;
    setError(null);
    if (reset) { setResult(null); selections.current = []; }
    if (!partner || !date) { setBusy(false); return; }
    setBusy(true);
    try {
      const data = await previewOprc(form.target_id, partner.id, date, allInvoices, next);
      if (generation.current !== id) return;
      setResult(data);
      // Conservar el modo de selección original (total/importe) si CORE la aceptó.
      selections.current = next.filter(s => data.rows.some(r =>
        r.invoice_id === s.invoice_id && r.schedule_id === s.schedule_id && positive(r.amount)));
    } catch (e) {
      if (generation.current === id) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (generation.current === id) setBusy(false);
    }
  }

  useEffect(() => {
    void load([], true);
    return () => { generation.current++; };
    // Los cambios de cabecera invalidan la selección anterior.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.target_id, partner?.id, date, allInvoices]);

  const rows = result?.rows ?? [];
  const checked = rows.filter(r => positive(r.amount)).length;
  function changeRow(row: OprcRow, amount: string | null, selected = true) {
    const next = selections.current.filter(s => s.invoice_id !== row.invoice_id || s.schedule_id !== row.schedule_id);
    if (selected && (amount === null || Number(amount) > 0))
      next.push({ invoice_id: row.invoice_id, schedule_id: row.schedule_id, amount });
    void load(next);
  }

  return (
    <Paper variant="outlined" sx={{ height: "100%", minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <Box sx={{ display: "flex", alignItems: "center", pl: 5, pr: 1, py: 1, borderBottom: 1, borderColor: "divider" }}>
        <Typography variant="h6" sx={{ flex: 1 }}>{form.name}</Typography>
        <Tooltip title="Cerrar"><IconButton onClick={onClose}><CloseIcon /></IconButton></Tooltip>
      </Box>
      <Box sx={{ p: 2, display: "flex", gap: 2, flexWrap: "wrap", alignItems: "center" }}>
        <Autocomplete
          sx={{ flex: "1 1 280px", minWidth: 0 }}
          options={partners}
          value={partner}
          loading={partnerLoading}
          filterOptions={items => items}
          getOptionLabel={item => `${item.value} — ${item.name}`}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          onInputChange={(_, text, reason) => { if (reason === "input" || reason === "clear") setSearch(text); }}
          onChange={(_, item) => setPartner(item)}
          renderInput={params => <TextField {...params} label={receipt ? "Cliente" : "Proveedor"} error={!!partnerError} helperText={partnerError} />}
        />
        <TextField type="date" label="Fecha" value={date} onChange={e => setDate(e.target.value)}
          slotProps={{ inputLabel: { shrink: true } }} />
        <FormControlLabel control={<Checkbox checked={allInvoices} onChange={e => setAllInvoices(e.target.checked)} />}
          label="Todos los vencimientos" />
        <Tooltip title="Actualizar comprobantes"><span><IconButton disabled={!partner || !date || busy}
          onClick={() => void load([], true)}><RefreshIcon /></IconButton></span></Tooltip>
      </Box>
      {error && <Alert severity="error" sx={{ mx: 2, mb: 1 }}>{error}</Alert>}
      <Box sx={{ px: 2, pb: 1, display: "flex", alignItems: "center", gap: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Comprobantes pendientes</Typography>
        {busy && <CircularProgress size={18} />}
      </Box>
      <TableContainer sx={{ flex: 1, minHeight: 0 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell padding="checkbox">
              <Checkbox checked={rows.length > 0 && checked === rows.length}
                indeterminate={checked > 0 && checked < rows.length}
                disabled={!rows.length || busy}
                slotProps={{ input: { "aria-label": "Seleccionar todos los comprobantes" } }}
                onChange={(_, selected) => void load(selected ? rows.map(r => ({
                  invoice_id: r.invoice_id, schedule_id: r.schedule_id, amount: null
                })) : [])} />
            </TableCell>
            <TableCell>Comprobante</TableCell><TableCell>Fecha</TableCell><TableCell>Vencimiento</TableCell>
            <TableCell>Moneda</TableCell><TableCell align="right">Pendiente</TableCell>
            <TableCell align="right">Pendiente {result?.currency}</TableCell>
            <TableCell align="right">A {action.toLowerCase()}</TableCell>
            <TableCell align="right">A {action.toLowerCase()} {result?.currency}</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {rows.map(row => <TableRow key={rowKey(row)} selected={positive(row.amount)} hover>
              <TableCell padding="checkbox"><Checkbox checked={positive(row.amount)} disabled={busy}
                onChange={(_, selected) => changeRow(row, null, selected)} /></TableCell>
              <TableCell>{row.document_no}{row.schedule_id > 0 && <Typography variant="caption" sx={{ display: "block" }}>Cuota {row.schedule_id}</Typography>}</TableCell>
              <TableCell>{row.date_invoiced ?? "—"}</TableCell><TableCell>{row.due_date ?? "—"}</TableCell>
              <TableCell>{row.currency}</TableCell><TableCell align="right">{money(row.open_amount)}</TableCell>
              <TableCell align="right">{money(row.open_company_amount)}</TableCell>
              <TableCell align="right"><AmountField row={row} disabled={busy} onCommit={amount => changeRow(row, amount)} /></TableCell>
              <TableCell align="right">{money(row.company_amount)}</TableCell>
            </TableRow>)}
            {!rows.length && <TableRow><TableCell colSpan={9} align="center" sx={{ py: 5, color: "text.secondary" }}>
              {!partner ? "Seleccione una entidad comercial para consultar sus comprobantes." :
                busy ? "Recuperando comprobantes…" : error ? "No se pudo recuperar la consulta." : "No hay comprobantes pendientes."}
            </TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Box sx={{ p: 2, borderTop: 1, borderColor: "divider", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
        <Typography color="text.secondary">{checked} de {rows.length} comprobantes seleccionados</Typography>
        <Box sx={{ flex: 1 }} />
        <Typography variant="h6">Total a {action.toLowerCase()}: {result?.currency ?? ""} {money(result?.total ?? 0)}</Typography>
        <Tooltip title="Los medios de pago se incorporarán en la próxima etapa"><span>
          <Button variant="contained" disabled>Medios de pago</Button>
        </span></Tooltip>
      </Box>
    </Paper>
  );
}
