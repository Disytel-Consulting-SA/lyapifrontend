import { Alert, Box, TextField, Typography } from "@mui/material";
import type { AdditionalAuthorizationRequirement } from "../api/libertyaApi";

interface Props {
  requirement: AdditionalAuthorizationRequirement;
  username: string;
  password: string;
  onUsername: (value: string) => void;
  onPassword: (value: string) => void;
  disabled?: boolean;
}

/** Campos reutilizables de autorización. No modifican la sesión activa. */
export default function AdditionalAuthorizationFields({
  requirement, username, password, onUsername, onPassword, disabled,
}: Props) {
  const unique = requirement.mode === "unique_key";
  return <Box sx={{ mt: 2, display: "flex", flexDirection: "column", gap: 1.5 }}>
    <Alert severity="warning">
      <Typography sx={{ fontWeight: 600 }}>Autorización adicional requerida</Typography>
      {requirement.reason}
      {requirement.pending_count != null && requirement.applied_count != null &&
        <Typography variant="caption" sx={{ display: "block" }}>
          Pendientes: {requirement.pending_count} · Aplicados: {requirement.applied_count}
        </Typography>}
    </Alert>
    {!unique && <TextField size="small" label="Usuario autorizante" value={username}
      onChange={e => onUsername(e.target.value)} disabled={disabled} autoComplete="off"
      slotProps={{ htmlInput: { maxLength: 255 } }} />}
    <TextField size="small" label={unique ? "Clave única del autorizante" : "Contraseña del autorizante"}
      type="password" value={password} onChange={e => onPassword(e.target.value)}
      disabled={disabled} autoComplete="new-password" slotProps={{ htmlInput: { maxLength: 512 } }} />
  </Box>;
}
