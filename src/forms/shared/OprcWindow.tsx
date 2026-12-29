import ReferenceZoom from "../../components/ReferenceZoom";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogTitle, DialogContent, DialogActions,
  FormControlLabel, IconButton, MenuItem, Paper, Radio, RadioGroup, Tab, Tabs, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography, Tooltip
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import RefreshIcon from "@mui/icons-material/Refresh";
import { getOprcOptions, getOprcPartners, previewOprc, issueOprc, OprcIssueError } from "../../api/libertyaApi";
import type { OprcOptions, OprcPartner, OprcPreview, OprcRow, OprcSelection, OprcPaymentMedium, OprcDocumentExchangeRate, OprcDocumentExchangeRateRequest, OprcIssued, OprcHeader, OprcExchangeResolution, OprcPaymentSuggestionRequest, OprcGroupingRequest, OprcReceiptPos } from "../../api/libertyaApi";
import { getSessionContext } from "../../auth";
import type { FormProps } from "../types";
import RemoteSearchField from "../../components/RemoteSearchField";
import OprcPayments, { OprcPaymentSummary } from "./OprcPayments";
import OprcIssuedDocument from "./OprcIssuedDocument";
import AdditionalAuthorizationFields from "../../components/AdditionalAuthorizationFields";

const rowKey = (row: OprcRow) => `${row.invoice_id}:${row.schedule_id}`;
const money = (value: number | string | null | undefined) =>
  value == null ? "—" : Number(value).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 8 });
const positive = (value: number | string | null) => Number(value ?? 0) > 0;
const selectedRow = (row: OprcRow) => positive(row.amount) || positive(row.company_amount);
const formatDate = (date: string | null) => date ? date.split("-").reverse().join("/") : "—";
function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

interface Props extends FormProps {
  receipt: boolean;
}

function AmountField({ amount, label, disabled, onCommit }: {
  amount: number | string | null; label: string; disabled: boolean; onCommit: (amount: string) => void;
}) {
  const [value, setValue] = useState(String(amount ?? 0));
  useEffect(() => setValue(String(amount ?? 0)), [amount, disabled]);
  return (
    <TextField size="small" value={value} disabled={disabled}
      slotProps={{ htmlInput: { inputMode: "decimal", "aria-label": label } }}
      sx={{ width: 120 }}
      onChange={e => setValue(e.target.value)}
      onBlur={() => {
        const normalized = value.trim().replace(",", ".");
        if (!/^\d+(\.\d{1,8})?$/.test(normalized) || !Number.isFinite(Number(normalized))) {
          setValue(String(amount ?? 0));
          return;
        }
        if (Number(normalized) !== Number(amount ?? 0)) onCommit(normalized);
        else setValue(String(amount ?? 0));
      }}
      onKeyDown={e => { if (e.key === "Enter") e.currentTarget.querySelector("input")?.blur(); }}
    />
  );
}

function DocumentRateField({ exchange, currency, disabled, onCommit }: {
  exchange: OprcDocumentExchangeRate; currency: string | undefined; disabled: boolean;
  onCommit: (rate: OprcDocumentExchangeRateRequest | null) => void;
}) {
  const [value, setValue] = useState(String(exchange.rate ?? ""));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    setValue(String(exchange.rate ?? ""));
    setInvalid(false);
  }, [exchange.currency_id, exchange.rate, exchange.manual, disabled]);
  const commit = () => {
    const normalized = value.trim().replace(",", ".");
    if (normalized === "") {
      setInvalid(false);
      if (exchange.manual) onCommit(null);
      else setValue(String(exchange.rate ?? ""));
      return;
    }
    if (normalized === String(exchange.rate ?? "")) { setInvalid(false); return; }
    if (!/^\d+(\.\d{1,8})?$/.test(normalized) ||
        !Number.isFinite(Number(normalized)) || Number(normalized) <= 0 ||
        normalized.replace(".", "").length > 20) {
      setInvalid(true);
      setValue(String(exchange.rate ?? ""));
      return;
    }
    setInvalid(false);
    onCommit({ currency_id: exchange.currency_id, rate: normalized });
  };
  return <TextField size="small" label={`Tasa del comprobante (${currency ?? ""}/${exchange.currency})`}
    value={value} disabled={disabled} error={invalid}
    helperText={invalid ? "Tasa inválida; se conservó el valor anterior." :
      exchange.manual ? (disabled ? "Tasa manual." : "Tasa manual · vacíe el campo para volver a la tasa del día.") :
        exchange.rate == null ? "Sin tasa del día; puede ingresar una tasa manual." : "Tasa del día propuesta por Libertya."}
    onChange={e => { setValue(e.target.value); setInvalid(false); }}
    onBlur={commit}
    onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.querySelector("input")?.blur(); } }}
    slotProps={{ htmlInput: { inputMode: "decimal" }, inputLabel: { shrink: true } }} />;
}

