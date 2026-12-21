import { useEffect, useRef, useState } from "react";
import {
  Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, IconButton, MenuItem, Paper, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import NavigateBeforeIcon from "@mui/icons-material/NavigateBefore";
import NavigateNextIcon from "@mui/icons-material/NavigateNext";
import ReplayIcon from "@mui/icons-material/Replay";
import {
  executeCreateFrom, getCreateFromLines, getCreateFromSources,
  type CreateFromDocumentOption, type CreateFromLine, type CreateFromSources,
} from "../api/libertyaApi";

interface Props {
  title: string;
  tabId: number;
  recordId: number;
  onClose: () => void;
  onProcessed: () => void;
}

const PAGE_SIZE = 25;
const numberFormat = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 10 });
const totalFormat = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function documentLabel(doc: CreateFromDocumentOption): string {
  const date = doc.date?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const displayedDate = date ? `${date[3]}/${date[2]}/${date[1]}` : doc.date;
  return [doc.document_no, displayedDate, doc.total == null ? null : totalFormat.format(doc.total)]
    .filter(Boolean).join(" · ");
}

export default function CreateFromDialog({ title, tabId, recordId, onClose, onProcessed }: Props) {
  const [configuration, setConfiguration] = useState<CreateFromSources | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [source, setSource] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [documents, setDocuments] = useState<CreateFromDocumentOption[]>([]);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [sourceId, setSourceId] = useState<number | null>(null);
  const [detail, setDetail] = useState<CreateFromSources | null>(null);
  const [lines, setLines] = useState<CreateFromLine[]>([]);
  const [loadingLines, setLoadingLines] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [locatorId, setLocatorId] = useState<number | null>(null);
  const [searchRevision, setSearchRevision] = useState(0);
  const [lineRevision, setLineRevision] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const executing = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    getCreateFromSources(tabId, recordId, {}, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setConfiguration(result);
        setSource(result.source_types[0]?.value ?? "");
      })
      .catch(err => { if (!controller.signal.aborted) setError(message(err)); })
      .finally(() => { if (!controller.signal.aborted) setInitialLoading(false); });
    return () => controller.abort();
  }, [tabId, recordId]);

  useEffect(() => {
    if (!source) return;
    const controller = new AbortController();
    setLoadingDocuments(true);
    setDocuments([]);
    setError(null);
    getCreateFromSources(tabId, recordId, { source, search, limit: PAGE_SIZE, page }, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setDocuments(result.documents);
        // Una búsqueda explícita con un único resultado no requiere
        // una segunda selección manual. No se incorporan líneas hasta confirmar.
        if (search && page === 1 && result.documents.length === 1) {
          setSourceId(result.documents[0].id);
          setLoadingLines(true);
        }
      })
      .catch(err => { if (!controller.signal.aborted) setError(message(err)); })
      .finally(() => { if (!controller.signal.aborted) setLoadingDocuments(false); });
    return () => controller.abort();
  }, [tabId, recordId, source, search, page, searchRevision]);

  useEffect(() => {
    if (!source || sourceId === null) return;
    const controller = new AbortController();
    setLoadingLines(true);
    setError(null);
    Promise.all([
      getCreateFromLines(tabId, recordId, source, sourceId, controller.signal),
      getCreateFromSources(tabId, recordId, { source, sourceId, limit: 1 }, controller.signal),
    ])
      .then(([items, options]) => {
        if (controller.signal.aborted) return;
        setLines(items);
        setDetail(options);
        const defaultId = options.default_locator_id;
        setLocatorId(options.locators?.some(locator => locator.id === defaultId) ? defaultId ?? null : null);
      })
      .catch(err => { if (!controller.signal.aborted) setError(message(err)); })
      .finally(() => { if (!controller.signal.aborted) setLoadingLines(false); });
    return () => controller.abort();
  }, [tabId, recordId, source, sourceId, lineRevision]);

  function clearDetails() {
    setDetail(null);
    setLines([]);
    setSelected(new Set());
    setLocatorId(null);
    setLoadingLines(false);
    setError(null);
  }

  function clearDocument() {
    setSourceId(null);
    clearDetails();
  }

  function changeSource(value: string) {
    clearDocument();
    setLoadingDocuments(true);
    setDocuments([]);
    setSearchInput("");
    setSearch("");
    setPage(1);
    setSource(value);
  }

  function searchDocuments() {
    clearDocument();
    setDocuments([]);
    setLoadingDocuments(true);
    setPage(1);
    setSearch(searchInput.trim());
    setSearchRevision(value => value + 1);
  }

  function changePage(next: number) {
    clearDocument();
    setDocuments([]);
    setLoadingDocuments(true);
    setPage(next);
  }

  function selectDocument(value: string) {
    clearDetails();
    setSourceId(value ? Number(value) : null);
    setLoadingLines(!!value);
  }

  function refreshLines() {
    clearDetails();
    setLoadingLines(true);
    setLineRevision(value => value + 1);
  }

  function toggleLine(id: number) {
    setSelected(previous => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const locatorRequired = detail?.locator_required === true;
  const locators = detail?.locators ?? [];
  const validLocator = !locatorRequired || (locatorId !== null && locators.some(item => item.id === locatorId));
  const allSelected = lines.length > 0 && selected.size === lines.length;
  const showAttributes = lines.some(line => !!line.instance_name);
  const canExecute = !saving && !loadingLines && !loadingDocuments
    && detail !== null && sourceId !== null && selected.size > 0 && validLocator;

  async function execute() {
    if (executing.current || !canExecute || sourceId === null) return;
    executing.current = true;
    setSaving(true);
    setError(null);
    try {
      await executeCreateFrom(tabId, recordId, {
        source,
        source_id: sourceId,
        ...(locatorId !== null ? { locator_id: locatorId } : {}),
        line_ids: lines.filter(line => selected.has(line.id)).map(line => line.id),
      });
    } catch (err) {
      setError(message(err));
      setSaving(false);
      executing.current = false;
      return;
    }
    // No volver a habilitar la selección después de una escritura confirmada.
    onClose();
    onProcessed();
  }

  return (
    <Dialog open onClose={() => { if (!saving) onClose(); }} maxWidth="lg" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers>
        {initialLoading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}><CircularProgress size={28} /></Box>
        ) : (
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}
            {configuration && (
              <>
                {configuration.source_types.length === 0 ? (
                  <Alert severity="info">No hay tipos de origen disponibles.</Alert>
                ) : (
                  <>
                    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "minmax(160px, 1fr) 2fr" }, gap: 1.5 }}>
                      <TextField select label="Origen" size="small" value={source} disabled={saving}
                        onChange={event => changeSource(event.target.value)}>
                        {configuration.source_types.map(item => <MenuItem key={item.value} value={item.value}>{item.name}</MenuItem>)}
                      </TextField>
                      <Box component="form" onSubmit={event => { event.preventDefault(); searchDocuments(); }}
                        sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <TextField label="Número de documento" fullWidth size="small" value={searchInput}
                          disabled={saving} onChange={event => setSearchInput(event.target.value)} />
                        <Button type="submit" variant="outlined" startIcon={<SearchIcon />}
                          disabled={saving || !source}>Buscar</Button>
                      </Box>
                    </Box>
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "center" } }}>
                      <TextField select fullWidth size="small" label="Documento origen" value={sourceId === null ? "" : String(sourceId)}
                        disabled={saving || loadingDocuments || documents.length === 0}
                        onChange={event => selectDocument(event.target.value)}
                        helperText={loadingDocuments ? "Buscando documentos..." : documents.length === 0
                          ? "No se encontraron documentos" : sourceId === null
                            ? `${documents.length} documento${documents.length === 1 ? "" : "s"} en esta página. Seleccioná el origen.` : undefined}>
                        <MenuItem value=""><em>Seleccionar documento</em></MenuItem>
                        {documents.map(doc => (
                          <MenuItem key={doc.id} value={String(doc.id)}>{documentLabel(doc)}</MenuItem>
                        ))}
                      </TextField>
                      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "flex-end" }}>
                        <Tooltip title="Página anterior"><span>
                          <IconButton size="small" aria-label="Página anterior" disabled={saving || loadingDocuments || page === 1}
                            onClick={() => changePage(page - 1)}><NavigateBeforeIcon /></IconButton>
                        </span></Tooltip>
                        <Typography variant="body2" sx={{ whiteSpace: "nowrap" }}>Pág. {page}</Typography>
                        <Tooltip title="Página siguiente"><span>
                          <IconButton size="small" aria-label="Página siguiente" disabled={saving || loadingDocuments || documents.length < PAGE_SIZE}
                            onClick={() => changePage(page + 1)}><NavigateNextIcon /></IconButton>
                        </span></Tooltip>
                      </Stack>
                    </Stack>
                  </>
                )}
                {sourceId !== null && (
                  <>
                    {loadingLines ? (
                      <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}><CircularProgress size={26} /></Box>
                    ) : (
                      <>
                        {detail?.locator_error && <Alert severity="warning">{detail.locator_error}</Alert>}
                        {locatorRequired && (
                          <TextField select label="Ubicación" size="small" required
                            fullWidth value={locatorId === null ? "" : String(locatorId)}
                            disabled={saving || locators.length === 0}
                            onChange={event => setLocatorId(event.target.value ? Number(event.target.value) : null)}
                            helperText={locators.length === 0 ? "No hay ubicaciones disponibles para el almacén" : undefined}>
                            <MenuItem value=""><em>Seleccionar ubicación</em></MenuItem>
                            {locators.map(locator => <MenuItem key={locator.id} value={String(locator.id)}>{locator.name}</MenuItem>)}
                          </TextField>
                        )}
                        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
                          <Typography variant="subtitle2">Líneas disponibles</Typography>
                          <Button size="small" startIcon={<ReplayIcon />} disabled={saving} onClick={refreshLines}>Actualizar</Button>
                        </Stack>
                        <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 360 }}>
                          <Table size="small" stickyHeader aria-label="Líneas del documento origen">
                            <TableHead>
                              <TableRow>
                                <TableCell padding="checkbox">
                                  <Checkbox size="small" checked={allSelected} indeterminate={selected.size > 0 && !allSelected}
                                    disabled={saving || lines.length === 0}
                                    slotProps={{ input: { "aria-label": "Seleccionar todas las líneas" } }}
                                    onChange={event => setSelected(new Set(event.target.checked ? lines.map(line => line.id) : []))} />
                                </TableCell>
                                <TableCell align="right">Línea</TableCell>
                                <TableCell>Código</TableCell>
                                <TableCell>Artículo / descripción</TableCell>
                                {showAttributes && <TableCell>Atributos</TableCell>}
                                <TableCell>UM</TableCell>
                                <TableCell align="right">Cantidad</TableCell>
                                <TableCell align="right">Pendiente</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {lines.map(line => (
                                <TableRow key={line.id} hover selected={selected.has(line.id)}
                                  onClick={() => { if (!saving) toggleLine(line.id); }}
                                  sx={{ cursor: saving ? "default" : "pointer" }}>
                                  <TableCell padding="checkbox">
                                    <Checkbox size="small" checked={selected.has(line.id)} disabled={saving}
                                      slotProps={{ input: { "aria-label": `Seleccionar línea ${line.line_no}` } }}
                                      onClick={event => event.stopPropagation()} onChange={() => toggleLine(line.id)} />
                                  </TableCell>
                                  <TableCell align="right">{line.line_no}</TableCell>
                                  <TableCell>{line.item_code}</TableCell>
                                  <TableCell sx={{ minWidth: 180 }}>
                                    {line.product_name}
                                    {line.description && <Typography variant="caption" sx={{ display: "block" }} color="text.secondary">{line.description}</Typography>}
                                  </TableCell>
                                  {showAttributes && <TableCell>{line.instance_name}</TableCell>}
                                  <TableCell>{line.uom}</TableCell>
                                  <TableCell align="right">{numberFormat.format(line.quantity)}</TableCell>
                                  <TableCell align="right">{numberFormat.format(line.remaining_quantity)}</TableCell>
                                </TableRow>
                              ))}
                              {lines.length === 0 && (
                                <TableRow><TableCell colSpan={showAttributes ? 8 : 7} align="center" sx={{ py: 4 }}>
                                  No hay líneas pendientes disponibles.
                                </TableCell></TableRow>
                              )}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      </>
                    )}
                  </>
                )}
              </>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ justifyContent: "space-between", flexWrap: "wrap", gap: 1, px: 3 }}>
        <Typography variant="body2" color="text.secondary">{selected.size > 0 ? `${selected.size} de ${lines.length} líneas seleccionadas` : ""}</Typography>
        <Stack direction="row" spacing={1}>
          <Button onClick={onClose} disabled={saving}>{configuration ? "Cancelar" : "Cerrar"}</Button>
          <Button variant="contained" disabled={!canExecute} onClick={() => void execute()}>
            {saving ? "Incorporando…" : "Incorporar líneas"}
          </Button>
        </Stack>
      </DialogActions>
    </Dialog>
  );
}
