import { useEffect, useMemo, useState } from "react";
import { Autocomplete, Box, ListItemIcon, ListItemText, TextField } from "@mui/material";
import { AssessmentOutlined, SettingsOutlined, WindowOutlined, ReceiptLongOutlined } from "@mui/icons-material";
import { getMenuOptions, getOprcForms } from "../api/libertyaApi";
import type { MenuOption } from "../types/metadata";

interface Props {
  value: MenuOption | null;
  onChange: (option: MenuOption | null) => void;
}

export default function MenuSelector({ value, onChange }: Props) {
  const [options, setOptions] = useState<MenuOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [formsError, setFormsError] = useState(false);

  useEffect(() => {
    setLoading(true);
    Promise.all([getMenuOptions(), getOprcForms().catch((error) => {
      console.error("Error recuperando formularios", error);
      setFormsError(true);
      return [];
    })])
      .then(([standard, forms]) => setOptions([...standard, ...forms].sort((a, b) => a.name.localeCompare(b.name, "es"))))
      .catch((error) => {
        console.error("Error recuperando menu", error);
        setOptions([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const selected = useMemo(() => value == null ? null : options.find((option) => option.ad_menu_id === value.ad_menu_id) ?? null, [options, value]);

  return (
    <Autocomplete
      fullWidth
      options={options}
      value={selected}
      loading={loading}
      getOptionLabel={(option) => option.name}
      isOptionEqualToValue={(option, current) => option.ad_menu_id === current.ad_menu_id}
      onChange={(_, option) => onChange(option)}
      renderOption={(props, option) => (
        <Box
          component="li"
          {...props}
          key={option.ad_menu_id}
        >
          <ListItemIcon sx={{ minWidth: 34 }}>
            {option.type === "form" ? <ReceiptLongOutlined fontSize="small" /> : option.type === "window" ? <WindowOutlined fontSize="small" /> : option.type === "report" ? <AssessmentOutlined fontSize="small" /> : <SettingsOutlined fontSize="small" />}
          </ListItemIcon>
          <ListItemText primary={option.name} />
        </Box>
      )}
      renderInput={(params) => <TextField {...params} label="Menú" helperText={formsError ? "No se pudieron recuperar los formularios especiales" : undefined} />}
    />
  );
}
