import { getAncestorIdentities, getRecordIdentity, identityKey, sameIdentity, isDescendantTab } from "./utils/recordIdentity";
import { useEffect, useState } from "react";
import { clearZoomAddress, loadZoomContext, readZoomAddress, zoomUrl } from "./utils/zoom";
import type { ZoomTarget } from "./api/libertyaApi";

import {
  Alert,
  AlertTitle,
  CircularProgress,
  Box,
  Button,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Typography,
  IconButton,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from "@mui/material";

import MenuSelector from "./components/MenuSelector";
import ProcessDialog from "./components/ProcessDialog";
import SpecialFormWindow from "./components/SpecialFormWindow";
import RoleSelector from "./components/RoleSelector";
import DynamicTab from "./components/DynamicTab";
import Login from "./components/Login";
import LibertyaLogo from "./components/LibertyaLogo";
import ThemeModeToggle from "./components/ThemeModeToggle";
import MenuOpenIcon from "@mui/icons-material/MenuOpen";
import MenuIcon from "@mui/icons-material/Menu";

import {
  getWindowSchema,
  selectRole,
  type RoleOption,
} from "./api/libertyaApi";

import {
  clearRole,
  clearSession,
  getRoleId,
  getToken,
  isCurrentBaseSession,
  getUsername,
  getSessionContext,
  isAuthenticated,
  SESSION_EXPIRED_EVENT,
  setRole,
  setToken,
  TOKEN_KEY
} from "./auth";

import type {
  MenuOption,
  WindowSchema,
  WindowSchemaTab,
} from "./types/metadata";


type CurrentRecords =
  Record<number, Record<string, unknown> | null>;

type CurrentPages = Record<number, number>;  

function App() {

  const [authenticated, setAuthenticated] =
    useState(isAuthenticated());

  const [roleId, setRoleId] =
    useState<number | "">(getRoleId() ?? "");

  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const [menuOption, setMenuOption] = useState<MenuOption | null>(null);
  const [windowId, setWindowId] = useState<number | "">("");
  const [zoomAddress, setZoomAddress] = useState(readZoomAddress);
  const [zoomTarget, setZoomTarget] = useState<ZoomTarget | null>(null);
  const [menuProcessId, setMenuProcessId] = useState<number | null>(null);
  const [menuProcessMode, setMenuProcessMode] = useState<"process" | "report">("process");

  const [windowSchema, setWindowSchema] =
    useState<WindowSchema | null>(null);

  const [windowLoadError, setWindowLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] =
    useState(0);

  /*
  * Permite ocultar la barra lateral para aprovechar
  * mejor pantallas angostas o en orientación vertical.
  */
  const [sidebarOpen, setSidebarOpen] =
    useState(true);


  const [currentRecords, setCurrentRecords] =
    useState<CurrentRecords>({});

  const [currentPages, setCurrentPages] =
    useState<CurrentPages>({});

  /*
   * Escuchar vencimiento / invalidación de sesión.
   */
  useEffect(() => {
    function handleSessionExpired() {
      setLogoutConfirmOpen(false);
      /*
      * Cada pestaña debe limpiar su propio contexto.
      */
      clearRole();

      setRoleId("");
      setMenuOption(null);
      setMenuProcessId(null);
      setWindowId("");
      setWindowSchema(null);
      setActiveTab(0);
      setCurrentRecords({});
      setCurrentPages({});
      setAuthenticated(false);
    }

    function handleStorage(event: StorageEvent) {
      /*
      * El evento storage se dispara en las otras
      * pestañas cuando cambia localStorage.
      *
      * Si desapareció el token global, la sesión
      * fue cerrada desde otra pestaña.
      */
      if ((event.key === TOKEN_KEY || event.key === null) && !isCurrentBaseSession()) {
        clearRole();
        // Desmontar todo el contexto anterior, incluidas cachés y peticiones pendientes.
        window.location.reload();
      }
    }

    window.addEventListener(
      SESSION_EXPIRED_EVENT,
      handleSessionExpired
    );

    window.addEventListener(
      "storage",
      handleStorage
    );

    return () => {
      window.removeEventListener(
        SESSION_EXPIRED_EVENT,
        handleSessionExpired
      );

      window.removeEventListener(
        "storage",
        handleStorage
      );
    };
  }, []);


  /*
   * Recuperar metadata de la ventana seleccionada.
   */
  useEffect(() => {
    if (!authenticated || roleId === "") {
      return;
    }

    if (zoomAddress) {
      let cancelled = false;
      setWindowSchema(null);
      setZoomTarget(null);
      setWindowLoadError(null);
      setCurrentRecords({});
      setCurrentPages({});
      loadZoomContext(zoomAddress).then(({ target, schema, activeIndex, currentRecords }) => {
        if (cancelled) return;
        setZoomTarget(target);
        setActiveTab(activeIndex);
        setCurrentRecords(currentRecords);
        setWindowSchema(schema);
      }).catch(error => {
        if (cancelled) return;
        setWindowLoadError(error instanceof Error ? error.message : "No se pudo abrir el destino de Zoom");
      });
      return () => { cancelled = true; };
    }

    if (windowId === "") {
      setWindowSchema(null);
      setActiveTab(0);
      setCurrentRecords({});
      return;
    }

    setActiveTab(0);
    setCurrentRecords({});

    let cancelled = false;
    setWindowLoadError(null);
    getWindowSchema(windowId)
      .then(schema => {
        if (cancelled) return;
        if (!schema?.tabs?.length) {
          setWindowLoadError("No existe un modelo de ventana accesible con el perfil y contexto actuales.");
          return;
        }
        setWindowSchema(schema);
      })
      .catch((error) => {
        console.error(
          `Error recuperando schema de ventana ${windowId}`,
          error
        );

        if (!cancelled) {
          setWindowSchema(null);
          setWindowLoadError("No se pudo recuperar la información de la ventana. Verificá la conexión o intentá nuevamente.");
        }
      });
    return () => { cancelled = true; };

  }, [
    authenticated,
    roleId,
    windowId,
    zoomAddress,
  ]);

    /*
  * Actualizar el título de la pestaña del navegador
  * según la ventana actualmente seleccionada.
  */
  useEffect(() => {
    document.title = windowSchema
      ? `${windowSchema.name} - Libertya NEXT`
      : menuOption?.type === "form" ? `${menuOption.name} - Libertya NEXT` : "Libertya NEXT";
  }, [windowSchema, menuOption]);


  if (!authenticated) {
    return (
      <Login
        onLogin={() => {
          clearRole();

          setRoleId("");
          setMenuOption(null);
      setMenuProcessId(null);
      setWindowId("");
          setWindowSchema(null);
          setActiveTab(0);
          setCurrentRecords({});

          setAuthenticated(true);
        }}
      />
    );
  }


  const sessionContext = getSessionContext();

  const selectedTab: WindowSchemaTab | undefined =
    windowSchema?.tabs[activeTab];


  const parentTab =
    selectedTab?.parent_ad_tab_id !== undefined
      ? windowSchema?.tabs.find(
          (tab) =>
            tab.ad_tab_id ===
            selectedTab.parent_ad_tab_id
        )
      : undefined;


  const parentRecord =
    selectedTab?.parent_ad_tab_id !== undefined
      ? currentRecords[
          selectedTab.parent_ad_tab_id
        ]
      : undefined;


  const ancestors = selectedTab && windowSchema
    ? getAncestorIdentities(selectedTab, windowSchema.tabs, currentRecords)
    : null;

  const ancestorScope = ancestors === null ? "incomplete" : JSON.stringify(
    Object.entries(ancestors).sort(([a], [b]) => a.localeCompare(b))
      .map(([id, identity]) => [id, identityKey(identity)])
  );

  function handleRecordChange(tabId: number, record: Record<string, unknown> | null) {
    setCurrentRecords(current => {
      const next = { ...current, [tabId]: record };
      const tabs = windowSchema?.tabs ?? [];
      const changedTab = tabs.find(tab => tab.ad_tab_id === tabId);
      if (changedTab && !sameIdentity(
        getRecordIdentity(changedTab, current[tabId]),
        getRecordIdentity(changedTab, record)
      )) {
        for (const tab of tabs) {
          if (isDescendantTab(tab, tabId, tabs))
            delete next[tab.ad_tab_id];
        }
      }
      return next;
    });
  }

  function handleZoomRecordCreated(recordId: number) {
    if (!zoomTarget || zoomTarget.browse) return;
    const address = { windowId: zoomTarget.windowId, tabId: zoomTarget.tabId, recordId };
    // Reabrir por la identidad confirmada: el alta nunca desbloquea la lista
    // y una recarga del navegador recupera el registro creado, no otro borrador.
    window.history.replaceState(window.history.state, "", zoomUrl(address));
    setZoomAddress(address);
  }

  function handlePageChange(tabId: number, page: number) {
    setCurrentPages((current) => ({
      ...current,
      [tabId]: page,
    }));
  }


  async function handleRoleChange(role: RoleOption) {
    try {
      const previousToken = getToken();
      const contextualToken =
        await selectRole(role.ad_role_id);

      if (!isCurrentBaseSession() || getToken() !== previousToken) return;
      setToken(contextualToken);

      setRole(
        role.ad_role_id,
        role.name
      );

      setRoleId(role.ad_role_id);
      setMenuOption(null);
      setMenuProcessId(null);
      setWindowId("");
      setWindowSchema(null);
      setActiveTab(0);
      setCurrentRecords({});
      setCurrentPages({});

    } catch (error) {
      console.error(
        `Error seleccionando perfil ${role.name}`,
        error
      );
    }
  }


  function leaveZoom() {
    if (zoomAddress) clearZoomAddress();
    setZoomAddress(null);
    setZoomTarget(null);
  }

  function handleCloseWindow() {
    leaveZoom();
    /*
     * Cerrar una ventana elimina todo el estado asociado a ella.
     * DynamicTab se desmonta y ejecuta los cleanup de sus efectos.
     * La misma función se usa desde el botón Cerrar y desde la X
     * del selector de menú.
     */
    setMenuOption(null);
    setMenuProcessId(null);
    setWindowId("");
    setWindowSchema(null);
    setActiveTab(0);
    setCurrentRecords({});
    setCurrentPages({});
  }


  function handleLogout() {
    setLogoutConfirmOpen(false);
    clearSession();

    setRoleId("");
    setMenuOption(null);
      setMenuProcessId(null);
      setWindowId("");
    setWindowSchema(null);
    setActiveTab(0);
    setCurrentRecords({});

    setAuthenticated(false);
  }


  function getTabIndent(
    tab: WindowSchemaTab
  ): number {
    const level =
      tab.tablevel ?? 0;

    return level * 2;
  }


  return (
      <Box
        sx={{
          height: "100vh",
          minHeight: 0,
          display: "grid",
          gridTemplateColumns: sidebarOpen
            ? {
                xs: "1fr",
                md: "280px minmax(0, 1fr)",
              }
            : "minmax(0, 1fr)",
          gap: sidebarOpen ? 2 : 0,
          overflow: "hidden",
          backgroundColor: "background.default",
        }}
      >


      {/* SIDEBAR */}
      {sidebarOpen && (

        <Paper
          square
          variant="outlined"
          sx={{
            height: {
              xs: "100vh",
              md: "100%",
            },

            width: {
              xs: 280,
              md: "auto",
            },

            maxWidth: {
              xs: "calc(100vw - 32px)",
              md: "none",
            },

            minHeight: 0,

            display: "flex",
            flexDirection: "column",

            position: {
              xs: "fixed",
              md: "relative",
            },

            top: {
              xs: 0,
              md: "auto",
            },

            left: {
              xs: 0,
              md: "auto",
            },

            zIndex: {
              xs: 1200,
              md: "auto",
            },

            boxShadow: {
              xs: 8,
              md: 0,
            },

            borderTop: 0,
            borderBottom: 0,
            borderLeft: 0,

            overflow: "hidden",
          }}
        >

          {/* BRANDING Y CONTROLES DE APLICACIÓN */}
          <Box sx={{ p: 2, borderBottom: 1, borderColor: "divider", display: "flex", alignItems: "center", gap: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0, "& img": { maxWidth: "100%" } }}>
              <LibertyaLogo width={185} />
            </Box>
            <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5 }}>
              <Button variant="outlined" size="small" onClick={() => setLogoutConfirmOpen(true)}>
                Salir
              </Button>
              <ThemeModeToggle />
            </Box>
            <Tooltip title="Ocultar barra lateral">
              <IconButton size="small" onClick={() => setSidebarOpen(false)}
                sx={{ display: { xs: "inline-flex", md: "none" } }}>
                <MenuOpenIcon />
              </IconButton>
            </Tooltip>
          </Box>

          {/* CONTEXTO DE SESIÓN */}
          <Box sx={{ px: 2, py: 1.5, borderBottom: 1, borderColor: "divider" }}>
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", columnGap: 0.75, px: 1, py: 0.75, borderRadius: 1, backgroundColor: "action.hover" }}>
              {[
                { label: "Usuario", name: getUsername() ?? "" },
                ...(sessionContext ? [
                  { label: "Compañía", name: sessionContext.clientName },
                  { label: "Organización", name: sessionContext.orgName },
                ] : []),
              ].map(({ label, name }) => (
                <Box key={label} sx={{ minWidth: 0 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", fontSize: "0.7rem", lineHeight: 1.4 }}>
                    {label}
                  </Typography>
                  <Tooltip title={name}>
                    <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                      {name}
                    </Typography>
                  </Tooltip>
                </Box>
              ))}
            </Box>
          </Box>


          {/* SELECTORES */}
          <Box
            sx={{
              padding: 2,
              borderBottom: 1,
              borderColor: "divider",
            }}
          >
            <RoleSelector
              value={roleId}
              onChange={handleRoleChange}
            />

            {roleId !== "" && (
              <Box sx={{ marginTop: 1.5 }}>
                <MenuSelector
                  key={roleId}
                  value={menuOption}
                  onChange={(option) => {
                    if (option === null) {
                      handleCloseWindow();
                      return;
                    }

                    leaveZoom();
                    setWindowLoadError(null);
                    setMenuOption(option);
                    setWindowSchema(null);
                    setActiveTab(0);
                    setCurrentRecords({});
                    setCurrentPages({});

                    if (option.type === "window") {
                      setMenuProcessId(null);
                      setWindowId(option.target_id);
                    } else if (option.type === "process" || option.type === "report") {
                      setMenuProcessMode(option.type);
                      setWindowId("");
                      setMenuProcessId(option.target_id);
                    } else if (option.type === "form") {
                      setMenuProcessId(null);
                      setWindowId("");
                    }
                  }}
                />
              </Box>
            )}
          </Box>


          {/* ÁRBOL DE PESTAÑAS */}
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              padding: 1,
            }}
          >
            {windowSchema && (
              <List
                disablePadding
                dense
              >
                {windowSchema.tabs.map(
                  (
                    tab,
                    index
                  ) => {

                    const active =
                      index === activeTab;

                    const level =
                      tab.tablevel ?? 0;


                    return (
                      <ListItemButton
                        key={tab.ad_tab_id}
                        selected={active}
                        disabled={!!zoomTarget && !zoomTarget.browse && tab.ad_tab_id !== zoomTarget.tabId
                          && (zoomTarget.recordId === 0 || !isDescendantTab(tab, zoomTarget.tabId, windowSchema.tabs))}
                        onClick={() =>
                          setActiveTab(index)
                        }
                        sx={{
                          paddingLeft:
                            1.5 +
                            getTabIndent(tab),

                          paddingTop:
                            level === 0
                              ? 0.8
                              : 0.35,

                          paddingBottom:
                            level === 0
                              ? 0.8
                              : 0.35,

                          borderRadius: 1,
                          marginY: 0.15,

                          ...(
                            level === 0 &&
                            !active
                              ? {
                                  backgroundColor:
                                    "action.hover",
                                }
                              : {}
                          ),
                        }}
                      >

                        {level > 0 && (
                          <Box
                            component="span"
                            sx={{
                              marginRight: 1,
                              color: "text.secondary",
                              fontSize: "0.8rem",
                            }}
                          >
                            └─
                          </Box>
                        )}

                        <ListItemText
                          primary={tab.name}
                          slotProps={{
                            primary: {
                              sx: {
                                fontWeight:
                                  active
                                    ? 600
                                    : level === 0
                                    ? 500
                                    : 400,

                                fontSize:
                                  level === 0
                                    ? "0.95rem"
                                    : "0.9rem",
                              },
                            },
                          }}
                        />

                      </ListItemButton>
                    );
                  }
                )}
              </List>
            )}
          </Box>

        </Paper>

      )} 


      {/* WORKSPACE */}
      <Box
        sx={{
          minWidth: 0,
          minHeight: 0,
          overflow: "hidden",
          padding: 2,
          paddingTop: 2,
          position: "relative",
        }}
      >


                <Tooltip
          title={
            sidebarOpen
              ? "Ocultar barra lateral"
              : "Mostrar barra lateral"
          }
        >
          <IconButton
            size="small"
            onClick={() =>
              setSidebarOpen(
                (current) => !current
              )
            }
            sx={{
              position: "absolute",
              top: 16,
              left: 8,
              zIndex: 10,
            }}
          >
            {sidebarOpen
              ? <MenuOpenIcon />
              : <MenuIcon />}
          </IconButton>
        </Tooltip>


        {menuOption?.type === "form" && !zoomAddress ? (
          <SpecialFormWindow key={`${roleId}:${menuOption.target_id}`} form={menuOption} onClose={handleCloseWindow} />
        ) : windowSchema && selectedTab && (!zoomAddress || zoomTarget) ? (
          <DynamicTab
            key={JSON.stringify([roleId, windowSchema.ad_window_id, selectedTab.ad_tab_id, ancestorScope, zoomTarget?.recordId])}
            windowId={windowSchema.ad_window_id}
            lockedRecordId={!zoomTarget?.browse && zoomTarget?.tabId === selectedTab.ad_tab_id ? zoomTarget.recordId : undefined}
            zoomCanCreate={!zoomTarget?.browse && zoomTarget?.tabId === selectedTab.ad_tab_id && zoomTarget.canCreate === true}
            onZoomRecordCreated={handleZoomRecordCreated}
            tab={selectedTab}
            parentTab={parentTab}
            parentRecord={parentRecord}
            ancestors={ancestors}
            windowIsSOTrx={windowSchema.issotrx}
            initialPage={currentPages[selectedTab.ad_tab_id] ?? 1}
            onPageChange={handlePageChange}
            onRecordChange={handleRecordChange}
            onCloseWindow={handleCloseWindow}
          />
        ) : (
          <Box
            sx={{
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {(zoomAddress && roleId !== "" || menuOption?.type === "window" && windowId !== "") ? (
              windowLoadError ? (
                <Alert severity="error" sx={{ maxWidth: 560, mx: 2 }}>
                  <AlertTitle>{zoomAddress ? "Zoom" : menuOption?.name}</AlertTitle>
                  {windowLoadError === "No existe un modelo de ventana accesible con el perfil y contexto actuales." && (
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
                      Con su perfil y ajustes actuales, no puede acceder a esta información.
                    </Typography>
                  )}
                  {windowLoadError}
                  <Box sx={{ mt: 2, display: "flex", justifyContent: "flex-end" }}>
                    <Button color="inherit" size="small" onClick={handleCloseWindow}>Aceptar</Button>
                  </Box>
                </Alert>
              ) : (
                <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                  <CircularProgress size={24} />
                  <Typography color="text.secondary">Cargando ventana...</Typography>
                </Box>
              )
            ) : (
              <Typography color="text.secondary">
                {roleId === "" ? "Seleccionar un perfil para comenzar" : "Seleccionar una opción de menú para comenzar"}
              </Typography>
            )}
          </Box>
        )}

      </Box>

      <Dialog open={logoutConfirmOpen} onClose={() => setLogoutConfirmOpen(false)}
        aria-labelledby="logout-confirm-title" aria-describedby="logout-confirm-description">
        <DialogTitle id="logout-confirm-title">Cerrar sesión</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 1 }}>¿Está seguro de que desea cerrar sesión?</Typography>
          <DialogContentText id="logout-confirm-description">
            Se cerrará la sesión en todas las pestañas abiertas de Libertya NEXT.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button autoFocus onClick={() => setLogoutConfirmOpen(false)}>Cancelar</Button>
          <Button variant="contained" onClick={handleLogout}>Cerrar sesión</Button>
        </DialogActions>
      </Dialog>

      {menuProcessId !== null && (
        <ProcessDialog
          open
          processId={menuProcessId}
          mode={menuProcessMode}
          onClose={() => {
            setMenuProcessId(null);
            setMenuOption(null);
          }}
        />
      )}

    </Box>
  );
}


export default App;

