import { getRecordIdentity } from "../utils/recordIdentity";
import type { RecordIdentity, AncestorIdentities } from "../utils/recordIdentity";
import type {
  MenuOption,
  WindowOption,
  WindowSchema,
  WindowSchemaTab,
  WindowSchemaField,
} from "../types/metadata";
import type { ProcessExecuteRequest, ProcessExecuteResponse, ProcessSchema, ProcessState, ProcessStateRequest } from "../types/process";

import {
  expireSession,
  getToken,
  isCurrentBaseSession,
} from "../auth";


const BASE_URL = "/api";


export interface LookupValue {
  value: string;
  name: string;
  isactive: boolean;
}


export interface LoginOrganizationOption {
  ad_org_id: number;
  name: string;
}

export interface LoginCompanyOption {
  ad_client_id: number;
  name: string;
  organizations: LoginOrganizationOption[];
}

export async function getLoginOptions(username: string, password: string): Promise<LoginCompanyOption[]> {
  const response = await fetch(`${BASE_URL}/token/options`, {
    method: "POST",
    headers: { username, password },
  });
  if (response.status === 403)
    throw new Error("Usuario, contraseña o contextos autorizados inválidos");
  if (!response.ok)
    throw new Error(`Error recuperando contextos: ${response.status}`);
  return response.json();
}

export interface LoginParams {
  username: string;
  password: string;
  clientId: number;
  orgId: number;
}


export interface RoleOption {
  ad_role_id: number;
  name: string;
}

export interface RecordResult {
  record: Record<string, unknown> | null;
  totalCount: number;
}

export interface RecordSearchResult {
  records: Record<string, unknown>[];
  totalCount: number;
}


export interface TabRecordQuery {
  parent_values?: Record<string, string>;
  filter?: string;
  fields?: string;
  sort?: string;
  limit?: number;
  page?: number;
  include_total?: boolean;
  include_binary_sizes?: boolean;
}

export interface TabRecordResult {
  records: Record<string, unknown>[];
  totalCount: number;
}

export interface WindowRecordFieldState {
  ad_field_id: number;
  columnname: string;
  displayed: boolean;
  readonly: boolean;
}

export interface WindowRecordState {
  values: Record<string, string>;
  fields: WindowRecordFieldState[];
}

export interface WindowRecordStateRequest {
  values?: Record<string, string>;
  parent_values?: Record<string, string>;
  changed_columns?: string[];
  inserting?: boolean;
}

export interface WindowCalloutRequest {
  ad_field_id: number;
  value: unknown;
  values: Record<string, unknown>;
  inserting: boolean;
  record_ids?: string[];
  ancestors?: AncestorIdentities;
}

export interface WindowCalloutResponse {
  changes: Record<string, unknown>;
  message: string | null;
}

export class CalloutValidationError extends Error {}

export interface Location {
  c_location_id: number;

  address1?: string;
  address2?: string;
  address3?: string;
  address4?: string;

  plaza?: string;
  city?: string;
  postal?: string;
  postal_add?: string;

  c_city_id?: number;
  c_region_id?: number;
  c_country_id: number;

  referencedvalues?: Array<{
    key: string;
    value: string;
  }>;
}


export interface DocumentAction {
  value: string;
  name: string;
  description?: string;
}

export interface DocumentActions {
  docStatus: string;
  defaultAction?: string | null;
  actions: DocumentAction[];
}

/**
 * Obtiene un JWT de Libertya REST API.
 *
 * POST /token
 *
 * El backend espera las credenciales mediante headers:
 *
 * username
 * password
 * clientid
 * orgid
 * expirationminutes
 * contextselectionrequired
 */
export async function login(
  params: LoginParams
): Promise<string> {

  const TOKEN_EXP_MINUTES =
    import.meta.env
      .VITE_LIBERTYA_TOKEN_EXP_MINUTES
    ?? "30";


  /*
   * IMPORTANTE:
   *
   * El login NO utiliza authenticatedFetch().
   *
   * Un HTTP 403 en /token significa que las
   * credenciales suministradas no son válidas.
   *
   * En cambio, un HTTP 403 en un request ya
   * autenticado indica que el JWT dejó de ser válido.
   */
  const response = await fetch(
    `${BASE_URL}/token`,
    {
      method: "POST",

      headers: {
        username:
          params.username,

        password:
          params.password,

        clientid:
          String(params.clientId),

        orgid:
          String(params.orgId),

        contextselectionrequired: "true",

        expirationminutes:
          TOKEN_EXP_MINUTES,
      },
    }
  );


  if (response.status === 403) {

    throw new Error(
      "Usuario, contraseña, compañía u organización inválidos"
    );
  }


  if (!response.ok) {

    throw new Error(
      `Error de autenticación: ${response.status}`
    );
  }


  return response.text();
}



/**
 * Recupera los perfiles disponibles para el usuario autenticado.
 */
export async function getRoleOptions(): Promise<RoleOption[]> {
  const response = await authenticatedFetch(
    `${BASE_URL}/v1.0/roleoptions`
  );

  if (!response.ok) {
    throw new Error(
      `Error recuperando perfiles: ${response.status}`
    );
  }

  return response.json();
}

/**
 * Selecciona un perfil y obtiene un nuevo JWT contextual.
 *
 * El backend conserva username, clientID y orgID desde el JWT actual
 * y agrega el roleID solicitado luego de validarlo.
 */
export async function selectRole(roleId: number): Promise<string> {
  const response = await authenticatedFetch(
    `${BASE_URL}/token/context`,
    {
      method: "POST",
      headers: {
        roleid: String(roleId),
      },
    }
  );

  if (!response.ok) {
    throw new Error(
      `Error seleccionando perfil: ${response.status}`
    );
  }

  return response.text();
}



/**
 * Ejecuta un request autenticado contra
 * Libertya REST API.
 *
 * Centraliza:
 *
 * - obtención del JWT
 * - header Authorization
 * - detección de sesión inválida
 *
 * JWTAuthorizationFilter devuelve HTTP 403
 * cuando el JWT está vencido, malformado
 * o dejó de ser válido.
 */
async function authenticatedFetch(
  url: string,
  options: RequestInit = {},
  expireOnForbidden = true
): Promise<Response> {

  if (!isCurrentBaseSession())
    throw new Error("La sesión base cambió");

  const token =
    getToken();


  /*
   * Si desapareció el token del almacenamiento,
   * la aplicación ya no tiene una sesión válida.
   */
  if (!token) {

    expireSession();

    throw new Error(
      "No existe una sesión autenticada"
    );
  }


  /*
   * Crear una instancia de Headers permite
   * conservar cualquier header adicional que
   * el caller pueda necesitar en el futuro.
   */
  const headers =
    new Headers(
      options.headers
    );


  /*
   * IMPORTANTE:
   *
   * /token devuelve:
   *
   * Bearer eyJ...
   *
   * por lo tanto NO debemos volver a agregar
   * el prefijo Bearer.
   */
  headers.set(
    "Authorization",
    token
  );


  const response =
    await fetch(
      url,
      {
        ...options,
        headers,
      }
    );


  /*
   * JWTAuthorizationFilter del backend responde
   * HTTP 403 ante un JWT vencido o inválido.
   *
   * Invalidamos la sesión local y notificamos
   * a App mediante SESSION_EXPIRED_EVENT.
   */
  if (!isCurrentBaseSession() || getToken() !== token)
    throw new Error("El contexto de la petición cambió");

  if (response.status === 401 || (response.status === 403 &&
    (expireOnForbidden || response.headers.get("X-Libertya-Session-Invalid") === "true"))) {

    expireSession();
  }


  return response;
}


