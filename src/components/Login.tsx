import { useState } from "react";

import {
  Alert,
  Box,
  Button,
  Paper,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";

import { login, getLoginOptions, type LoginCompanyOption } from "../api/libertyaApi";
import { setSession } from "../auth";

import LibertyaLogo from "./LibertyaLogo";
import ThemeModeToggle from "./ThemeModeToggle";


interface Props {
  onLogin: () => void;
}


export default function Login({ onLogin }: Props) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [companies, setCompanies] = useState<LoginCompanyOption[] | null>(null);
  const [clientId, setClientId] = useState<number | "">("");
  const [orgId, setOrgId] = useState<number | "">("");
  const company = companies?.find(item => item.ad_client_id === clientId);
  const organizations = company?.organizations ?? [];

  function chooseCompany(id: number | "", options = companies) {
    setClientId(id);
    const orgs = options?.find(item => item.ad_client_id === id)?.organizations ?? [];
    setOrgId(orgs.length === 1 ? orgs[0].ad_org_id : "");
  }

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);


  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    if (username.trim() === "" || password === "") {
      setError("Ingresá usuario y contraseña");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      if (companies === null) {
        const options = await getLoginOptions(username.trim(), password);
        if (!options.length) throw new Error("No hay contextos autorizados");
        setCompanies(options);
        chooseCompany(options.length === 1 ? options[0].ad_client_id : "", options);
        return;
      }

      const organization = organizations.find(item => item.ad_org_id === orgId);
      if (!company || !organization) {
        setError("Seleccioná compañía y organización");
        return;
      }

      const token = await login({
        username: username.trim(),
        password,
        clientId: company.ad_client_id,
        orgId: organization.ad_org_id,
      });

      setSession(token, username.trim(), {
        clientId: company.ad_client_id, clientName: company.name,
        orgId: organization.ad_org_id, orgName: organization.name,
      });
      setPassword("");
      onLogin();

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Error de autenticación"
      );

    } finally {
      setLoading(false);
    }
  }


  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "background.default",
        padding: 2,
      }}
    >
      <Paper
        elevation={3}
        sx={{
          width: "100%",
          maxWidth: 420,
          padding: 4,
          position: "relative",
        }}
      >
        <Box
          sx={{
            position: "absolute",
            top: 12,
            right: 12,
          }}
        >
          <ThemeModeToggle />
        </Box>

        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            marginBottom: 3,
          }}
        >
          <LibertyaLogo width={220} />
        </Box>

        <Typography
          variant="h6"
          align="center"
          sx={{ marginBottom: 3 }}
        >
          Dynamic UI
        </Typography>

        <Box component="form" onSubmit={handleSubmit}>
          {companies === null ? (<>
          <TextField
            label="Usuario"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            fullWidth
            autoFocus
            autoComplete="username"
            margin="normal"
            disabled={loading}
            slotProps={{ inputLabel: { shrink: true } }}
          />

          <TextField
            label="Contraseña"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            fullWidth
            autoComplete="current-password"
            margin="normal"
            disabled={loading}
            slotProps={{ inputLabel: { shrink: true } }}
          />

          </>) : (<>
            <Typography variant="body2" color="text.secondary">{username.trim()}</Typography>
            <TextField select label="Compañía" value={clientId} fullWidth margin="normal"
              disabled={loading} slotProps={{ inputLabel: { shrink: true } }}
              onChange={event => chooseCompany(Number(event.target.value))}>
              {companies.map(item => <MenuItem key={item.ad_client_id} value={item.ad_client_id}>{item.name}</MenuItem>)}
            </TextField>
            <TextField select label="Organización" value={orgId} fullWidth margin="normal"
              disabled={loading || !company} slotProps={{ inputLabel: { shrink: true } }}
              onChange={event => setOrgId(Number(event.target.value))}>
              {organizations.map(item => <MenuItem key={item.ad_org_id} value={item.ad_org_id}>{item.name}</MenuItem>)}
            </TextField>
          </>)}

          {error && (
            <Alert severity="error" sx={{ marginTop: 2 }}>
              {error}
            </Alert>
          )}

          <Button
            type="submit"
            variant="contained"
            fullWidth
            disabled={loading || (companies !== null && (clientId === "" || orgId === ""))}
            sx={{ marginTop: 3 }}
          >
            {loading ? "Procesando..." : companies === null ? "Continuar" : "Ingresar"}
          </Button>
          {companies !== null && <Button fullWidth disabled={loading} sx={{ marginTop: 1 }}
            onClick={() => { setCompanies(null); setClientId(""); setOrgId(""); setPassword(""); setError(null); }}>
            Volver
          </Button>}
        </Box>
      </Paper>
    </Box>
  );
}