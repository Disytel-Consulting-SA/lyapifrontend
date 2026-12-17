import { useEffect, useState } from "react";
import { Alert, Box, IconButton, InputAdornment, TextField, Tooltip } from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import DeleteIcon from "@mui/icons-material/Delete";
import ReplayIcon from "@mui/icons-material/Replay";
import { getBinaryFieldInfo, getBinaryFieldContent } from "../api/libertyaApi";
import type { BinaryFieldInfo } from "../api/libertyaApi";
import type { WindowSchemaField } from "../types/metadata";
import { getFieldStateSx } from "../styles/fieldStateStyles";
import type { FieldVisualState } from "../styles/fieldStateStyles";

interface Props {
  field: WindowSchemaField;
  tableId: number;
  recordId?: number;
  refreshToken: number;
  visualState: FieldVisualState;
  editable: boolean;
  pending: File | null | undefined;
  onChange: (value: File | null | undefined) => void;
}

export default function BinaryField({ field, tableId, recordId, refreshToken, visualState, editable, pending, onChange }: Props) {
  const [info, setInfo] = useState<BinaryFieldInfo | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setInfo(null); setError("");
    if (recordId !== undefined && !field.isvirtual)
      getBinaryFieldInfo(tableId, recordId, field.ad_column_id)
        .then(value => { if (!cancelled) setInfo(value); })
        .catch(e => { if (!cancelled) setError(String(e)); });
    return () => { cancelled = true; };
  }, [tableId, recordId, field.ad_column_id, field.isvirtual, refreshToken]);

  async function download() {
    if ((recordId === undefined && !(pending instanceof File)) || busy || pending === null) return;
    setBusy(true); setError("");
    try {
      const blob = pending instanceof File ? pending : await getBinaryFieldContent(tableId, recordId!, field.ad_column_id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = pending instanceof File ? pending.name : "archivo-" + recordId + "-" + field.ad_column_id;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setError(String(e)); } finally { setBusy(false); }
  }

  const present = pending === undefined ? !!info?.present : pending !== null;
  const size = pending instanceof File ? pending.size : info?.size;
  return <Box>
    <TextField fullWidth margin="dense" label={field.name} required={field.ismandatory}
      value={present ? "(fichero) - [" + size + " bytes]" : ""}
      helperText={pending instanceof File ? pending.name + " · Pendiente de guardar" : pending === null ? "El contenido se eliminará al guardar" : undefined}
      sx={getFieldStateSx(visualState, field.ismandatory && !present)}
      slotProps={{
        inputLabel: { shrink: true },
        input: { readOnly: true, endAdornment: <InputAdornment position="end">
          <Tooltip title="Descargar contenido binario"><span>
            <IconButton size="small" aria-label="Descargar contenido binario" disabled={!present || busy} onClick={() => void download()}>
              <DownloadIcon fontSize="small" />
            </IconButton>
          </span></Tooltip>
          {editable && <>
            <Tooltip title="Cargar o sustituir archivo"><span><IconButton component="label" size="small" aria-label="Cargar o sustituir archivo" disabled={busy}><UploadFileIcon fontSize="small" /><input hidden type="file" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (file) onChange(file); e.target.value = ""; }} /></IconButton></span></Tooltip>
            <Tooltip title="Eliminar contenido"><span><IconButton size="small" color="error" aria-label="Eliminar contenido" disabled={!present || busy || field.ismandatory} onClick={() => onChange(info?.present ? null : undefined)}><DeleteIcon fontSize="small" /></IconButton></span></Tooltip>
            {pending !== undefined && <Tooltip title="Restaurar contenido original"><span><IconButton size="small" aria-label="Restaurar contenido original" onClick={() => onChange(undefined)}><ReplayIcon fontSize="small" /></IconButton></span></Tooltip>}
          </>}
        </InputAdornment> }
      }} />
    {error && <Alert severity="error">{error}</Alert>}
  </Box>;
}