/** Recupera las entradas de menu disponibles para el perfil actual. */
export async function getMenuOptions(): Promise<MenuOption[]> {
  const response = await authenticatedFetch(`${BASE_URL}/v1.0/menu/options`);
  if (!response.ok) throw new Error(`Error recuperando menu: ${response.status}`);
  return response.json();
}

/**
 * Recupera la lista de ventanas para el selector.
 */
export async function getWindows():
  Promise<WindowOption[]> {

  const response =
    await authenticatedFetch(
      `${BASE_URL}/v1.0/windows/options`
    );


  if (!response.ok) {

    throw new Error(
      `Error recuperando ventanas: ${response.status}`
    );
  }


  return response.json();
}


/**
 * Recupera toda la definición de metadata de una ventana
 * en una única llamada.
 */
export async function getWindowSchema(
  windowId: number
): Promise<WindowSchema> {

  const response =
    await authenticatedFetch(
      `${BASE_URL}/v1.0/windows/${windowId}/schema`
    );


  if (!response.ok) {

    throw new Error(
      `Error recuperando schema de ventana ${windowId}: ${response.status}`
    );
  }


  return response.json();
}


/** Una dirección de Zoom identifica inequívocamente ventana, pestaña y registro. */
export interface ZoomAddress {
  windowId: number;
  tabId: number;
  recordId: number;
  browse?: boolean;
}

export interface ZoomTarget extends ZoomAddress {
  ancestors: AncestorIdentities;
  canCreate?: boolean;
}

export async function resolveZoom(address: ZoomAddress, columnId?: number): Promise<ZoomTarget> {
  if (![address.windowId, address.tabId, ...(columnId === undefined ? [] : [columnId])]
    .every(id => Number.isInteger(id) && id > 0 && id <= 2147483647)
    || !Number.isInteger(address.recordId) || address.recordId < 0 || address.recordId > 2147483647)
    throw new Error("Identificadores de Zoom inválidos");
  const params = new URLSearchParams({
    tabId: String(address.tabId),
    recordId: String(address.recordId),
  });
  if (columnId !== undefined) params.set("columnId", String(columnId));
  if (address.browse) params.set("browse", "true");
  const response = await authenticatedFetch(
    `${BASE_URL}/v1.0/windows/${address.windowId}/zoom?${params}`, {}, false
  );
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new Error(detail?.message ?? `No se pudo realizar Zoom (${response.status})`);
  }
  return response.json();
}

export async function resolveTableZoom(tableName: string, recordId: number, sales: boolean): Promise<ZoomTarget> {
  if (!/^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(tableName) || !Number.isInteger(recordId) || recordId < 0 || recordId > 2147483647)
    throw new Error("Referencia de Zoom inválida");
  const params = new URLSearchParams({ recordId: String(recordId), isSOTrx: String(sales) });
  const response = await authenticatedFetch(`${BASE_URL}/v1.0/tables/${encodeURIComponent(tableName)}/zoom?${params}`, {}, false);
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new Error(detail?.message ?? `No se pudo realizar Zoom (${response.status})`);
  }
  return response.json();
}

/**
 * Construye el estado inicial efectivo de un nuevo registro
 * para una pestaña dinámica.
 *
 * El backend resuelve DefaultValue, DisplayLogic,
 * ReadOnlyLogic y permisos efectivos.
 */
export async function getNewRecordState(
  tabId: number,
  request: WindowRecordStateRequest = {}
): Promise<WindowRecordState> {

  const response = await authenticatedFetch(
    `${BASE_URL}/v1.0/tabs/${tabId}/new-record`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request),
    }
  );

  if (!response.ok) {
    throw new Error(
      `Error construyendo estado inicial para pestaña ${tabId}: ${response.status}`
    );
  }

  return response.json();
}


/**
 * Reevalúa el estado efectivo de un registro dinámico.
 *
 * El backend resuelve DisplayLogic, ReadOnlyLogic
 * y permisos efectivos utilizando los valores actuales.
 */
export async function evaluateRecordState(
  tabId: number,
  request: WindowRecordStateRequest
): Promise<WindowRecordState> {

  const response = await authenticatedFetch(
    `${BASE_URL}/v1.0/tabs/${tabId}/evaluate`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request),
    }
  );

  if (!response.ok) {
    throw new Error(
      `Error reevaluando estado para pestaña ${tabId}: ${response.status}`
    );
  }

  return response.json();
}

export async function executeTabFieldCallout(
  tabId: number,
  request: WindowCalloutRequest
): Promise<WindowCalloutResponse> {
  const response = await authenticatedFetch(
    `${BASE_URL}/v1.0/tabs/${tabId}/callout`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request),
    },
    false
  );

  if (!response.ok) {
    if (response.status === 400) {
      const error = await response.json().catch(() => null) as Partial<WindowCalloutResponse> | null;
      throw new CalloutValidationError(error?.message ?? "Los datos del callout no son válidos");
    }
    throw new Error(
      `Error ejecutando callout para pestaña ${tabId}: ${response.status}`
    );
  }

  return response.json();
}


/**
 * Recupera un registro utilizando directamente
 * WindowSchemaTab.data_endpoint.
 */
export async function getRecord(
  dataEndpoint: string,
  page: number,
  filter?: string
): Promise<RecordResult> {

  const params = new URLSearchParams();

  params.set("limit", "1");
  params.set("page", String(page));
  params.set("includeTotal", "true");

  if (filter) {
    params.set("filter", filter);
  }

  const response = await authenticatedFetch(
    `${BASE_URL}${dataEndpoint}?${params.toString()}`
  );

  if (!response.ok) {
    throw new Error(
      `Error recuperando datos desde ${dataEndpoint}: ${response.status}`
    );
  }

  const records = await response.json();

  const totalCountHeader = response.headers.get("X-Total-Count");
  const totalCount = totalCountHeader !== null
    ? Number(totalCountHeader)
    : 0;

  return {
    record: records.length > 0 ? records[0] : null,
    totalCount,
  };
}



/**
 * Recupera múltiples registros aplicando un filtro.
 *
 * Se utiliza para búsquedas dentro de ventanas dinámicas.
 */