function ReceiptPosField({ pos, disabled, onCommit }: {
  pos: OprcReceiptPos; disabled: boolean; onCommit: (number: number | null) => void;
}) {
  const [value, setValue] = useState(String(pos.number ?? ""));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    setValue(String(pos.number ?? ""));
    setInvalid(false);
  }, [pos.number, pos.automatic, disabled]);
  const commit = () => {
    if (disabled || pos.automatic) return;
    const normalized = value.trim();
    if (!normalized) {
      setInvalid(false);
      if (pos.number != null) onCommit(null);
      return;
    }
    const number = Number(normalized);
    if (!/^\d+$/.test(normalized) || !Number.isInteger(number) || number <= 0 || number > 2147483647) {
      setInvalid(true);
      setValue(String(pos.number ?? ""));
      return;
    }
    setInvalid(false);
    setValue(String(number));
    if (number !== pos.number) onCommit(number);
  };
  return <TextField size="small" label="Punto de venta" value={value}
    disabled={disabled} error={invalid}
    helperText={invalid ? "Ingrese un número entero positivo." :
      pos.automatic ? "Determinado por CORE." : "Ingrese el punto de venta si corresponde."}
    slotProps={{ input: { readOnly: pos.automatic }, htmlInput: { inputMode: "numeric" }, inputLabel: { shrink: true } }}
    onChange={e => { setValue(e.target.value); setInvalid(false); }}
    onBlur={commit}
    onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.querySelector("input")?.blur(); } }} />;
}

