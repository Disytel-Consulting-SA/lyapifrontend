import { Component, Suspense } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { Alert, AlertTitle, Box, Button, CircularProgress, IconButton, Paper, Tooltip, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import type { FormProps } from "../forms/types";
import { resolveForm } from "../utils/formResolver";

type FormStatus = "missing" | "loading" | "error";

function FormNotice({ form, onClose, status }: FormProps & { status: FormStatus }) {
  return (
    <Paper variant="outlined" sx={{ height: "100%", minHeight: 0, display: "flex", flexDirection: "column" }}>
      <Box sx={{ display: "flex", alignItems: "center", pl: 5, pr: 1, py: 1, borderBottom: 1, borderColor: "divider" }}>
        <Typography variant="h6" sx={{ flex: 1 }}>{form.name}</Typography>
        <Tooltip title="Cerrar"><IconButton onClick={onClose}><CloseIcon /></IconButton></Tooltip>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, p: 2, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {status === "loading" ? (
          <Box sx={{ display: "flex", alignItems: "center", gap: 2 }} role="status">
            <CircularProgress size={24} />
            <Typography color="text.secondary">Cargando formulario...</Typography>
          </Box>
        ) : (
          <Alert severity={status === "error" ? "error" : "info"} sx={{ maxWidth: 560 }}>
            <AlertTitle>{status === "error" ? "Error al cargar el formulario" : "Formulario no implementado"}</AlertTitle>
            {status === "error"
              ? `No se pudo cargar el formulario «${form.name}». Intentá recargar la aplicación.`
              : `El formulario «${form.name}» aún no tiene una implementación en Libertya NEXT.`}
            <Box sx={{ mt: 2, display: "flex", justifyContent: "flex-end" }}>
              <Button color="inherit" size="small" onClick={onClose}>Aceptar</Button>
            </Box>
          </Alert>
        )}
      </Box>
    </Paper>
  );
}

interface BoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

/** Aísla los errores de importación y de renderizado para preservar el resto de la aplicación. */
class FormErrorBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Error en formulario especial", error, info);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Contenedor genérico: no necesita conocer las implementaciones concretas. */
export default function SpecialFormWindow(props: FormProps) {
  const Form = resolveForm(props.form.classname);
  if (!Form) return <FormNotice {...props} status="missing" />;

  return (
    <FormErrorBoundary key={`${props.form.target_id}:${props.form.classname}`}
      fallback={<FormNotice {...props} status="error" />}>
      <Suspense fallback={<FormNotice {...props} status="loading" />}>
        <Form {...props} />
      </Suspense>
    </FormErrorBoundary>
  );
}