export async function searchRecords(
  dataEndpoint: string,
  filter: string,
  limit = 50,
  page = 1,
  sort?: string
): Promise<RecordSearchResult> {

  const params = new URLSearchParams();

  params.set("limit", String(limit));
  params.set("page", String(page));
  params.set("includeTotal", "true");

  if (filter.trim() !== "") {
    params.set("filter", filter);
  }

  if (
    sort !== undefined &&
    sort.trim() !== ""
  ) {
    params.set(
      "sort",
      sort.trim()
    );
  }

  const response = await authenticatedFetch(
    `${BASE_URL}${dataEndpoint}?${params.toString()}`
  );

  if (!response.ok) {
    throw new Error(
      `Error buscando registros en ${dataEndpoint}: ${response.status}`
    );
  }

  const records = await response.json();

  const totalCountHeader =
    response.headers.get("X-Total-Count");

  const totalCount =
    totalCountHeader !== null
      ? Number(totalCountHeader)
      : records.length;

  return {
    records,
    totalCount,
  };
}



/**
 * Recupera registros respetando la semántica efectiva de una AD_Tab:
 * WhereClause, contexto, relación padre/detalle, permisos y OrderByClause.
 */
export async function getTabRecords(
  tabId: number,
  query: TabRecordQuery = {}
): Promise<TabRecordResult> {

  const response = await authenticatedFetch(
    `${BASE_URL}/v1.0/tabs/${tabId}/records`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(query),
    }, false
  );

  if (!response.ok) {
    const detail = await response.text();

    throw new Error(
      detail
        ? `Error recuperando registros de pestaña ${tabId}: ${detail}`
        : `Error recuperando registros de pestaña ${tabId}: ${response.status}`
    );
  }

  const records = await response.json();

  const totalCountHeader = response.headers.get("X-Total-Count");
  const totalCount = totalCountHeader !== null
    ? Number(totalCountHeader)
    : records.length;

  return {
    records,
    totalCount,
  };
}


/**
 * Recupera un registro por su clave primaria.
 *
 * Soporta claves simples y compuestas, respetando
 * el orden definido por WindowSchemaTab.pk_columns.
 */
export async function getRecordByKey(
  dataEndpoint: string,
  recordIds: Array<string | number>
): Promise<Record<string, unknown> | null> {
  const recordPath = recordIds.map((id) => encodeURIComponent(String(id))).join("/");

  const response = await authenticatedFetch(
    `${BASE_URL}${dataEndpoint}/${recordPath}`
  );

  if (response.status === 404)
    return null;

  if (!response.ok) {
    throw new Error(
      `Error recuperando registro desde ${dataEndpoint}: ${response.status}`
    );
  }

  const body = await response.json();

  /*
   * Algunos endpoints de documentos devuelven el registro
   * envuelto en { header: {...} }. DynamicTab necesita siempre
   * el objeto que contiene directamente las columnas.
   */
  if (
    body &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    "header" in body &&
    body.header &&
    typeof body.header === "object" &&
    !Array.isArray(body.header)
  ) {
    return body.header as Record<string, unknown>;
  }

  return body as Record<string, unknown>;
}



export async function getLocation(
  endpoint: string,
  locationId: string | number
): Promise<Location | null> {

  const response =
    await authenticatedFetch(
      `${BASE_URL}${endpoint}/${encodeURIComponent(
        String(locationId)
      )}`
    );

  if (response.status === 404)
    return null;

  if (!response.ok) {
    throw new Error(
      `Error recuperando localización desde ${endpoint}: ${response.status}`
    );
  }

  return response.json();
}


export interface LocationUpdate {
  address1?: string;
  address2?: string;
  address3?: string;
  address4?: string;
  plaza?: string;
  city?: string;
  postal?: string;
  c_region_id?: number;
  c_country_id?: number;
}


export async function updateLocation(
  endpoint: string,
  locationId: string | number,
  location: LocationUpdate
): Promise<void> {

  const response =
    await authenticatedFetch(
      `${BASE_URL}${endpoint}/${encodeURIComponent(
        String(locationId)
      )}`,
      {
        method: "PUT",

        headers: {
          "Content-Type":
            "application/json",
        },

        body: JSON.stringify(
          location
        ),
      }
    );


  if (!response.ok) {

    const detail =
      await response.text();

    throw new Error(
      detail
        ? `Error actualizando localización: ${detail}`
        : `Error actualizando localización: ${response.status}`
    );
  }
}



export async function createLocation(
  endpoint: string,
  location: LocationUpdate
): Promise<string> {

  const response =
    await authenticatedFetch(
      `${BASE_URL}${endpoint}`,
      {
        method: "POST",

        headers: {
          "Content-Type":
            "application/json",
        },

        body: JSON.stringify(
          location
        ),
      }
    );


  if (!response.ok) {

    const detail =
      await response.text();

    throw new Error(
      detail
        ? `Error creando localización: ${detail}`
        : `Error creando localización: ${response.status}`
    );
  }


  /*
   * El endpoint de creación de Libertya
   * retorna como String el ID generado.
   */
  const createdId =
    await response.text();

  return createdId.replace(
    /^"|"$/g,
    ""
  );
}



/**
 * Recupera opciones de un lookup.
 */
export async function getLookupValues(
  endpoint: string,
  limit = 50,
  page = 1,
  search?: string,
  value?: string,
  contextValues?: Record<string, string>
): Promise<LookupValue[]> {

  const params =
    new URLSearchParams();


  params.set(
    "limit",
    String(limit)
  );

  params.set(
    "page",
    String(page)
  );


  if (
    search !== undefined &&
    search.trim() !== ""
  ) {

    params.set(
      "search",
      search.trim()
    );
  }


  if (
    value !== undefined &&
    value.trim() !== ""
  ) {

    params.set(
      "value",
      value.trim()
    );
  }

  if (
    contextValues !== undefined &&
    Object.keys(contextValues).length > 0
  ) {
    params.set(
      "context",
      JSON.stringify(contextValues)
    );
  }

  const response =
    await authenticatedFetch(
      `${BASE_URL}${endpoint}?${params.toString()}`
    );


  if (!response.ok) {

    throw new Error(
      `Error recuperando lookup desde ${endpoint}: ${response.status}`
    );
  }


  return response.json();
}

/** Metadata semántica del selector de cuentas contables, resuelta en el backend. */
export interface AccountDialogSchema {
  can_create?: boolean;
  schema_id: number;
  name: string;
  dimensions: WindowSchemaField[];
  text_fields: WindowSchemaField[];
  context_values: Record<string, string>;
  search_filter: string;
  current_record?: Record<string, unknown> | null;
}

