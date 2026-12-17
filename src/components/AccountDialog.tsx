import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, Paper, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import {
  getAccountDialogSchema, searchRecords, resolveAccountCombination, type AccountDialogSchema,
} from "../api/libertyaApi";
import type { WindowSchemaField } from "../types/metadata";
import LookupField from "./LookupField";
import SearchField from "./SearchField";

interface Props {
  title: string;
  endpoint: string;
  combinationId: string;
  contextValues: Record<string, string>;
  onClose: () => void;
  onAccept: (id: string) => void;
}

type AccountRecord = Record<string, unknown>;
type Criteria = Record<string, string>;

const PAGE_SIZE = 25;

function recordId(record: AccountRecord): string {
  return String(record.c_validcombination_id ?? "");
}

function criteriaFromRecord(schema: AccountDialogSchema, record: AccountRecord): Criteria {
  const values: Criteria = {};
  for (const field of [...schema.text_fields, ...schema.dimensions]) {
    const value = record[field.columnname.toLowerCase()];
    if (value != null) values[field.columnname] = String(value);
  }
  return values;
}

function buildFilter(schema: AccountDialogSchema, criteria: Criteria): string {
  const filters = [schema.search_filter];
  for (const field of schema.text_fields) {
    const value = criteria[field.columnname]?.trim();
    if (value) filters.push(`${field.columnname} ILIKE '${value.replace(/'/g, "''")}%'`);
  }
  for (const field of schema.dimensions) {
    const value = criteria[field.columnname]?.trim();
    if (!value) continue;
    if (!/^\d+$/.test(value)) throw new Error(`${field.name}: valor inválido`);
    filters.push(`${field.columnname}=${value}`);
  }
  return filters.join(" AND ");
}

