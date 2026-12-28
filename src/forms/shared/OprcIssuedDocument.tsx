import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Checkbox, CircularProgress, FormControlLabel, Typography } from "@mui/material";
import { printOprcDocument } from "../../api/libertyaApi";
import type { OprcIssued } from "../../api/libertyaApi";

interface Props {
  formId: number;
  receipt: boolean;
  issued: OprcIssued;
  hasRetentions: boolean;
  onNew: () => void;
  onClose: () => void;
}

/** El comprobante ya está confirmado. Cualquier error aquí afecta sólo al PDF. */
export default function OprcIssuedDocument({ formId, receipt, issued, hasRetentions, onNew, onClose }: Props) {
  const [retentions, setRetentions] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => { request.current?.abort(); }, []);
  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); }, [pdfUrl]);

  async function generate() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError(null);
    setPdfUrl(null);
    try {
      const pdf = await printOprcDocument(formId, issued.allocation_id, !receipt && retentions, controller.signal);
      if (!controller.signal.aborted) setPdfUrl(URL.createObjectURL(pdf));
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  const filename = `${issued.document_no.replace(/[^a-zA-Z0-9._-]/g, "_")}.pdf`;
  return <>
    <Alert severity="success">{receipt ? "Recibo de cliente" : "Orden de pago"} {issued.document_no} emitido correctamente.</Alert>
    <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap", alignItems: "center" }}>
      <Typography>Nro. de documento: {issued.document_no}</Typography>
      <Typography>Identificador de imputación: {issued.allocation_id}</Typography>
      <Typography>Estado: {issued.doc_status === "CL" ? "Cerrado" : "Completo"}</Typography>
    </Box>
    <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
      <Button variant="contained" disabled={loading} onClick={() => void generate()}>
        {pdfUrl ? "Regenerar PDF" : "Ver comprobante"}
      </Button>
      {!receipt && hasRetentions && <FormControlLabel
        control={<Checkbox checked={retentions} disabled={loading} onChange={(_, value) => {
          setRetentions(value);
          setPdfUrl(null);
        }} />} label="Incluir certificados de retención" />}
      {pdfUrl && <Button href={pdfUrl} target="_blank" rel="noopener noreferrer">Abrir PDF</Button>}
      {pdfUrl && <Button href={pdfUrl} download={filename}>Descargar PDF</Button>}
      {loading && <CircularProgress size={20} />}
      <Box sx={{ flex: 1 }} />
      <Button onClick={onNew} disabled={loading}>Nueva operación</Button>
      <Button onClick={onClose} disabled={loading}>Cerrar</Button>
    </Box>
    {error && <Alert severity="warning">{error} El comprobante ya fue emitido; puede volver a solicitar el PDF sin repetir la operación.</Alert>}
    {pdfUrl && <Box component="iframe" title={`Comprobante ${issued.document_no}`} src={pdfUrl}
      sx={{ flex: 1, minHeight: 280, width: "100%", border: 1, borderColor: "divider", borderRadius: 1 }} />}
  </>;
}