export async function resolveAccountCombination(
  endpoint: string, schemaId: number, dimensions: Record<string, string>, alias?: string
): Promise<Record<string, unknown>> {
  const response = await authenticatedFetch(`${BASE_URL}${endpoint}/resolve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ schema_id: schemaId, dimensions, alias }),
  }, false);
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new Error(detail?.message ?? `Error resolviendo combinación: ${response.status}`);
  }
  return response.json();
}

export async function getAccountDialogSchema(
  endpoint: string,
  combinationId: string,
  contextValues: Record<string, string>
): Promise<AccountDialogSchema> {
  const params = new URLSearchParams();
  const schemaId = Object.entries(contextValues)
    .find(([key]) => key.toLowerCase() === "c_acctschema_id")?.[1];
  if (schemaId && Number(schemaId) > 0) params.set("schemaId", schemaId);
  if (combinationId && Number(combinationId) > 0) params.set("combinationId", combinationId);

  const response = await authenticatedFetch(
    `${BASE_URL}${endpoint}/schema?${params.toString()}`,
    {},
    false
  );
  if (!response.ok) {
    let message = `Error recuperando el selector contable: ${response.status}`;
    try {
      const detail = await response.json();
      if (typeof detail?.message === "string") message = detail.message;
    } catch { /* Se conserva el mensaje HTTP. */ }
    throw new Error(message);
  }
  return response.json();
}

/**
 * Crea un nuevo registro utilizando el endpoint de creación resuelto por la pestaña dinámica.
 *
 * El backend devuelve como body el identificador del registro creado.
 */
export async function createRecord(
  dataEndpoint: string,
  record: Record<string, unknown>
): Promise<string> {

  const response =
    await authenticatedFetch(
      `${BASE_URL}${dataEndpoint}`,
      {
        method: "POST",

        headers: {
          "Content-Type":
            "application/json",
        },

        body: JSON.stringify(
          record
        ),
      }
    );


  if (!response.ok) {

    /*
     * Intentamos conservar el mensaje devuelto
     * por el backend, dado que normalmente será
     * mucho más útil que únicamente el status HTTP.
     */
    const detail =
      await response.text();


    throw new Error(
      detail
        ? `Error creando registro: ${detail}`
        : `Error creando registro: ${response.status}`
    );
  }


  /*
   * Los endpoints de alta retornan el ID como String.
   * Dependiendo de la serialización puede llegar como 123
   * o como "123"; normalizamos ambas variantes antes de
   * utilizarlo para recuperar el registro creado.
   */
  const createdId =
    await response.text();

  return createdId.replace(
    /^"|"$/g,
    ""
  );
}


/**
 * Actualiza un registro existente utilizando directamente
 * WindowSchemaTab.data_endpoint.
 */
export async function updateRecord(
  dataEndpoint: string,
  recordIds: Array<string | number>,
  record: Record<string, unknown>
): Promise<string> {
  const recordPath = recordIds.map((id) => encodeURIComponent(String(id))).join("/");

  const response = await authenticatedFetch(
    `${BASE_URL}${dataEndpoint}/${recordPath}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
    }
  );

  if (!response.ok) {
    const detail = await response.text();

    throw new Error(
      detail
        ? `Error actualizando registro: ${detail}`
        : `Error actualizando registro: ${response.status}`
    );
  }

  return response.text();
}


/**
 * Elimina un registro existente utilizando directamente
 * WindowSchemaTab.data_endpoint.
 *
 * Soporta claves simples y compuestas, respetando
 * el orden definido por WindowSchemaTab.pk_columns.
 */
export async function deleteRecord(
  dataEndpoint: string,
  recordIds: Array<string | number>
): Promise<string> {
  const recordPath = recordIds.map((id) => encodeURIComponent(String(id))).join("/");

  const response = await authenticatedFetch(
    `${BASE_URL}${dataEndpoint}/${recordPath}`,
    {
      method: "DELETE",
    }
  );

  if (!response.ok) {
    const detail = await response.text();

    throw new Error(
      detail
        ? `Error eliminando registro: ${detail}`
        : `Error eliminando registro: ${response.status}`
    );
  }

  return response.text();
}



/**
 * Recupera las acciones actualmente disponibles para un documento.
 *
 * El backend resuelve las acciones válidas según el estado actual
 * del documento, personalizaciones, plugins, workflow y permisos.
 */
export async function getDocumentActions(
  tableName: string,
  recordId: string | number
): Promise<DocumentActions> {
  const response = await authenticatedFetch(
    `${BASE_URL}/v1.0/generic/${encodeURIComponent(tableName)}/${encodeURIComponent(String(recordId))}/process/actions`
  );

  if (!response.ok) {
    const detail = await response.text();

    throw new Error(
      detail
        ? `Error recuperando acciones del documento: ${detail}`
        : `Error recuperando acciones del documento: ${response.status}`
    );
  }

  return response.json();
}


/**
 * Ejecuta una acción sobre un documento.
 */
export async function processDocument(
  tableName: string,
  recordId: string | number,
  action: string
): Promise<string> {
  const params = new URLSearchParams();
  params.set("action", action);

  const response = await authenticatedFetch(
    `${BASE_URL}/v1.0/generic/${encodeURIComponent(tableName)}/${encodeURIComponent(String(recordId))}/process?${params.toString()}`,
    {
      method: "PUT",
    }
  );

  if (!response.ok) {
    const detail = await response.text();

    throw new Error(
      detail
        ? `Error procesando documento: ${detail}`
        : `Error procesando documento: ${response.status}`
    );
  }

  return response.text();
}

/**
 * Recupera la metadata declarativa de los parametros de un proceso.
 */
export async function getProcessSchema(processId: number): Promise<ProcessSchema> {
  const response = await authenticatedFetch(`${BASE_URL}/v1.0/processes/${processId}/schema`);
  if (!response.ok) throw new Error(`Error recuperando schema del proceso ${processId}: ${response.status}`);
  return response.json();
}

/**
 * Construye o reevalua el estado efectivo de los parametros de un proceso.
 */
export async function evaluateProcessState(processId: number, request: ProcessStateRequest): Promise<ProcessState> {
  const response = await authenticatedFetch(`${BASE_URL}/v1.0/processes/${processId}/state`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail ? `Error evaluando proceso: ${detail}` : `Error evaluando proceso ${processId}: ${response.status}`);
  }
  return response.json();
}


/**
 * Ejecuta un proceso mediante el pipeline canonico de Libertya CORE.
 */
export async function executeProcess(processId: number, request: ProcessExecuteRequest): Promise<ProcessExecuteResponse> {
  const response = await authenticatedFetch(`${BASE_URL}/v1.0/processes/${processId}/execute`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    /*
     * La API devuelve ProcessExecuteResponse también para errores de
     * ejecución controlados. El detalle técnico queda exclusivamente
     * en el log del backend.
     */
    try {
      const detail = await response.json() as ProcessExecuteResponse;
      if (detail.summary) throw new Error(detail.summary);
    } catch (error) {
      if (error instanceof Error && error.message) throw error;
    }

    throw new Error("No fue posible ejecutar el proceso.");
  }
  return response.json();
}


