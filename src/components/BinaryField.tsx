import { useEffect, useState } from "react";
import { Alert, Box, IconButton, InputAdornment, TextField, Tooltip } from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";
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
}

export default function BinaryField({ field, tableId, recordId, refreshToken, visualState }: Props) {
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
    if (recordId === undefined || busy) return;
    setBusy(true); setError("");
    try {
      const blob = await getBinaryFieldContent(tableId, recordId, field.ad_column_id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "archivo-" + recordId + "-" + field.ad_column_id;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setError(String(e)); } finally { setBusy(false); }
  }

  return <Box>
    <TextField fullWidth margin="dense" label={field.name} required={field.ismandatory}
      value={info?.present ? "(fichero) - [" + info.size + " bytes]" : ""}
      sx={getFieldStateSx(visualState, false)}
      slotProps={{
        inputLabel: { shrink: true },
        input: { readOnly: true, endAdornment: <InputAdornment position="end">
          <Tooltip title="Descargar contenido binario"><span>
            <IconButton size="small" aria-label="Descargar contenido binario" disabled={!info?.present || busy} onClick={() => void download()}>
              <DownloadIcon fontSize="small" />
            </IconButton>
          </span></Tooltip>
        </InputAdornment> }
      }} />
    {error && <Alert severity="error">{error}</Alert>}
  </Box>;
}