export default function OprcWindow({ form, receipt, onClose }: Props) {
  const action = receipt ? "Cobrar" : "Pagar";
  const session = getSessionContext();
  const [orgId, setOrgId] = useState<number | undefined>(session?.orgId);
  const [options, setOptions] = useState<OprcOptions | null>(null);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [docType, setDocType] = useState<number | "">("");
  const [paymentRule, setPaymentRule] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(today);
  const [dueDate, setDueDate] = useState(today);
  const [allInvoices, setAllInvoices] = useState(true);
  const [advance, setAdvance] = useState(false);
  const [advanceAmount, setAdvanceAmount] = useState("0");
  const [partner, setPartner] = useState<OprcPartner | null>(null);
  const searchPartners = useCallback((text: string, page: number) => getOprcPartners(form.target_id, text, page), [form.target_id]);
  const [result, setResult] = useState<OprcPreview | null>(null);
  const [exchangeResolution, setExchangeResolution] = useState<OprcExchangeResolution>();
  const [step, setStep] = useState(0);
  const [media, setMedia] = useState<OprcPaymentMedium[]>([]);
  const [dimensions, setDimensions] = useState<{ campaign_id?: number; project_id?: number }>({});
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [approvalUsername, setApprovalUsername] = useState("");
  const [approvalPassword, setApprovalPassword] = useState("");
  const [issued, setIssued] = useState<OprcIssued | null>(null);
  const [uncertain, setUncertain] = useState<{ number: string; message: string } | null>(null);
  const [reloadOptions, setReloadOptions] = useState(0);
  const issueLock = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const selections = useRef<OprcSelection[]>([]);
  const grouping = useRef<OprcGroupingRequest | undefined>(undefined);
  const receiptPos = useRef<number | undefined>(undefined);
  const effectiveOrg = orgId ?? options?.org_id;
  const optionsReady = !!options && options.org_id === effectiveOrg && !optionsLoading && !optionsError;
  const cutoff = options?.independent_due_date ? dueDate : date;
  const currency = result?.currency ?? options?.currency;

  useEffect(() => {
    let cancelled = false;
    setOptionsLoading(true);
    setOptionsError(null);
    getOprcOptions(form.target_id, orgId).then(data => {
      if (cancelled) return;
      setOptions(data);
      setDocType(data.default_document_type_id ?? "");
      setPaymentRule(data.default_payment_rule);
    }).catch(e => {
      if (!cancelled) setOptionsError(e instanceof Error ? e.message : String(e));
    }).finally(() => { if (!cancelled) setOptionsLoading(false); });
    return () => { cancelled = true; };
  }, [form.target_id, orgId, reloadOptions]);

  function previewHeader(reset: boolean, payments?: OprcPaymentMedium[], nextDimensions = dimensions,
      nextRate: OprcDocumentExchangeRateRequest | null = result?.document_exchange_rate?.manual &&
        result.document_exchange_rate.rate != null
        ? { currency_id: result.document_exchange_rate.currency_id, rate: String(result.document_exchange_rate.rate) } : null,
      paymentCurrencyId = result?.payment_options?.currency_id, nextExchange = exchangeResolution,
      nextGrouping = grouping.current, nextReceiptPos: number | null | undefined = receiptPos.current): OprcHeader {
    return {
      org_id: effectiveOrg,
      document_type_id: docType === "" ? undefined : docType,
      description,
      payment_rule: paymentRule,
      due_date: advance || allInvoices ? date : cutoff,
      advance, advance_amount: advance ? advanceAmount : undefined,
      grouping: receipt && !advance ? (reset ? { mode: "default" } : nextGrouping) : undefined,
      receipt_pos: receipt && !reset ? nextReceiptPos ?? undefined : undefined,
      payment_media: payments,
      exchange_resolution: payments !== undefined && !reset ? nextExchange : undefined,
      payment_currency_id: payments === undefined ? undefined : paymentCurrencyId,
      document_exchange_rate: !reset && nextRate ? nextRate : undefined,
      ...(payments === undefined ? {} : nextDimensions),
    };
  }

  async function load(next: OprcSelection[], reset = false, payments?: OprcPaymentMedium[],
      nextDimensions = dimensions,
      nextRate: OprcDocumentExchangeRateRequest | null = result?.document_exchange_rate?.manual &&
        result.document_exchange_rate.rate != null
        ? { currency_id: result.document_exchange_rate.currency_id, rate: String(result.document_exchange_rate.rate) } : null,
      paymentCurrencyId = result?.payment_options?.currency_id,
      nextExchange = exchangeResolution,
      nextGrouping = grouping.current,
      nextReceiptPos: number | null | undefined = receiptPos.current): Promise<boolean> {
    const id = ++generation.current;
    setError(null);
    if (reset) { setResult(null); selections.current = []; grouping.current = undefined; receiptPos.current = undefined; setStep(0); setMedia([]); setDimensions({}); setExchangeResolution(undefined); }
    if (!partner || !date || !optionsReady || (!advance && !allInvoices && !cutoff)) {
      setBusy(false);
      return false;
    }
    setBusy(true);
    try {
      const data = await previewOprc(form.target_id, partner.id, date, advance || allInvoices, advance ? [] : next,
        previewHeader(reset, payments, nextDimensions, nextRate, paymentCurrencyId, nextExchange, nextGrouping, nextReceiptPos));
      if (generation.current !== id) return false;
      if (payments !== undefined && !data.payment_options) throw new Error("La REST API no admite todavía medios de pago.");
      setResult(data);
      receiptPos.current = data.receipt_pos && !data.receipt_pos.automatic ? data.receipt_pos.number ?? undefined : undefined;
      // Conservar el importe propuesto al abrir el cliente, sin recalcularlo
      // implícitamente al cambiar de medio de pago o moneda.
      grouping.current = data.grouping
        ? data.grouping.mode === "all" ? { mode: "all" } : { mode: "amount", amount: data.grouping.amount }
        : undefined;
      setExchangeResolution(payments !== undefined && !reset ? nextExchange : undefined);
      setMedia(payments ?? []);
      if (payments !== undefined) setDimensions(nextDimensions);
      selections.current = data.grouping ? [] : next.filter(s => data.rows.some(r =>
        r.invoice_id === s.invoice_id && r.schedule_id === s.schedule_id && selectedRow(r)));
      return true;
    } catch (e) {
      if (generation.current === id) setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      if (generation.current === id) setBusy(false);
    }
  }

  async function suggestPayment(candidate: OprcPaymentSuggestionRequest, existing: OprcPaymentMedium[]): Promise<string> {
    if (busy || !partner || !optionsReady) throw new Error("No se puede calcular el saldo en este momento.");
    const id = ++generation.current;
    setBusy(true);
    try {
      const data = await previewOprc(form.target_id, partner.id, date, advance || allInvoices,
        advance ? [] : selections.current, {
          ...previewHeader(false, existing, dimensions, undefined, candidate.currency_id),
          suggest_payment: candidate,
        });
      if (generation.current !== id) throw new Error("La operación cambió; vuelva a calcular el saldo.");
      const suggestion = data.payment_suggestion;
      if (!suggestion || suggestion.currency_id !== candidate.currency_id ||
          typeof suggestion.amount !== "string" || !/^\d+(\.\d{1,8})?$/.test(suggestion.amount))
        throw new Error("La REST API no devolvió un importe sugerido válido.");
      // No sustituir la simulación confirmada ni modificar los medios cargados.
      return suggestion.amount;
    } finally {
      if (generation.current === id) setBusy(false);
    }
  }

  useEffect(() => {
    void load([], true);
    return () => { generation.current++; };
    // La descripción es un dato de cabecera: su edición no requiere recalcular los comprobantes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.target_id, partner?.id, date, allInvoices, cutoff, effectiveOrg, optionsReady, paymentRule, docType, advance, advanceAmount]);

  const rows = result?.rows ?? [];
  const checked = rows.filter(selectedRow).length;
  const grouped = !advance && !!result?.grouping;
  const canProceed = !!partner && !!result && !result.grouping?.error && (!grouped || !error) && Number(result.total) > 0 && docType !== "" && optionsReady && !busy;
  async function openPayments() {
    if (canProceed && await load(selections.current, false, media)) setStep(1);
  }
  function backToSelection() {
    setStep(0);
  }
  function changeGrouping(next: OprcGroupingRequest) {
    if (!busy && grouped) void load([], false, undefined, dimensions, undefined, undefined, undefined, next);
  }
  function changeRow(row: OprcRow, amount: string | null, selected = true, companyCurrency = false) {
    if (grouped) return;
    const next = selections.current.filter(s => s.invoice_id !== row.invoice_id || s.schedule_id !== row.schedule_id);
    if (selected && (amount === null || Number(amount) > 0))
      next.push({ invoice_id: row.invoice_id, schedule_id: row.schedule_id, amount, company_currency: companyCurrency });
    void load(next);
  }

  // La confirmación usa el mismo contrato que el preview; no se convierten importes en el cliente.
  function clearApproval() {
    setApprovalUsername("");
    setApprovalPassword("");
  }

  function closeConfirmation() {
    clearApproval();
    setConfirmOpen(false);
  }

  const approval = result?.issuance?.authorization;
  const approvalReady = !approval || (!!approvalPassword.trim()
    && (approval.mode === "unique_key" || !!approvalUsername.trim()));

  async function emit() {
    const confirmation = result?.issuance;
    if (issueLock.current || busy || !partner || !confirmation?.eligible ||
        !confirmation.document_no || !confirmation.fingerprint || docType === "" || !approvalReady) return;
    issueLock.current = true;
    setBusy(true);
    setError(null);
    const number = confirmation.document_no;
    const header: OprcHeader = {
      org_id: effectiveOrg, document_type_id: docType, description, payment_rule: paymentRule,
      due_date: advance || allInvoices ? date : cutoff, advance, advance_amount: advance ? advanceAmount : undefined,
      grouping: receipt && !advance ? grouping.current : undefined,
      receipt_pos: receipt ? receiptPos.current : undefined,
      exchange_resolution: exchangeResolution,
      payment_media: media, payment_currency_id: result?.payment_options?.currency_id, ...dimensions,
      document_exchange_rate: result?.document_exchange_rate?.manual && result.document_exchange_rate.rate != null
        ? { currency_id: result.document_exchange_rate.currency_id, rate: String(result.document_exchange_rate.rate) } : undefined,
    };
    try {
      const response = await issueOprc(form.target_id, partner.id, date, advance || allInvoices,
        advance ? [] : selections.current, header, {
          expected_document_no: number, expected_fingerprint: confirmation.fingerprint,
          confirm_partial: !!confirmation.partial_payment,
          confirm_bank_warning: !!confirmation.bank_warning,
          confirm_balance_difference: !!confirmation.balance_difference,
          authorization: approval ? { username: approval.mode === "unique_key" ? undefined : approvalUsername,
            password: approvalPassword } : undefined,
        });
      setIssued(response);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (!(e instanceof OprcIssueError) || e.uncertain) {
        setUncertain({ number, message });
      } else {
        setError(message);
        // No permitir repetir la misma confirmación tras un rechazo: recalcular primero.
        setResult(old => old ? { ...old, issuance: undefined } : old);
      }
    } finally {
      issueLock.current = false;
      setBusy(false);
      closeConfirmation();
    }
  }

  function newOperation() {
    clearApproval();
    setIssued(null);
    setPartner(null);
    setResult(null);
    setMedia([]);
    setDimensions({});
    setExchangeResolution(undefined);
    setDescription("");
    setAdvance(false);
    setAdvanceAmount("0");
    setStep(0);
    setError(null);
    selections.current = [];
    grouping.current = undefined;
    receiptPos.current = undefined;
    setReloadOptions(v => v + 1);
  }

  if (issued || uncertain) return <Paper variant="outlined" sx={{ height: "100%", minHeight: 0, p: 3, display: "flex", flexDirection: "column", gap: 2, overflowY: "auto" }}>
    <Typography variant="h6">{form.name}</Typography>
    {issued ? <OprcIssuedDocument key={issued.allocation_id} formId={form.target_id} receipt={receipt}
      issued={issued} hasRetentions={Number(result?.withholding_total ?? 0) > 0}
      onNew={newOperation} onClose={onClose} /> : <>
      <Alert severity="warning">No se pudo confirmar la emisión de {uncertain?.number}. {uncertain?.message}</Alert>
      <Typography>Verifique si el comprobante fue emitido en Libertya antes de iniciar otra operación. No se realizó ningún reintento automático.</Typography>
      <Button onClick={onClose}>Cerrar</Button>
    </>}
  </Paper>;

  return (
    <Paper variant="outlined" sx={{ height: "100%", minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <Box sx={{ display: "flex", flexShrink: 0, alignItems: "center", pl: 5, pr: 1, py: 1, borderBottom: 1, borderColor: "divider" }}>
        <Typography variant="h6" sx={{ flex: 1 }}>{form.name}</Typography>
        <Tooltip title="Cerrar"><IconButton disabled={issueLock.current} onClick={onClose}><CloseIcon /></IconButton></Tooltip>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column" }}>
      <Box sx={{ p: 1.5, display: "grid", rowGap: 0.75, columnGap: 1.5, gridTemplateColumns: { xs: "minmax(0,1fr)", md: "repeat(2,minmax(0,1fr))" },
        flexShrink: 0 }}>
        <TextField size="small" label="Compañía" value={session?.clientName ?? ""} slotProps={{ htmlInput: { readOnly: true }, inputLabel: { shrink: true } }} />
        <ReferenceZoom table="AD_Org" recordId={effectiveOrg ?? ""} sales={receipt} disabled={busy}><TextField size="small" select label="Organización" value={effectiveOrg ?? ""} disabled={busy || optionsLoading || !options}
          onChange={e => setOrgId(Number(e.target.value))}>
          {options?.organizations.map(org => <MenuItem key={org.id} value={org.id}>{org.name}</MenuItem>)}
        </TextField></ReferenceZoom>
        <ReferenceZoom table="C_BPartner" recordId={partner?.id} sales={receipt} disabled={busy}><RemoteSearchField<OprcPartner> label={receipt ? "Cliente" : "Proveedor"} value={partner} onChange={setPartner}
          getKey={item => item.id} getLabel={item => `${item.value} — ${item.name}`}
          searchPage={searchPartners} pageSize={50} disabled={busy} /></ReferenceZoom>
        <TextField size="small" label="Nro. documento (provisorio)"
          value={optionsReady ? result?.issuance?.document_no ?? options?.document_types.find(type => type.id === docType)?.next_document_no ?? "Pendiente de asignación" : ""}
          slotProps={{ htmlInput: { readOnly: true }, inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label={receipt ? "Fecha del recibo" : "Fecha de la O/P"} value={date} disabled={busy}
          onChange={e => setDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <ReferenceZoom table="C_DocType" recordId={docType} sales={receipt} disabled={busy}><TextField size="small" select label="Tipo de documento" value={docType} disabled={busy || !optionsReady}
          onChange={e => setDocType(e.target.value === "" ? "" : Number(e.target.value))}
          slotProps={{ inputLabel: { shrink: true } }}>
          <MenuItem value="">Seleccione tipo de documento</MenuItem>
          {options?.document_types.map(type => <MenuItem key={type.id} value={type.id}>{type.name}</MenuItem>)}
        </TextField></ReferenceZoom>
        <TextField size="small" label="Descripción" value={description} disabled={busy}
          onChange={e => setDescription(e.target.value)} slotProps={{ htmlInput: { maxLength: 2000 } }} />
        <TextField size="small" select label="Condición de pago" value={paymentRule} disabled={busy || !optionsReady}
          onChange={e => setPaymentRule(e.target.value)}>
          {options?.payment_rules.map(rule => <MenuItem key={rule.value} value={rule.value}>{rule.name}</MenuItem>)}
        </TextField>
        {receipt && result?.receipt_pos && <ReceiptPosField pos={result.receipt_pos}
          disabled={busy || step !== 0}
          onCommit={number => { void load(selections.current, false, undefined, dimensions, undefined, undefined, undefined, grouping.current, number); }} />}
        {!advance && result?.document_exchange_rate &&
          <DocumentRateField exchange={result.document_exchange_rate} currency={currency}
            disabled={busy || step !== 0 || media.length > 0}
            onCommit={rate => { void load(selections.current, false, undefined, dimensions, rate); }} />}
      </Box>
      {optionsError && <Alert severity="error" sx={{ mx: 2, mb: 1, flexShrink: 0 }}>{optionsError}</Alert>}
      {error && <Alert severity="error" sx={{ mx: 2, mb: 1, flexShrink: 0 }}>{error}</Alert>}
      {result?.grouping?.error && <Alert severity="warning" sx={{ mx: 2, mb: 1, flexShrink: 0 }}>{result.grouping.error}</Alert>}
      <Tabs value={step} onChange={(_, value) => { if (value === 1) void openPayments(); else void backToSelection(); }} sx={{ px: 2, minHeight: 40, flexShrink: 0, borderBottom: 1, borderColor: "divider" }}>
        <Tab label="Selección de pago" disabled={busy} sx={{ minHeight: 40 }} />
        <Tab label="Medios de pago" disabled={!canProceed && step !== 1} sx={{ minHeight: 40 }} />
      </Tabs>
      {step === 1 && result ? <>
        {result.exchange_options?.required && (() => {
          const exchange = result.exchange_options;
          const choice = exchange.confirmed ? (exchange.emit ? (exchange.include ? "include" : "emit") : "none") : "";
          const apply = (value: string, documentType = 0) => {
            if (!value) return;
            void load(selections.current, false, media, dimensions, undefined, undefined, {
              amount: String(exchange.amount), emit: value !== "none",
              include: value === "include", document_type_id: documentType,
            });
          };
          return <Box sx={{ px: 2, py: 1, flexShrink: 0, display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap", borderBottom: 1, borderColor: "divider" }}>
            <Typography>Diferencia de cambio: {currency} {money(exchange.amount)}</Typography>
            <TextField select size="small" label="Tratamiento de la diferencia" value={choice} disabled={busy}
              sx={{ minWidth: 260 }} onChange={e => apply(e.target.value)}
              helperText={exchange.suggested_emit ? "CORE sugiere emitir el documento." : "CORE no sugiere emitir el documento."}>
              <MenuItem value="" disabled>Seleccione una opción</MenuItem>
              <MenuItem value="none">No emitir documento</MenuItem>
              <MenuItem value="emit">Emitir sin incluir en el pago</MenuItem>
              <MenuItem value="include">Emitir e incluir en el pago</MenuItem>
            </TextField>
            {receipt && exchange.emit && exchange.confirmed && exchange.document_types?.length > 0 &&
              <TextField select size="small" label="Tipo de documento" value={exchange.document_type_id || 0}
                sx={{ minWidth: 220 }} disabled={busy} onChange={e => apply(choice, Number(e.target.value))}>
                <MenuItem value={0}>Predeterminado</MenuItem>
                {exchange.document_types.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
              </TextField>}
          </Box>;
        })()}
        <OprcPayments receipt={receipt} date={date} result={result} media={media} busy={busy}
          dimensions={dimensions}
          onRefresh={() => { if (!busy) void load(selections.current, false, media); }}
          onSuggest={suggestPayment}
          onDimensionsChange={next => { if (media.length === 0 && !busy) void load(selections.current, false, media, next); }}
          onCurrencyChange={id => load(selections.current, false, media, dimensions, undefined, id)}
          onChange={next => load(selections.current, false, next)} />
      </> : <>
      <Box sx={{ px: 2, py: 0.5, flexShrink: 0, display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
        <RadioGroup row value={advance ? "advance" : "normal"} onChange={(_, value) => setAdvance(value === "advance")}>
          <FormControlLabel value="normal" control={<Radio size="small" />} label={receipt ? "Cobro normal" : "Pago normal"} />
          <FormControlLabel value="advance" control={<Radio size="small" />} label={receipt ? "Cobro adelantado" : "Pago adelantado"} />
        </RadioGroup>
        <Box sx={{ flex: 1 }} />
        {(busy || optionsLoading) && <CircularProgress size={18} />}
        {grouped && <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
          <Typography>Monto de agrupación {currency}</Typography>
          <AmountField amount={result?.grouping?.amount ?? "0"} label="Monto de agrupación"
            disabled={busy || result?.grouping?.mode === "all"}
            onCommit={amount => changeGrouping({ mode: "amount", amount })} />
        </Box>}
        {!advance && <FormControlLabel
          control={<Checkbox checked={grouped ? result?.grouping?.mode === "all" : rows.length > 0 && checked === rows.length}
            indeterminate={!grouped && checked > 0 && checked < rows.length} disabled={!rows.length || busy}
            onChange={(_, selected) => {
              if (grouped) changeGrouping(selected ? { mode: "all" } : { mode: "default" });
              else void load(selected ? rows.map(r => ({
                invoice_id: r.invoice_id, schedule_id: r.schedule_id, amount: null
              })) : []);
            }} />}
          label={receipt ? "Cobrar todo" : "Pagar todo"} />}
        <Tooltip title="Actualizar comprobantes"><span><IconButton disabled={!partner || !date || busy || !optionsReady}
          onClick={() => void load([], true)}><RefreshIcon /></IconButton></span></Tooltip>
      </Box>
      {advance ? (
        <Box sx={{ flex: "1 0 auto", minHeight: 80, p: 2, display: "flex", alignItems: "flex-start", gap: 2 }}>
          <Typography sx={{ pt: 1 }}>Importe adelantado {currency}</Typography>
          <AmountField amount={advanceAmount} label="Importe adelantado" disabled={busy}
            onCommit={setAdvanceAmount} />
        </Box>
      ) : (
        <TableContainer sx={{ flex: "1 0 auto", minHeight: 120 }}>
          <Table stickyHeader size="small" sx={{ whiteSpace: "nowrap" }}>
            <TableHead><TableRow>
              <TableCell padding="checkbox" />
              <TableCell>Organización</TableCell><TableCell>Comprobante</TableCell><TableCell>Fecha</TableCell><TableCell>Vencimiento</TableCell>
              <TableCell>Moneda</TableCell><TableCell align="right">Total</TableCell><TableCell align="right">Pendiente</TableCell>
              <TableCell align="right">Total {currency}</TableCell><TableCell align="right">Pendiente {currency}</TableCell>
              {receipt ? <>
                <TableCell align="right">Desc./Rec. {currency}</TableCell>
                <TableCell align="right">Total fecha factura {currency}</TableCell>
                <TableCell align="right">Pend. fecha factura {currency}</TableCell>
              </> : <TableCell align="right">Pend. c/desc. {currency}</TableCell>}
              <TableCell align="right">A {action.toLowerCase()}</TableCell>
              <TableCell align="right">A {action.toLowerCase()} {currency}</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {rows.map(row => <TableRow key={rowKey(row)} selected={selectedRow(row)} hover>
                <TableCell padding="checkbox"><Checkbox checked={selectedRow(row)} disabled={busy || grouped}
                  onChange={(_, selected) => changeRow(row, null, selected)} /></TableCell>
                <TableCell>{row.organization ?? "—"}</TableCell>
                <TableCell><ReferenceZoom table="C_Invoice" recordId={row.invoice_id} sales={receipt} disabled={busy}><Box>{row.document_no}{row.schedule_id > 0 && <Typography variant="caption" sx={{ display: "block" }}>Cuota {row.schedule_id}</Typography>}</Box></ReferenceZoom></TableCell>
                <TableCell>{formatDate(row.date_invoiced)}</TableCell><TableCell>{formatDate(row.due_date)}</TableCell>
                <TableCell>{row.currency}</TableCell><TableCell align="right">{money(row.total_amount)}</TableCell>
                <TableCell align="right">{money(row.open_amount)}</TableCell>
                <TableCell align="right">{money(row.total_company_amount)}</TableCell>
                <TableCell align="right">{money(row.open_company_amount)}</TableCell>
                {receipt ? <>
                  <TableCell align="right">{money(row.discount_company_amount)}</TableCell>
                  <TableCell align="right">{money(row.total_company_at_invoice)}</TableCell>
                  <TableCell align="right">{money(row.open_company_at_invoice)}</TableCell>
                </> : <TableCell align="right">{money(row.open_discount_company_amount)}</TableCell>}
                <TableCell align="right"><AmountField amount={row.amount} label={`Importe ${row.document_no}`} disabled={busy || grouped}
                  onCommit={amount => changeRow(row, amount)} /></TableCell>
                <TableCell align="right"><AmountField amount={row.company_amount} label={`Importe ${currency} ${row.document_no}`} disabled={busy || grouped}
                  onCommit={amount => changeRow(row, amount, true, true)} /></TableCell>
              </TableRow>)}
              {!rows.length && <TableRow><TableCell colSpan={receipt ? 15 : 13} align="center" sx={{ py: 5, color: "text.secondary" }}>
                {!partner ? "Seleccione una entidad comercial para consultar sus comprobantes." :
                  (busy || optionsLoading) ? "Recuperando comprobantes…" : error || optionsError ? "No se pudo recuperar la consulta." : "No hay comprobantes pendientes."}
              </TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      </>}
      </Box>
      <Box sx={{ flexShrink: 0, maxHeight: "50%", overflowY: "auto", bgcolor: "background.paper" }}>
        {step === 1 && result ? <>
          <OprcPaymentSummary receipt={receipt} result={result} />
        <Box sx={{ px: 1.5, py: 1, borderTop: 1, borderColor: "divider", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5 }}>
          <Button disabled={busy} onClick={() => void backToSelection()}>Volver a selección</Button>
          {busy && <CircularProgress size={18} />}
          <Box sx={{ flex: 1 }} />
          <Typography variant="h6">Total a {action.toLowerCase()}: {currency} {money(result.total)}</Typography>
          {(!result.issuance?.eligible || !!error) && <Button disabled={busy}
            onClick={() => void load(selections.current, false, media)}>Recalcular</Button>}
          <Tooltip title={result.issuance?.reason ?? (!result.issuance ? "Recalcule la simulación antes de emitir." : "")}>
            <span><Button variant="contained" disabled={busy || !result.issuance?.eligible || !!error}
              onClick={() => { clearApproval(); setConfirmOpen(true); }}>{action}</Button></span>
          </Tooltip>
        </Box>
        </> : <>
      <Box sx={{ px: 1.5, py: 1, borderTop: 1, borderColor: "divider", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5 }}>
        {!advance && <>
          {!grouped && <>
          <RadioGroup row value={allInvoices ? "all" : "due"} onChange={(_, value) => setAllInvoices(value === "all")}>
            <FormControlLabel value="all" control={<Radio size="small" />} label="Todos" />
            <FormControlLabel value="due" control={<Radio size="small" />} label="Vencidos a fecha" />
          </RadioGroup>
          <TextField size="small" type="date" label="Fecha de corte" value={cutoff}
            disabled={allInvoices || !options?.independent_due_date}
            onChange={e => setDueDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          </>}
          <Typography color="text.secondary" variant="caption">{checked} de {rows.length} comprobantes</Typography>
        </>}
        <Box sx={{ flex: 1 }} />
        {grouped && Number(result?.overdue_charge ?? 0) > 0 &&
          <Typography>Cargo por mora: {currency} {money(result?.overdue_charge)}</Typography>}
        {result?.exchange_difference != null &&
          (result.document_exchange_rate || Number(result.exchange_difference) !== 0) &&
          <Typography color="text.secondary">Dif. de cambio: {currency} {money(result.exchange_difference)}</Typography>}
        <Typography variant="h6">Total a {action.toLowerCase()}: {currency ?? ""} {money(result?.total ?? 0)}</Typography>
        <Button variant="contained" disabled={!canProceed} onClick={() => void openPayments()}>Medios de pago</Button>
      </Box>
        </>}
      </Box>
      <Dialog open={confirmOpen} onClose={() => { if (!busy) closeConfirmation(); }} fullWidth maxWidth="sm">
        <DialogTitle>{receipt ? "Emitir recibo de cliente" : "Emitir orden de pago"}</DialogTitle>
        <DialogContent>
          <Typography>{partner?.name} — {result?.issuance?.document_no}</Typography>
          <Typography sx={{ mt: 1 }}>Total: {currency} {money(result?.total)}</Typography>
          <Typography>Medios de pago: {currency} {money(result?.payment_total)}</Typography>
          <Typography>Retenciones: {currency} {money(result?.withholding_total ?? 0)}</Typography>
          {!!Number(result?.payment_discounts) && <Typography>Descuentos / recargos: {currency} {money(result?.payment_discounts)}</Typography>}
          {result?.issuance?.partial_payment && <Alert severity="warning" sx={{ mt: 2 }}>La entidad comercial no permite pagos parciales por defecto. Al confirmar, acepta continuar con esta imputación parcial.</Alert>}
          {result?.issuance?.bank_warning && <Alert severity="warning" sx={{ mt: 2 }}>Hay cheques asociados a cuentas de pago electrónico. Al confirmar, acepta continuar con esos medios.</Alert>}
          {result?.issuance?.balance_difference && <Alert severity="warning" sx={{ mt: 2 }}>Existe una diferencia de saldo admitida por la configuración de Libertya. Al confirmar, acepta su tratamiento por CORE.</Alert>}
          {approval && <AdditionalAuthorizationFields requirement={approval}
            username={approvalUsername} password={approvalPassword} onUsername={setApprovalUsername}
            onPassword={setApprovalPassword} disabled={busy} />}
          <Typography sx={{ mt: 2 }}>Se generará el comprobante definitivo y sus imputaciones en Libertya.</Typography>
          {busy && <Box sx={{ display: "flex", gap: 1, alignItems: "center", mt: 2 }}><CircularProgress size={20} /><Typography>Procesando… No cierre la ventana.</Typography></Box>}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={closeConfirmation}>Cancelar</Button>
          <Button variant="contained" disabled={busy || !result?.issuance?.eligible || !approvalReady} onClick={() => void emit()}>Confirmar emisión</Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