/** Ejecuta un informe nativo o Jasper y devuelve el PDF para visualizarlo. */
export async function generateProcessReport(processId: number, request: ProcessExecuteRequest): Promise<Blob> {
  // Un 403 de permisos del informe no debe invalidar el JWT contextual.
  const response = await authenticatedFetch(`${BASE_URL}/v1.0/processes/${processId}/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/pdf" },
    body: JSON.stringify(request),
  }, false);
  if (!response.ok) {
    const detail = (await response.text()).trim();
    const message = response.status === 403 ? "No tiene permisos para ejecutar este informe."
      : response.status === 400 ? "Los parámetros del informe no son válidos."
      : response.status === 404 ? "El informe no existe o no está disponible."
      : "No se pudo generar el informe.";
    throw new Error(`${message} (HTTP ${response.status})${detail ? `: ${detail.slice(0, 400)}` : ""}`);
  }
  const pdf = await response.blob();
  if (!pdf.size || !pdf.type.toLowerCase().includes("pdf")) {
    throw new Error("El servidor no devolvió un documento PDF válido.");
  }
  return pdf;
}


/** Solicitudes JSON de identidad, sin intentar interpretar respuestas 204. */
async function identityRequest(endpoint: string, method: "POST" | "PUT" | "DELETE",
  body: unknown, operation: string, allowNotFound = false): Promise<Response> {
  const response = await authenticatedFetch(`${BASE_URL}${endpoint}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }, false);
  if (!response.ok && !(allowNotFound && response.status === 404)) {
    const detail = await response.text();
    throw new Error(`Error ${operation}: ${detail || response.status}`);
  }
  return response;
}

export async function getRecordByIdentity(endpoint: string, identity: RecordIdentity):
  Promise<Record<string, unknown> | null> {
  const response = await identityRequest(endpoint + "/lookup", "POST", identity, "recuperando registro", true);
  return response.status === 404 ? null : response.json();
}

function contextualEndpoint(tab: WindowSchemaTab, method: "POST" | "PUT" | "DELETE"): string {
  const endpoint = tab.crud_endpoints?.[method];
  if (!endpoint)
    throw new Error("La pestaña no admite esta operación");
  return endpoint;
}

/** Contrato histórico: contexto plano, exclusivamente identificadores numéricos positivos. */
function legacyParentValues(ancestors: AncestorIdentities): Record<string, string> {
  const entries: Array<[string, string]> = [];
  const seen = new Set<string>();
  for (const identity of Object.values(ancestors)) {
    const columns = Object.entries(identity);
    if (columns.length !== 1)
      throw new Error("El endpoint histórico requiere ancestros de clave simple");
    const [column, value] = columns[0];
    const raw = String(value);
    if (!/^[0-9]{1,10}$/.test(raw) || Number(raw) <= 0 || Number(raw) > 2147483647 || seen.has(column.toLowerCase()))
      throw new Error("Contexto ancestral incompatible con el endpoint histórico");
    seen.add(column.toLowerCase());
    entries.push([column, raw]);
  }
  return Object.fromEntries(entries);
}

function legacyRecordPath(endpoint: string, tab: WindowSchemaTab, identity: RecordIdentity): string {
  const normalized = getRecordIdentity(tab, identity);
  const keys = tab.pk_columns ?? [];
  if (!normalized || keys.length !== 1 || Object.keys(identity).length !== 1)
    throw new Error("El endpoint histórico requiere una identidad simple");
  const id = String(normalized[keys[0]]);
  if (!/^[0-9]{1,10}$/.test(id) || Number(id) <= 0 || Number(id) > 2147483647)
    throw new Error("Identificador numérico inválido");
  return endpoint.replace("{recordId}", encodeURIComponent(id));
}

function isSpecificRootEndpoint(tab: WindowSchemaTab, ancestors: AncestorIdentities,
  endpoint: string, method: "POST" | "PUT" | "DELETE"): boolean {
  if (tab.tablevel !== 0 || Object.keys(ancestors).length !== 0 || (tab.pk_columns?.length ?? 0) !== 1)
    return false;
  if (tab.pk_columns?.[0].toLowerCase() !== tab.tablename.toLowerCase() + "_id")
    return false;
  if (!endpoint.startsWith("/v1.0/") || /^\/v1\.0\/(generic|genericidentity|windowrecords|windowidentity)\//i.test(endpoint))
    return false;
  return method === "POST"
    ? endpoint === tab.create_endpoint || endpoint === tab.data_endpoint
    : endpoint === tab.data_endpoint + "/{id}";
}

export async function createContextualRecord(tab: WindowSchemaTab, ancestors: AncestorIdentities,
  values: Record<string, unknown>): Promise<RecordIdentity> {
  const endpoint = contextualEndpoint(tab, "POST");
  let identity: RecordIdentity | null;
  if (endpoint === `/v1.0/windowidentity/${tab.ad_tab_id}/records`) {
    const response = await identityRequest(endpoint, "POST", { ancestors, values }, "creando registro");
    identity = getRecordIdentity(tab, await response.json());
  } else if (endpoint === `/v1.0/windowrecords/${tab.ad_tab_id}/records`) {
    const response = await identityRequest(endpoint, "POST", { parentValues: legacyParentValues(ancestors), values }, "creando registro");
    const id = (await response.text()).replace(/^"|"$/g, "");
    const keys = tab.pk_columns ?? [];
    identity = keys.length === 1 && /^[0-9]{1,10}$/.test(id) && Number(id) > 0 && Number(id) <= 2147483647
      ? getRecordIdentity(tab, { [keys[0]]: Number(id) }) : null;
  } else if (isSpecificRootEndpoint(tab, ancestors, endpoint, "POST")) {
    const id = await createRecord(endpoint, values);
    const keys = tab.pk_columns ?? [];
    identity = /^[0-9]{1,10}$/.test(id) && Number(id) > 0 && Number(id) <= 2147483647
      ? getRecordIdentity(tab, { [keys[0]]: Number(id) }) : null;
  } else {
    throw new Error("Contrato contextual de alta no reconocido");
  }
  if (!identity)
    throw new Error("El backend no devolvió una identidad completa para el registro creado");
  return identity;
}

export async function updateContextualRecord(tab: WindowSchemaTab, ancestors: AncestorIdentities,
  identity: RecordIdentity, values: Record<string, unknown>): Promise<void> {
  const endpoint = contextualEndpoint(tab, "PUT");
  if (endpoint === `/v1.0/windowidentity/${tab.ad_tab_id}/record`)
    await identityRequest(endpoint, "PUT", { ancestors, identity, values }, "actualizando registro");
  else if (endpoint === `/v1.0/windowrecords/${tab.ad_tab_id}/records/{recordId}`)
    await identityRequest(legacyRecordPath(endpoint, tab, identity), "PUT",
      { parentValues: legacyParentValues(ancestors), values }, "actualizando registro");
  else if (isSpecificRootEndpoint(tab, ancestors, endpoint, "PUT"))
    await updateRecord(tab.data_endpoint!, [legacyRecordPath("{recordId}", tab, identity)], values);
  else
    throw new Error("Contrato contextual de modificación no reconocido");
}

export async function deleteContextualRecord(tab: WindowSchemaTab, ancestors: AncestorIdentities,
  identity: RecordIdentity): Promise<void> {
  const endpoint = contextualEndpoint(tab, "DELETE");
  if (endpoint === `/v1.0/windowidentity/${tab.ad_tab_id}/record`)
    await identityRequest(endpoint, "DELETE", { ancestors, identity }, "eliminando registro");
  else if (endpoint === `/v1.0/windowrecords/${tab.ad_tab_id}/records/{recordId}`)
    await identityRequest(legacyRecordPath(endpoint, tab, identity), "DELETE",
      legacyParentValues(ancestors), "eliminando registro");
  else if (isSpecificRootEndpoint(tab, ancestors, endpoint, "DELETE"))
    await deleteRecord(tab.data_endpoint!, [legacyRecordPath("{recordId}", tab, identity)]);
  else
    throw new Error("Contrato contextual de eliminación no reconocido");
}


export interface AttachmentEntry { index: number; name: string; remote: boolean }
export interface AttachmentList {
  attachment_id: number | null; version: string | null; text: string | null;
  entries: AttachmentEntry[]; can_write: boolean; local_enabled: boolean; remote_enabled: boolean;
  local_max_bytes: number; remote_max_bytes: number;
}
export interface PendingAttachment { file: File; remote: boolean }

async function attachmentResponse(response: Response): Promise<Response> {
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message ?? `Error de adjuntos: ${response.status}`);
  }
  return response;
}
export async function getAttachments(tableId: number, recordId: number): Promise<AttachmentList> {
  return (await attachmentResponse(await authenticatedFetch(`${BASE_URL}/v1.0/attachments/${tableId}/${recordId}`, {}, false))).json();
}
export async function getAttachmentContent(id: number, index: number, version: string): Promise<Blob> {
  return (await attachmentResponse(await authenticatedFetch(`${BASE_URL}/v1.0/attachments/${id}/entries/${index}?version=${encodeURIComponent(version)}`, {}, false))).blob();
}
export async function saveAttachments(tableId: number, recordId: number, original: AttachmentList,
    text: string, remove: number[], files: PendingAttachment[], deleteAll: boolean): Promise<AttachmentList> {
  const body = new FormData();
  body.append("changes", JSON.stringify({ attachment_id: original.attachment_id, version: original.version,
    text, remove, remote: files.map(item => item.remote), delete_all: deleteAll }));
  files.forEach(item => body.append("files", item.file, item.file.name));
  return (await attachmentResponse(await authenticatedFetch(`${BASE_URL}/v1.0/attachments/${tableId}/${recordId}/changes`, { method: "POST", body }, false))).json();
}

