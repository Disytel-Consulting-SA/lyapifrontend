import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Checkbox, CircularProgress, FormControlLabel, Typography } from "@mui/material";
import { printOprcDocument, printOprcReceiptInvoice } from "../../api/libertyaApi";
import type { OprcIssued, OprcAdditionalDocument } from "../../api/libertyaApi";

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
  const [pdfDocument, setPdfDocument] = useState<OprcAdditionalDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); }, [pdfUrl]);

  const generate = useCallback(async (document: OprcAdditionalDocument | null = null, includeRetentions = false) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError(null);
    setPdfUrl(null);
    setPdfDocument(document);
    try {
      const pdf = document
        ? await printOprcReceiptInvoice(formId, issued.allocation_id, document.invoice_id, controller.signal)
        : await printOprcDocument(formId, issued.allocation_id, !receipt && includeRetentions, controller.signal);
      if (!controller.signal.aborted) setPdfUrl(URL.createObjectURL(pdf));
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [formId, issued.allocation_id, receipt]);

  useEffect(() => {
    // Diferir al siguiente turno evita iniciar una descarga descartada por StrictMode.
    const timer = window.setTimeout(() => { void generate(); }, 0);
    return () => {
      window.clearTimeout(timer);
      request.current?.abort();
      request.current = null;
    };
  }, [generate]);

  const documentNo = pdfDocument?.document_no ?? issued.document_no;
  const filename = `${documentNo.replace(/[^a-zA-Z0-9._-]/g, "_")}.pdf`;
  return <>
    <Alert severity="success">{receipt ? "Recibo de cliente" : "Orden de pago"} {issued.document_no} emitido correctamente.</Alert>
    <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap", alignItems: "center" }}>
      <Typography>Nro. de documento: {issued.document_no}</Typography>
      <Typography>Identificador de imputación: {issued.allocation_id}</Typography>
      <Typography>Estado: {issued.doc_status === "CL" ? "Cerrado" : "Completo"}</Typography>
    </Box>
    <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
      <Button variant="contained" disabled={loading} onClick={() => void generate(null, retentions)}>
        {pdfUrl && !pdfDocument ? "Regenerar PDF" : "Ver comprobante"}
      </Button>
      {!receipt && hasRetentions && <FormControlLabel
        control={<Checkbox checked={retentions} disabled={loading} onChange={(_, value) => {
          setRetentions(value);
          setPdfUrl(null);
          setError(null);
        }} />} label="Incluir certificados de retención" />}
      {pdfUrl && pdfDocument && <Typography variant="body2">{documentNo}</Typography>}
      {pdfUrl && <Button href={pdfUrl} target="_blank" rel="noopener noreferrer">Abrir PDF</Button>}
      {pdfUrl && <Button href={pdfUrl} download={filename}>Descargar PDF</Button>}
      {loading && <CircularProgress size={20} />}
      <Box sx={{ flex: 1 }} />
      <Button onClick={onNew} disabled={loading}>Nueva operación</Button>
      <Button onClick={onClose} disabled={loading}>Cerrar</Button>
    </Box>
    {receipt && issued.additional_documents_warning && <Alert severity="warning">{issued.additional_documents_warning}</Alert>}
    {receipt && !!issued.additional_documents?.length && <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <Typography variant="subtitle2">Comprobantes adicionales</Typography>
      {(issued.additional_documents ?? []).map(document => <Box key={document.invoice_id}
        sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
        <Typography>{document.kind === "credit" ? "Nota de crédito" : "Nota de débito"} {document.document_no}</Typography>
        {document.printable
          ? <Button disabled={loading} onClick={() => void generate(document)}>
              {pdfUrl && pdfDocument?.invoice_id === document.invoice_id ? "Regenerar PDF" : "Ver PDF"}
            </Button>
          : <Typography color="text.secondary" variant="body2">Impresión fiscal</Typography>}
      </Box>)}
    </Box>}
    {error && <Alert severity="warning">{error} El comprobante ya fue emitido; puede volver a solicitar el PDF sin repetir la operación.</Alert>}
    {pdfUrl && <Box component="iframe" title={`Comprobante ${documentNo}`} src={pdfUrl}
      sx={{ flex: 1, minHeight: 280, width: "100%", border: 1, borderColor: "divider", borderRadius: 1 }} />}
  </>;
}
