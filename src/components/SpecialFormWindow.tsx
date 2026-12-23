import { Alert, AlertTitle, Box, Button, IconButton, Paper, Tooltip, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import OprcWindow from "./OprcWindow";
import type { MenuOption } from "../types/metadata";

interface Props {
  form: MenuOption;
  onClose: () => void;
}

/** Punto único de selección de las implementaciones web de formularios AD_Form. */
export default function SpecialFormWindow({ form, onClose }: Props) {
  switch (form.classname) {
    case "org.openXpertya.apps.form.VOrdenPago":
      return <OprcWindow form={form} receipt={false} onClose={onClose} />;
    case "org.openXpertya.apps.form.VOrdenCobro":
      return <OprcWindow form={form} receipt onClose={onClose} />;
    default:
      return (
        <Paper variant="outlined" sx={{ height: "100%", minHeight: 0, display: "flex", flexDirection: "column" }}>
          <Box sx={{ display: "flex", alignItems: "center", pl: 5, pr: 1, py: 1, borderBottom: 1, borderColor: "divider" }}>
            <Typography variant="h6" sx={{ flex: 1 }}>{form.name}</Typography>
            <Tooltip title="Cerrar"><IconButton onClick={onClose}><CloseIcon /></IconButton></Tooltip>
          </Box>
          <Box sx={{ flex: 1, minHeight: 0, p: 2, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Alert severity="info" sx={{ maxWidth: 560 }}>
              <AlertTitle>Formulario no implementado</AlertTitle>
              El formulario «{form.name}» aún no tiene una implementación en Libertya NEXT.
              <Box sx={{ mt: 2, display: "flex", justifyContent: "flex-end" }}>
                <Button color="inherit" size="small" onClick={onClose}>Aceptar</Button>
              </Box>
            </Alert>
          </Box>
        </Paper>
      );
  }
}
