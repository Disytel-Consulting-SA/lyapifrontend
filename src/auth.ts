export const TOKEN_KEY = "libertya_token";
const SESSION_CONTEXT_KEY = "libertya_session_context";
export interface SessionContext {
  clientId: number;
  clientName: string;
  orgId: number;
  orgName: string;
}

export function getSessionContext(): SessionContext | null {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_CONTEXT_KEY) ?? "null");
    return value?.token === localStorage.getItem(TOKEN_KEY) ? value.context : null;
  } catch {
    return null;
  }
}

const USERNAME_KEY = "libertya_username";

const CONTEXT_TOKEN_KEY = "libertya_context_token";
const CONTEXT_BASE_KEY = "libertya_context_base";
let observedBaseToken = localStorage.getItem(TOKEN_KEY);

export function isCurrentBaseSession(): boolean {
  return observedBaseToken === localStorage.getItem(TOKEN_KEY);
}

const ROLE_ID_KEY = "libertya_role_id";
const ROLE_NAME_KEY = "libertya_role_name";

export const SESSION_EXPIRED_EVENT =
  "libertya-session-expired";


export function setSession(
  token: string,
  username: string,
  context: SessionContext
) {
  /*
   * /token devuelve el valor con "Bearer " incluido.
   *
   * La autenticación base se comparte entre todas
   * las pestañas del navegador.
   */
  clearRole();
  localStorage.setItem(USERNAME_KEY, username);
  localStorage.setItem(SESSION_CONTEXT_KEY, JSON.stringify({ token, context }));
  observedBaseToken = token;
  localStorage.setItem(TOKEN_KEY, token);
}


export function setToken(token: string) {
  /*
   * /token/context devuelve el JWT correspondiente
   * al perfil seleccionado.
   *
   * El contexto pertenece exclusivamente a esta
   * pestaña.
   */
  if (!isCurrentBaseSession() || observedBaseToken === null)
    throw new Error("La sesión base cambió");

  sessionStorage.setItem(CONTEXT_BASE_KEY, observedBaseToken);
  sessionStorage.setItem(
    CONTEXT_TOKEN_KEY,
    token
  );
}


export function getToken(): string | null {
  const baseToken =
    localStorage.getItem(TOKEN_KEY);

  /*
   * Si no existe sesión global, un eventual token
   * contextual residual no debe autenticar la pestaña.
   */
  if (baseToken === null) {
    return null;
  }

  if (sessionStorage.getItem(CONTEXT_BASE_KEY) !== baseToken) {
    clearRole();
    return baseToken;
  }

  return (
    sessionStorage.getItem(CONTEXT_TOKEN_KEY)
    ?? baseToken
  );
}


export function getUsername(): string | null {
  return localStorage.getItem(USERNAME_KEY);
}


export function setRole(
  roleId: number,
  roleName: string
) {
  sessionStorage.setItem(
    ROLE_ID_KEY,
    String(roleId)
  );

  sessionStorage.setItem(
    ROLE_NAME_KEY,
    roleName
  );
}


export function getRoleId(): number | null {
  getToken();
  if (!sessionStorage.getItem(CONTEXT_TOKEN_KEY)) return null;
  const value =
    sessionStorage.getItem(ROLE_ID_KEY);

  return value !== null
    ? Number(value)
    : null;
}


export function getRoleName(): string | null {
  getToken();
  if (!sessionStorage.getItem(CONTEXT_TOKEN_KEY)) return null;
  return sessionStorage.getItem(
    ROLE_NAME_KEY
  );
}


export function clearRole() {
  sessionStorage.removeItem(CONTEXT_BASE_KEY);
  sessionStorage.removeItem(
    CONTEXT_TOKEN_KEY
  );

  sessionStorage.removeItem(
    ROLE_ID_KEY
  );

  sessionStorage.removeItem(
    ROLE_NAME_KEY
  );
}


export function isAuthenticated(): boolean {
  return localStorage.getItem(TOKEN_KEY) !== null;
}


export function clearSession() {
  /*
   * Logout de la sesión global.
   */
  observedBaseToken = null;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USERNAME_KEY);
  localStorage.removeItem(SESSION_CONTEXT_KEY);

  /*
   * Y contexto propio de esta pestaña.
   */
  clearRole();
}


/*
 * Invalidar la sesión desde cualquier capa
 * de la aplicación.
 */
export function expireSession() {
  if (!isCurrentBaseSession()) return;
  clearSession();

  window.dispatchEvent(
    new Event(SESSION_EXPIRED_EVENT)
  );
}