export interface BinaryFieldInfo { present: boolean; size: number | null }
export async function getBinaryFieldInfo(tableId: number, recordId: number, columnId: number): Promise<BinaryFieldInfo> {
  return (await attachmentResponse(await authenticatedFetch(`${BASE_URL}/v1.0/binaryfields/${tableId}/${recordId}/${columnId}`, {}, false))).json();
}
export async function getBinaryFieldContent(tableId: number, recordId: number, columnId: number): Promise<{ blob: Blob; filename: string }> {
  const response = await attachmentResponse(await authenticatedFetch(
    `${BASE_URL}/v1.0/binaryfields/${tableId}/${recordId}/${columnId}/content`, {}, false));
  // El backend es la fuente de verdad del nombre sugerido (RFC 5987).
  const disposition = response.headers.get("Content-Disposition") ?? "";
  let filename = /(?:^|;)\s*filename="([^"]+)"/i.exec(disposition)?.[1] ?? `archivo-${recordId}-${columnId}.bin`;
  const encoded = /(?:^|;)\s*filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  if (encoded) {
    try { filename = decodeURIComponent(encoded.trim()); } catch { /* conservar fallback */ }
  }
  return { blob: await response.blob(), filename };
}

export type BinaryChanges = Record<number, File | null>;

export async function saveRecordWithBinary(tab: WindowSchemaTab, ancestors: AncestorIdentities,
  identity: RecordIdentity | null, values: Record<string, unknown>, changes: BinaryChanges): Promise<RecordIdentity | null> {
  const columns: number[] = [], clear: number[] = [];
  const body = new FormData();
  for (const [key, file] of Object.entries(changes)) {
    if (file === null) clear.push(Number(key));
    else { columns.push(Number(key)); body.append("files", file, file.name); }
  }
  body.append("changes", JSON.stringify({ ancestors, identity, values, columns, clear }));
  const response = await attachmentResponse(await authenticatedFetch(
    `${BASE_URL}/v1.0/windowbinary/${tab.ad_tab_id}/record`, { method: identity ? "PUT" : "POST", body }, false));
  if (identity) return identity;
  const created = getRecordIdentity(tab, await response.json());
  if (!created) throw new Error("El backend no devolvió la identidad del registro creado");
  return created;
}




// Crear Desde: el backend determina los orígenes y campos disponibles según la pestaña.
export interface CreateFromSourceType {
  value: string;
  name: string;
}

export interface CreateFromDocumentOption {
  id: number;
  document_no: string;
  date: string | null;
  total: number | null;
}

export interface CreateFromLocator {
  id: number;
  name: string;
}

export interface CreateFromSources {
  sales_transaction: boolean;
  bpartner_id: number;
  warehouse_id: number;
  source_types: CreateFromSourceType[];
  documents: CreateFromDocumentOption[];
  locator_required?: boolean;
  locator_warehouse_id?: number;
  default_locator_id?: number | null;
  locators?: CreateFromLocator[];
  locator_error?: string;
}

export interface CreateFromLine {
  id: number;
  line_no: number;
  item_code?: string | null;
  product_name?: string | null;
  description?: string | null;
  instance_name?: string | null;
  uom?: string | null;
  quantity: number;
  remaining_quantity: number;
}

export interface CreateFromRequest {
  source: string;
  source_id: number;
  locator_id?: number;
  line_ids: number[];
}

export interface CreateFromResult {
  created_count: number;
  line_ids: number[];
}

interface CreateFromQuery {
  source?: string;
  sourceId?: number;
  search?: string;
  limit?: number;
  page?: number;
}

function createFromUrl(tabId: number, recordId: number): string {
  if (![tabId, recordId].every(id => Number.isInteger(id) && id > 0 && id <= 2147483647))
    throw new Error("Identidad de Crear Desde inválida");
  return `${BASE_URL}/v1.0/createfrom/${tabId}/${recordId}`;
}

async function createFromResponse<T>(response: Response, fallback: string): Promise<T> {
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new Error(typeof detail?.message === "string" && detail.message
      ? detail.message : `${fallback} (${response.status})`);
  }
  return response.json();
}