export default function AccountDialog({
  title, endpoint, combinationId, contextValues, onClose, onAccept,
}: Props) {
  const [schema, setSchema] = useState<AccountDialogSchema | null>(null);
  const [criteria, setCriteria] = useState<Criteria>({});
  const [rows, setRows] = useState<AccountRecord[]>([]);
  const [selected, setSelected] = useState("");
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveAttempted, setSaveAttempted] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestSequence = useRef(0);

  useEffect(() => {
    let cancelled = false;
    requestSequence.current++;
    setLoading(true);
    setSchema(null);
    setSaving(false);
    setSaveAttempted(false);
    setSaveMessage(null);
    setRows([]);
    setSelected("");
    setCriteria({});
    setActiveFilter(null);
    setTotal(0);
    setPage(1);
    setError(null);

    getAccountDialogSchema(endpoint, combinationId, contextValues)
      .then((result) => {
        if (cancelled) return;
        setSchema(result);
        if (result.current_record) {
          setRows([result.current_record]);
          setTotal(1);
          setSelected(recordId(result.current_record));
          if (Number(result.current_record.c_acctschema_id) === result.schema_id)
            setCriteria(criteriaFromRecord(result, result.current_record));
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      requestSequence.current++;
    };
  }, [endpoint, combinationId, contextValues]);

  // Los lookups utilizan el contexto del esquema y los valores de las dimensiones del diálogo.
  const lookupContext = useMemo(() => ({
    ...contextValues,
    ...schema?.context_values,
    ...Object.fromEntries(Object.entries(criteria).filter(([key, value]) =>
      value !== "" && schema?.dimensions.some((field) => field.columnname === key))),
  }), [schema, contextValues, criteria]);

  function changeCriterion(field: WindowSchemaField, value: string) {
    setSaveMessage(null);
    setCriteria((current) => ({ ...current, [field.columnname]: value }));
    setSelected("");
  }

  function selectRow(row: AccountRecord) {
    if (!schema || loading || saving) return;
    setSelected(recordId(row));
    if (Number(row.c_acctschema_id) === schema.schema_id)
      setCriteria(criteriaFromRecord(schema, row));
  }

  function clear() {
    setSaveAttempted(false);
    setSaveMessage(null);
    setCriteria({});
    setRows([]);
    setSelected("");
    setActiveFilter(null);
    setPage(1);
    setTotal(0);
    setError(null);
  }

  async function search(filter: string, nextPage: number) {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError(null);
    setSelected("");
    setActiveFilter(filter);
    setPage(nextPage);
    setRows([]);
    setTotal(0);
    try {
      const result = await searchRecords(endpoint, filter, PAGE_SIZE, nextPage, "combination,c_validcombination_id");
      if (sequence !== requestSequence.current) return;
      setRows(result.records);
      setTotal(result.totalCount);
    } catch (cause) {
      if (sequence !== requestSequence.current) return;
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }

  function find() {
    if (!schema || loading) return;
    try {
      void search(buildFilter(schema, criteria), 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  function missing(field: WindowSchemaField) {
    const value = criteria[field.columnname]?.trim();
    return !!field.ismandatory && (!value || (value === "0" && field.columnname.toLowerCase() !== "ad_org_id"));
  }

  async function saveCombination() {
    if (!schema?.can_create || loading || saving) return;
    setSaveAttempted(true);
    setSaveMessage(null);
    setError(null);
    const missingFields = schema.dimensions.filter(missing);
    if (missingFields.length) {
      setError("Complete los campos obligatorios: " + missingFields.map(field => field.name).join(", "));
      return;
    }
    const dimensions = Object.fromEntries(schema.dimensions
      .map(field => [field.columnname, criteria[field.columnname]?.trim() ?? ""])
      .filter(([, value]) => value !== ""));
    const alias = schema.text_fields.find(field => field.columnname.toLowerCase() === "alias");
    // El alias es compartido: avisar antes de modificarlo o quitarlo.
    if (alias && !window.confirm("Se creará o reutilizará la combinación. Si ya existe, su alias podrá actualizarse o eliminarse. ¿Continuar?")) return;
    const sequence = ++requestSequence.current;
    setSaving(true);
    setSelected("");
    try {
      const result = await resolveAccountCombination(endpoint, schema.schema_id, dimensions,
        alias ? criteria[alias.columnname] ?? "" : undefined);
      if (sequence !== requestSequence.current) return;
      const id = recordId(result);
      if (!id || Number(id) <= 0) throw new Error("No se recibió una combinación válida");
      setRows([result]);
      setCriteria(criteriaFromRecord(schema, result));
      setSelected(id);
      setTotal(1);
      setPage(1);
      setActiveFilter(null);
      setSaveAttempted(false);
      setSaveMessage("Combinación guardada. Aceptar para asignarla al registro.");
    } catch (cause) {
      if (sequence === requestSequence.current) setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (sequence === requestSequence.current) setSaving(false);
    }
  }

  function renderDimension(field: WindowSchemaField) {
    // La obligatoriedad del esquema se usará para el alta; en una consulta todos los filtros son opcionales.
    const editorField = { ...field, ismandatory: schema?.can_create ? field.ismandatory : false };
    const props = {
      field: editorField,
      rawValue: criteria[field.columnname] ?? "",
      editable: !loading && !saving,
      visualState: "edit" as const,
      requiredEmpty: saveAttempted && missing(field),
      contextValues: lookupContext,
      onChange: (value: string) => changeCriterion(field, value),
    };
    if (field.reference?.type === "lookup") return <LookupField {...props} />;
    if (field.reference?.type === "search") return <SearchField {...props} />;
    return (
      <TextField
        fullWidth
        label={field.name}
        value={props.rawValue}
        disabled
        helperText="Tipo de selector no disponible"
        margin="dense"
        slotProps={{ inputLabel: { shrink: true } }}
      />
    );
  }

  const aliasField = schema?.text_fields.find((field) => field.columnname.toLowerCase() === "alias");

  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="lg">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {schema && (
            <>
              <Typography variant="subtitle2" color="text.secondary">
                Esquema contable: {schema.name}
              </Typography>
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 1 }}>
                {schema.text_fields.map((field) => (
                  <TextField
                    key={field.ad_field_id}
                    label={field.name}
                    value={criteria[field.columnname] ?? ""}
                    onChange={(event) => changeCriterion(field, event.target.value)}
                    disabled={loading || saving}
                    fullWidth
                    margin="dense"
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                ))}
                {schema.dimensions.map((field) => (
                  <Box key={field.ad_column_id} sx={{ minWidth: 0 }}>
                    {renderDimension(field)}
                  </Box>
                ))}
              </Box>
              <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", justifyContent: "flex-end" }}>
                <Button disabled={loading || saving} onClick={clear}>Limpiar</Button>
                <Button variant="contained" disabled={loading || saving} onClick={find} startIcon={<SearchIcon />}>
                  Buscar
                </Button>
                {schema.can_create && (
                  <Button variant="outlined" disabled={loading || saving} onClick={() => void saveCombination()} startIcon={<SaveOutlinedIcon />}>
                    {saving ? "Guardando..." : "Crear / actualizar alias"}
                  </Button>
                )}
              </Stack>
            </>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          {saveMessage && <Alert severity="success">{saveMessage}</Alert>}
          {loading && <Box sx={{ display: "flex", justifyContent: "center", p: 2 }}><CircularProgress size={28} /></Box>}
          {schema && (
            <>
              <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 360 }}>
                <Table stickyHeader size="small">
                  <TableHead>
                    <TableRow>
                      {aliasField && <TableCell>{aliasField.name}</TableCell>}
                      <TableCell>{schema.text_fields.find((field) => field.columnname.toLowerCase() === "combination")?.name ?? "Combinación"}</TableCell>
                      <TableCell>Descripción</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow
                        key={recordId(row)}
                        hover
                        selected={recordId(row) === selected}
                        tabIndex={0}
                        aria-selected={recordId(row) === selected}
                        sx={{ cursor: loading ? "default" : "pointer" }}
                        onClick={() => selectRow(row)}
                        onDoubleClick={() => {
                          if (!loading && !saving && recordId(row)) onAccept(recordId(row));
                        }}
                        onKeyDown={(event) => {
                          if (!loading && !saving && event.key === "Enter") selectRow(row);
                        }}
                      >
                        {aliasField && <TableCell>{String(row.alias ?? "")}</TableCell>}
                        <TableCell>{String(row.combination ?? "")}</TableCell>
                        <TableCell>{String(row.description ?? "")}</TableCell>
                      </TableRow>
                    ))}
                    {!loading && rows.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={aliasField ? 3 : 2} align="center">
                          {activeFilter ? "No se encontraron combinaciones." : "Utilizá los filtros para buscar combinaciones."}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
              {activeFilter && (
                <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "flex-end" }}>
                  <Typography variant="body2" color="text.secondary">
                    {total ? `${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, total)} de ${total}` : "0 resultados"}
                  </Typography>
                  <Button disabled={loading || saving || page <= 1} onClick={() => void search(activeFilter, page - 1)}>Anterior</Button>
                  <Button disabled={loading || saving || page * PAGE_SIZE >= total} onClick={() => void search(activeFilter, page + 1)}>Siguiente</Button>
                </Stack>
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={saving} onClick={onClose}>Cancelar</Button>
        <Button variant="contained" disabled={loading || saving || !selected} onClick={() => onAccept(selected)}>Aceptar</Button>
      </DialogActions>
    </Dialog>
  );
}
