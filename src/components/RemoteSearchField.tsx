import { useEffect, useState } from "react";
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  IconButton, List, ListItemButton, ListItemText, TextField, Tooltip, Typography
} from "@mui/material";
import ClearIcon from "@mui/icons-material/Clear";

interface Props<T> {
  label: string;
  value: T | null;
  onChange: (value: T | null) => void;
  getKey: (value: T) => string | number;
  getLabel: (value: T) => string;
  getSecondaryLabel?: (value: T) => string;
  /** Callback estable que obtiene una página en el servidor (numeración desde 1). */
  searchPage: (text: string, page: number) => Promise<T[]>;
  pageSize: number;
  disabled?: boolean;
}

/** Búsqueda remota independiente de metadatos y del tipo de entidad seleccionada. */
export default function RemoteSearchField<T>({
  label, value, onChange, getKey, getLabel, getSecondaryLabel, searchPage, pageSize, disabled = false,
}: Props<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || disabled) return;
    let cancelled = false;
    setLoading(true);
    setItems([]);
    setError(null);
    const timer = window.setTimeout(() => {
      searchPage(query, page).then(data => {
        if (!cancelled) setItems(data);
      }).catch(e => {
        if (!cancelled) setError(e instanceof Error ? e.message : "No fue posible recuperar los resultados");
      }).finally(() => {
        if (!cancelled) setLoading(false);
      });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [open, disabled, query, page, searchPage]);

  function openSearch() {
    setQuery("");
    setPage(1);
    setItems([]);
    setError(null);
    setLoading(true);
    setOpen(true);
  }

  function goToPage(next: number) {
    setItems([]);
    setLoading(true);
    setPage(next);
  }

  return (
    <Box sx={{ minWidth: 0, display: "flex", alignItems: "center", gap: 1 }}>
      <TextField label={label} value={value ? getLabel(value) : ""} fullWidth size="small"
        disabled={disabled} slotProps={{ input: { readOnly: true }, inputLabel: { shrink: true } }} />
      <Button variant="contained" size="small" disabled={disabled} onClick={openSearch} sx={{ flexShrink: 0 }}>Buscar</Button>
      {value && <Tooltip title="Limpiar selección">
        <IconButton size="small" disabled={disabled} onClick={() => onChange(null)} aria-label={`Limpiar ${label}`}>
          <ClearIcon fontSize="small" />
        </IconButton>
      </Tooltip>}
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Buscar {label.toLowerCase()}</DialogTitle>
        <DialogContent dividers>
          <TextField autoFocus fullWidth size="small" label="Nombre o código" value={query}
            onChange={event => {
              setQuery(event.target.value);
              setPage(1);
              setItems([]);
              setLoading(true);
            }} sx={{ mt: 1, mb: 1 }} />
          {loading && <Box sx={{ display: "flex", alignItems: "center", gap: 1, py: 2 }} role="status">
            <CircularProgress size={20} /><Typography>Buscando...</Typography>
          </Box>}
          {error && <Alert severity="error">{error}</Alert>}
          {!loading && !error && items.length === 0 && <Typography color="text.secondary" sx={{ py: 2 }}>No se encontraron resultados.</Typography>}
          {!loading && !error && <List dense sx={{ maxHeight: "48vh", overflowY: "auto" }}>
            {items.map(item => (
              <ListItemButton key={getKey(item)} selected={value != null && getKey(value) === getKey(item)}
                onClick={() => { onChange(item); setOpen(false); }}>
                <ListItemText primary={getLabel(item)} secondary={getSecondaryLabel?.(item)} />
              </ListItemButton>
            ))}
          </List>}
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, mt: 1 }}>
            <Button size="small" disabled={loading || page === 1} onClick={() => goToPage(page - 1)}>Anterior</Button>
            <Typography variant="caption" color="text.secondary">Página {page}</Typography>
            <Button size="small" disabled={loading || !!error || items.length < pageSize} onClick={() => goToPage(page + 1)}>Siguiente</Button>
          </Box>
        </DialogContent>
        <DialogActions><Button onClick={() => setOpen(false)}>Cancelar</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