export async function getCreateFromSources(
  tabId: number, recordId: number, query: CreateFromQuery = {}, signal?: AbortSignal
): Promise<CreateFromSources> {
  const params = new URLSearchParams();
  if (query.source) params.set("source", query.source);
  if (query.sourceId !== undefined) params.set("sourceId", String(query.sourceId));
  if (query.search) params.set("search", query.search);
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.page !== undefined) params.set("page", String(query.page));
  const suffix = params.toString();
  const response = await authenticatedFetch(
    createFromUrl(tabId, recordId) + (suffix ? `?${suffix}` : ""), { signal }, false
  );
  return createFromResponse(response, "No se pudo consultar Crear Desde");
}

export async function getCreateFromLines(
  tabId: number, recordId: number, source: string, sourceId: number, signal?: AbortSignal
): Promise<CreateFromLine[]> {
  const params = new URLSearchParams({ source, sourceId: String(sourceId) });
  const response = await authenticatedFetch(
    `${createFromUrl(tabId, recordId)}/lines?${params}`, { signal }, false
  );
  return createFromResponse(response, "No se pudieron recuperar las líneas");
}

export async function executeCreateFrom(
  tabId: number, recordId: number, request: CreateFromRequest
): Promise<CreateFromResult> {
  const response = await authenticatedFetch(createFromUrl(tabId, recordId), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  }, false);
  return createFromResponse(response, "No se pudo incorporar la selección");
}


export interface OprcPartner {
  id: number;
  value: string;
  name: string;
}
export interface OprcSelection {
  invoice_id: number;
  schedule_id: number;
  amount: string | null;
  company_currency?: boolean;
}
export interface OprcOptions {
  org_id: number;
  organizations: { id: number; name: string }[];
  document_types: { id: number; name: string; next_document_no?: string | null }[];
  default_document_type_id: number | null;
  payment_rules: { value: string; name: string }[];
  default_payment_rule: string;
  currency_id: number;
  currency: string;
  independent_due_date: boolean;
}
export interface OprcDocumentExchangeRateRequest {
  currency_id: number;
  rate: string;
}
export interface OprcDocumentExchangeRate {
  currency_id: number;
  currency: string;
  rate: number | string | null;
  manual: boolean;
}
export interface OprcExchangeResolution {
  amount: string;
  emit: boolean;
  include: boolean;
  document_type_id?: number;
}
export interface OprcExchangeOptions {
  required: boolean;
  confirmed: boolean;
  amount: number | string;
  percent?: number | string;
  amount_limit?: number | string;
  percent_limit?: number | string;
  suggested_emit: boolean;
  document_types: OprcOption[];
  emit: boolean;
  include: boolean;
  document_type_id: number;
}
export type OprcGroupingRequest = { mode: "default" | "all"; amount?: never } | { mode: "amount"; amount: string };
export interface OprcGrouping {
  mode: "default" | "amount" | "all";
  amount: string;
  error?: string;
}
export interface OprcReceiptPos {
  number: number | null;
  automatic: boolean;
}
export interface OprcHeader {
  grouping?: OprcGroupingRequest;
  receipt_pos?: number;
  exchange_resolution?: OprcExchangeResolution;
  org_id?: number;
  document_type_id?: number;
  description?: string;
  payment_rule?: string;
  due_date?: string;
  advance?: boolean;
  advance_amount?: string;
  payment_media?: OprcPaymentMedium[];
  suggest_payment?: OprcPaymentSuggestionRequest;
  campaign_id?: number;
  project_id?: number;
  document_exchange_rate?: OprcDocumentExchangeRateRequest;
  payment_currency_id?: number;
}
export interface OprcRow {
  invoice_id: number;
  schedule_id: number;
  document_no: string;
  date_invoiced: string | null;
  due_date: string | null;
  currency_id: number;
  currency: string;
  organization?: string;
  total_amount?: number | string | null;
  total_company_amount?: number | string | null;
  open_discount_company_amount?: number | string | null;
  discount_company_amount?: number | string | null;
  total_company_at_invoice?: number | string | null;
  open_company_at_invoice?: number | string | null;
  open_amount: number | string | null;
  open_company_amount: number | string | null;
  amount: number | string | null;
  company_amount: number | string | null;
}
export type OprcPaymentType = "cash" | "transfer" | "credit" | "advance" | "check" | "third_party_check" | "card" | "withholding";
export interface OprcPaymentMedium {
  type: OprcPaymentType;
  currency_id?: number;
  exchange_rate?: string;
  account_id?: number;
  source_id?: number;
  source_kind?: "payment" | "cash";
  payment_medium_id?: number;
  amount: string;
  reference?: string;
  date?: string;
  due_date?: string;
  payee?: string;
  bank_name?: string;
  bank_id?: number;
  drawer_tax_id?: string;
  plan_id?: number;
  withholding_schema_id?: number;
  card_bank_code?: string;
  card_last4?: string;
  coupon_batch?: string;
  description?: string;
}
/** Referencia de un medio sin importe, únicamente para una simulación de sugerencia. */
export type OprcPaymentSuggestionRequest = Pick<OprcPaymentMedium,
  "type" | "currency_id" | "exchange_rate" | "payment_medium_id" | "source_id" | "source_kind" | "plan_id">;
