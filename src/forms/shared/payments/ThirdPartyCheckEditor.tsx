import { useState } from "react";
import { Alert, Box, Button, TextField } from "@mui/material";
import { OptionField } from "./PaymentFields";
import { money } from "./types";
import type { EditorProps } from "./types";

export default function ThirdPartyCheckEditor(props: EditorProps) {
  const [source, setSource] = useState<number | "">(props.initial?.source_id ?? "");
  const [search, setSearch] = useState("");
  const [description, setDescription] = useState(props.initial?.description ?? "");
  const sources = props.options.third_party_check_sources ?? [];
  const selected = sources.find(a => a.id === source);
  const filtered = sources.filter(a => a.id === source || a.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  return <>
    <TextField size="small" label="Filtrar cheques en cartera" value={search} disabled={props.busy}
      onChange={e => setSearch(e.target.value)} />
    <OptionField zoomTable="C_Payment" zoomSales={true} label="Cheque de tercero" value={source} options={filtered} disabled={props.busy} onChange={setSource} />
    <TextField size="small" label={`Importe ${props.currency}`} value={selected ? money(selected.available) : ""}
      slotProps={{ htmlInput: { readOnly: true }, inputLabel: { shrink: true } }} />
    <TextField size="small" label="Descripción" value={description} disabled={props.busy}
      onChange={e => setDescription(e.target.value)} slotProps={{ htmlInput: { maxLength: 255 } }} />
    <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
      <Button variant="contained" disabled={props.busy || props.rateValid === false || !selected} onClick={() => {
        if (selected) void props.onSave({ type: "third_party_check", source_id: selected.id,
          amount: String(selected.available), description });
      }}>{props.initial ? "Guardar" : "Agregar"}</Button>
      {props.onCancel && <Button disabled={props.busy} onClick={props.onCancel}>Cancelar</Button>}
    </Box>
    {!sources.length && <Alert severity="info" sx={{ gridColumn: "1 / -1" }}>No hay cheques de terceros disponibles en cartera.</Alert>}
  </>;
}
