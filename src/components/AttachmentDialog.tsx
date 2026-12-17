import { useEffect, useState } from "react";
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItemButton, ListItemText, Stack, TextField, Typography } from "@mui/material";
import { getAttachments, getAttachmentContent, saveAttachments } from "../api/libertyaApi";
import type { AttachmentList, PendingAttachment } from "../api/libertyaApi";

interface Props { tableId: number; recordId: number; readonly: boolean; onClose: () => void; onSaved: (value: AttachmentList) => void }

export default function AttachmentDialog({ tableId, recordId, readonly, onClose, onSaved }: Props) {
  const [original, setOriginal] = useState<AttachmentList | null>(null);
  const [text, setText] = useState("");
  const [removed, setRemoved] = useState<number[]>([]);
  const [pending, setPending] = useState<PendingAttachment[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getAttachments(tableId, recordId).then(value => {
      if (cancelled) return;
      setOriginal(value); setText(value.text ?? ""); setRemoved([]); setPending([]);
      setSelected(value.entries.length ? "e:" + value.entries[0].index : "");
    }).catch(e => { if (!cancelled) setError(String(e)); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [tableId, recordId, reload]);

  const existing = original?.entries.filter(e => !removed.includes(e.index)) ?? [];
  const entry = existing.find(e => selected === "e:" + e.index);
  const pendingIndex = selected.startsWith("p:") ? Number(selected.slice(2)) : -1;
  const item = pending[pendingIndex];
  const name = entry?.name ?? item?.file.name ?? "";
  const writable = !!original?.can_write && !readonly;
  useEffect(() => {
    let cancelled = false;
    setBlob(null);
    if (item) setBlob(item.file);
    else if (entry && original?.attachment_id && original.version) {
      getAttachmentContent(original.attachment_id, entry.index, original.version)
        .then(value => { if (!cancelled) setBlob(value); })
        .catch(e => { if (!cancelled) setError(String(e)); });
    }
    return () => { cancelled = true; };
  }, [entry, item, original]);
  useEffect(() => {
    if (!blob) { setUrl(""); return; }
    const ext = name.split(".").pop()?.toLowerCase() ?? "";
    const types: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", txt: "text/plain" };
    const typed = new Blob([blob], { type: types[ext] ?? "application/octet-stream" });
    const next = URL.createObjectURL(typed);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob, name]);

  function add(files: FileList | null, remote: boolean) {
    if (!files || !original) return;
    const max = remote ? original.remote_max_bytes : original.local_max_bytes;
    const names = new Set([...existing.map(e => e.name), ...pending.map(e => e.file.name)]);
    const next: PendingAttachment[] = [];
    for (const file of Array.from(files)) {
      if (names.has(file.name) || (max > 0 && file.size > max)) {
        setError("Archivo duplicado o superior al tamaño permitido: " + file.name); return;
      }
      names.add(file.name); next.push({ file, remote });
    }
    if (!next.length) return;
    setError(""); setSelected("p:" + pending.length); setPending([...pending, ...next]);
  }
  function removeSelected() {
    if (entry) setRemoved([...removed, entry.index]);
    else if (item) setPending(pending.filter((_, i) => i !== pendingIndex));
    setSelected("");
  }
  function download() {
    if (!url) return;
    const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  }
  async function save(deleteAll = false) {
    if (!original || busy) return;
    setBusy(true); setError("");
    try {
      const result = await saveAttachments(tableId, recordId, original, text, deleteAll ? [] : removed, deleteAll ? [] : pending, deleteAll);
      onSaved(result); onClose();
    } catch (e) { setError(String(e)); } finally { setBusy(false); }
  }
  const dirty = !!original && (text !== (original.text ?? "") || removed.length > 0 || pending.length > 0);
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return <Dialog open fullWidth maxWidth="lg" onClose={() => { if (!busy) onClose(); }}>
    <DialogTitle>Adjuntos</DialogTitle>
    <DialogContent dividers>
      {error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}
      {loading ? <CircularProgress /> : original && <>
        <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1, mb: 2 }}>
          {writable && original.local_enabled && <Button component="label" variant="outlined" disabled={busy}>Cargar local<input hidden type="file" multiple onChange={e => { add(e.target.files, false); e.target.value = ""; }} /></Button>}
          {writable && original.remote_enabled && <Button component="label" variant="outlined" disabled={busy}>Cargar remoto<input hidden type="file" multiple onChange={e => { add(e.target.files, true); e.target.value = ""; }} /></Button>}
          <Button disabled={!url || busy} onClick={download}>Descargar</Button>
          <Button color="error" disabled={!writable || !name || busy} onClick={removeSelected}>Quitar archivo</Button>
          <Button disabled={busy} onClick={() => { if (!dirty || window.confirm("¿Descartar los cambios pendientes?")) { setError(""); setReload(v => v + 1); } }}>Refrescar</Button>
        </Stack>
        <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 2, minHeight: 350 }}>
          <List dense sx={{ width: { xs: "100%", md: "30%" }, maxHeight: 450, overflow: "auto", border: "1px solid", borderColor: "divider" }}>
            {existing.map(e => <ListItemButton key={"e:" + e.index} selected={selected === "e:" + e.index} onClick={() => setSelected("e:" + e.index)}><ListItemText primary={e.name} secondary={e.remote ? "Remoto" : "Local"} /></ListItemButton>)}
            {pending.map((e, i) => <ListItemButton key={"p:" + i} selected={selected === "p:" + i} onClick={() => setSelected("p:" + i)}><ListItemText primary={e.file.name} secondary={(e.remote ? "Remoto" : "Local") + " · Pendiente"} /></ListItemButton>)}
          </List>
          <Box sx={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", justifyContent: "center", bgcolor: "action.hover", minHeight: 350 }}>
            {!name ? <Typography color="text.secondary">Seleccione un archivo</Typography> : !url ? <Typography>Recuperando contenido...</Typography> : ["jpg","jpeg","png","gif","webp"].includes(ext) ?
              <Box component="img" src={url} alt={name} sx={{ maxWidth: "100%", maxHeight: 500, objectFit: "contain" }} /> : ["pdf","txt"].includes(ext) ?
              <iframe title={name} src={url} sandbox={ext === "pdf" ? undefined : ""} style={{ width: "100%", height: 480, border: 0 }} /> :
              <Typography>{name} · {blob?.size ?? 0} bytes</Typography>}
          </Box>
        </Box>
        <TextField fullWidth multiline minRows={2} margin="normal" label="Observaciones" value={text} disabled={!writable || busy} onChange={e => setText(e.target.value)} />
      </>}
    </DialogContent>
    <DialogActions>
      <Button color="error" disabled={!writable || !original?.attachment_id || busy} onClick={() => { if (window.confirm("¿Eliminar completamente el adjunto y todos sus archivos?")) void save(true); }}>Eliminar todos</Button>
      <Box sx={{ flex: 1 }} />
      <Button disabled={busy} onClick={onClose}>Cancelar</Button>
      <Button variant="contained" disabled={busy || loading || !writable || !dirty} onClick={() => void save()}>Aceptar</Button>
    </DialogActions>
  </Dialog>;
}