export interface OprcPaymentSuggestion {
  currency_id: number;
  amount: string;
  exchange_rate: string | null;
}
export interface OprcOption {
  id: number;
  name: string;
}
export interface OprcCreditSource extends OprcOption {
  available: number | string;
}
export interface OprcCheckAccount extends OprcOption {
  next_number?: number;
  manual_number?: boolean;
  start_number?: number;
  end_number?: number;
}
export interface OprcCheckMedium extends OprcOption {
  normalized_bank: boolean;
  mandatory_bank: boolean;
  bank_id?: number;
  bank_name?: string | null;
  check_deadline?: string;
}
export interface OprcThirdPartyCheck extends OprcCreditSource {
  account_id: number;
}
export interface OprcCardPlan extends OprcOption {
  installments: number;
  has_discount: boolean;
}
export interface OprcCardMedium extends OprcOption {
  financial_entity_id: number;
  financial_entity_name: string;
  bank_code?: string | null;
  plans: OprcCardPlan[];
}
export interface OprcPaymentCurrency extends OprcOption {
  rate: string | null;
}
export interface OprcPaymentDetail {
  currency_id: number;
  company_amount: number | string;
  exchange_rate?: string | null;
}
export interface OprcPaymentOptions {
  currency_id?: number;
  available_types?: OprcPaymentType[];
  dimensions?: { campaigns?: OprcOption[]; projects?: OprcOption[] };
  cash_accounts: OprcOption[];
  bank_accounts: OprcOption[];
  cash_media: OprcOption[];
  transfer_media: OprcOption[];
  credit_media?: OprcOption[];
  advance_media?: OprcOption[];
  credit_sources?: OprcCreditSource[];
  advance_payment_sources?: OprcCreditSource[];
  advance_cash_sources?: OprcCreditSource[];
  check_accounts?: OprcCheckAccount[];
  check_banks?: OprcOption[];
  check_media?: OprcCheckMedium[];
  third_party_check_sources?: OprcThirdPartyCheck[];
  card_media?: OprcCardMedium[];
  card_banks?: { value: string; name: string }[];
  withholding_media?: OprcOption[];
  withholding_schemas?: OprcOption[];
}
export interface AdditionalAuthorizationRequirement {
  mode: "unique_key" | "user_password";
  reason: string;
  pending_count?: number;
  applied_count?: number;
}
export interface AdditionalAuthorizationCredentials {
  username?: string;
  password: string;
}
export interface OprcIssuance {
  authorization?: AdditionalAuthorizationRequirement;
  eligible: boolean;
  reason?: string | null;
  document_no?: string;
  fingerprint?: string;
  partial_payment?: boolean;
  bank_warning?: boolean;
  balance_difference?: boolean;
}
export interface OprcAdditionalDocument {
  invoice_id: number;
  document_no: string;
  kind: "credit" | "debit";
  printable: boolean;
}
export interface OprcIssued {
  allocation_id: number;
  document_no: string;
  doc_status: string;
  additional_documents?: OprcAdditionalDocument[];
  additional_documents_warning?: string;
}
export class OprcIssueError extends Error {
  readonly uncertain: boolean;
  constructor(message: string, uncertain: boolean) { super(message); this.uncertain = uncertain; }
}
export interface OprcPreview {
  currency_id: number;
  currency: string;
  total: number | string;
  rows: OprcRow[];
  grouping?: OprcGrouping;
  receipt_pos?: OprcReceiptPos;
  payment_options?: OprcPaymentOptions;
  payment_options_by_currency?: Record<string, OprcPaymentOptions>;
  payment_currencies?: OprcPaymentCurrency[];
  payment_details?: OprcPaymentDetail[];
  payment_suggestion?: OprcPaymentSuggestion;
  payment_total?: number | string;
  payment_balance?: number | string;
  payment_discounts?: number | string;
  withholding_total?: number | string;
  automatic_withholdings?: { name: string; amount: number | string }[];
  issuance?: OprcIssuance;
  exchange_options?: OprcExchangeOptions;
  overdue_charge?: number | string;
  document_exchange_rate?: OprcDocumentExchangeRate;
  exchange_difference?: number | string;
}

async function oprcResponse(response: Response): Promise<Response> {
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message ?? `Error de órdenes/recibos: ${response.status}`);
  }
  return response;
}
/** Descubrimiento de formularios del menú, independiente de su implementación web. */
export async function getFormOptions(): Promise<MenuOption[]> {
  const response = await authenticatedFetch(`${BASE_URL}/v1.0/forms/options`, {}, false);
  // Sigue funcionando con una versión anterior de la REST API.
  if (response.status === 404) return [];
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message ?? `Error recuperando formularios: ${response.status}`);
  }
  return response.json();
}
export async function getOprcPartners(formId: number, search: string, page = 1): Promise<OprcPartner[]> {
  return (await oprcResponse(await authenticatedFetch(
    `${BASE_URL}/v1.0/oprc/forms/${formId}/partners?search=${encodeURIComponent(search)}&page=${page}`, {}, false))).json();
}
export async function getOprcOptions(formId: number, orgId?: number): Promise<OprcOptions> {
  const query = orgId == null ? "" : `?orgId=${orgId}`;
  return (await oprcResponse(await authenticatedFetch(
    `${BASE_URL}/v1.0/oprc/forms/${formId}/options${query}`, {}, false))).json();
}
export async function previewOprc(formId: number, partnerId: number, date: string,
  allInvoices: boolean, selections: OprcSelection[], header: OprcHeader = {}): Promise<OprcPreview> {
  return (await oprcResponse(await authenticatedFetch(`${BASE_URL}/v1.0/oprc/forms/${formId}/preview`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ partner_id: partnerId, date, all_invoices: allInvoices, selections, ...header })
  }, false))).json();
}

/** Emisión explícita: nunca reintentar automáticamente una operación de escritura. */
export async function issueOprc(formId: number, partnerId: number, date: string,
  allInvoices: boolean, selections: OprcSelection[], header: OprcHeader,
  confirmation: { expected_document_no: string; expected_fingerprint: string; confirm_partial: boolean; confirm_bank_warning?: boolean; confirm_balance_difference?: boolean; authorization?: AdditionalAuthorizationCredentials }): Promise<OprcIssued> {
  let response: Response;
  try {
    response = await authenticatedFetch(`${BASE_URL}/v1.0/oprc/forms/${formId}/issue`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ partner_id: partnerId, date, all_invoices: allInvoices, selections, ...header, ...confirmation })
    }, false);
  } catch {
    throw new OprcIssueError("No se recibió una respuesta de la emisión.", true);
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new OprcIssueError(error?.message ?? `Error de emisión: ${response.status}`,
      ![400, 401, 403, 404, 409, 422].includes(response.status));
  }
  const data: OprcIssued = await response.json().catch(() => { throw new OprcIssueError("Respuesta de emisión inválida.", true); });
  if (!data || !Number.isInteger(data.allocation_id) || data.allocation_id <= 0 ||
      data.document_no !== confirmation.expected_document_no || !["CO", "CL"].includes(data.doc_status))
    throw new OprcIssueError("No se pudo confirmar el comprobante emitido.", true);
  return data;
}


/** Genera únicamente el PDF; nunca reintenta la emisión del comprobante. */
export async function printOprcDocument(formId: number, allocationId: number,
  printRetentions: boolean, signal?: AbortSignal): Promise<Blob> {
  const params = new URLSearchParams({ printRetentions: String(printRetentions) });
  return fetchOprcPdf(`${BASE_URL}/v1.0/oprc/forms/${formId}/documents/${allocationId}/print?${params}`, signal);
}

/** PDF de una factura vinculada al RC, sin repetir la emisión. */
export async function printOprcReceiptInvoice(formId: number, allocationId: number,
  invoiceId: number, signal?: AbortSignal): Promise<Blob> {
  return fetchOprcPdf(`${BASE_URL}/v1.0/oprc/forms/${formId}/documents/${allocationId}/invoices/${invoiceId}/print`, signal);
}

async function fetchOprcPdf(url: string, signal?: AbortSignal): Promise<Blob> {
  const response = await authenticatedFetch(url,
    { headers: { Accept: "application/pdf, application/json" }, signal, cache: "no-store" }, false);
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new Error(detail?.message ?? `No se pudo generar el PDF (HTTP ${response.status}).`);
  }
  const pdf = await response.blob();
  if (!pdf.size || !pdf.type.toLowerCase().includes("pdf"))
    throw new Error("El servidor no devolvió un documento PDF válido.");
  return pdf;
}
