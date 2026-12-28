import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Menu, MenuItem } from "@mui/material";
import { resolveTableZoom } from "../api/libertyaApi";
import { zoomUrl } from "../utils/zoom";

export const ReferenceZoomContext = createContext<{ sales?: boolean; refresh?: () => void; disabled?: boolean }>({});

/** Referencia de formulario ad-hoc: el destino lo determina el diccionario, no el componente. */
export default function ReferenceZoom({ table, recordId, sales, disabled, children }: {
  table: string; recordId?: number | ""; sales?: boolean; disabled?: boolean; children: ReactNode;
}) {
  const context = useContext(ReferenceZoomContext);
  const [anchor, setAnchor] = useState<{ top: number; left: number } | null>(null);
  const [error, setError] = useState("");
  const blocked = disabled || context.disabled;
  async function open() {
    setAnchor(null);
    const destination = window.open("about:blank", "_blank");
    if (!destination) { setError("El navegador bloqueó la nueva ventana de Zoom."); return; }
    destination.opener = null;
    try {
      const target = await resolveTableZoom(table, recordId || 0, sales ?? context.sales ?? true);
      if (!destination.closed) destination.location.replace(zoomUrl(target));
    } catch (e) {
      destination.close();
      setError(e instanceof Error ? e.message : "No se pudo realizar Zoom.");
    }
  }
  return <>
    <Box sx={{ minWidth: 0, display: "flex", alignItems: "center" }}
      onContextMenu={event => {
        if (blocked) return;
        event.preventDefault();
        setAnchor({ top: event.clientY, left: event.clientX });
      }}>
      <Box sx={{ flex: 1, minWidth: 0, "& > .MuiFormControl-root": { width: "100%" } }}>{children}</Box>
      <Button size="small" disabled={blocked} aria-label={recordId ? "Zoom al registro" : "Abrir mantenimiento"}
        sx={{ minWidth: "auto", px: 0.75, flexShrink: 0 }}
        onClick={event => setAnchor({ top: event.currentTarget.getBoundingClientRect().bottom, left: event.currentTarget.getBoundingClientRect().left })}>Zoom</Button>
    </Box>
    <Menu open={anchor !== null} onClose={() => setAnchor(null)} anchorReference="anchorPosition" anchorPosition={anchor ?? undefined}>
      <MenuItem disabled={blocked} onClick={() => void open()}>{recordId ? "Zoom al registro" : "Abrir ventana de mantenimiento"}</MenuItem>
      {context.refresh && <MenuItem disabled={blocked} onClick={() => { setAnchor(null); context.refresh?.(); }}>Actualizar listas</MenuItem>}
    </Menu>
    <Dialog open={!!error} onClose={() => setError("")}>
      <DialogTitle>Zoom</DialogTitle>
      <DialogContent><Alert severity="error">{error}</Alert></DialogContent>
      <DialogActions><Button onClick={() => setError("")}>Cerrar</Button></DialogActions>
    </Dialog>
  </>;
}
