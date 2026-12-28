import { getTabRecords, getWindowSchema, resolveZoom } from "../api/libertyaApi";
import type { ZoomAddress } from "../api/libertyaApi";
import type { WindowSchemaTab } from "../types/metadata";
import { buildParentContextValues, getRecordIdentity, sameIdentity } from "./recordIdentity";

export function readZoomAddress(): ZoomAddress | null {
  const params = new URLSearchParams(window.location.search);
  if (!["windowId", "tabId", "recordId"].some(key => params.has(key))) return null;
  // No interpretar un parámetro omitido como un alta (Number(null) === 0).
  const parseId = (key: string) => {
    const value = params.get(key);
    return value !== null && /^[0-9]{1,10}$/.test(value) ? Number(value) : NaN;
  };
  return {
    windowId: parseId("windowId"),
    tabId: parseId("tabId"),
    recordId: parseId("recordId"),
    browse: params.get("browse") === "1",
  };
}

export function clearZoomAddress() {
  const url = new URL(window.location.href);
  for (const key of ["windowId", "tabId", "recordId", "browse"]) url.searchParams.delete(key);
  window.history.replaceState(window.history.state, "", url);
}

export function zoomUrl(target: ZoomAddress): string {
  const url = new URL(window.location.href);
  url.search = new URLSearchParams({
    windowId: String(target.windowId),
    tabId: String(target.tabId),
    recordId: String(target.recordId),
  }).toString();
  if (target.browse) url.searchParams.set("browse", "1");
  url.hash = "";
  return url.toString();
}

/** El valor viaja como entero; el nombre de columna proviene exclusivamente del schema. */
export function zoomIdentityFilter(tab: WindowSchemaTab, id: number): string {
  const key = tab.pk_columns?.[0];
  if (tab.pk_columns?.length !== 1 || !key || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)
    || !Number.isInteger(id) || id < 0 || id > 2147483647)
    throw new Error("Zoom requiere una identidad numérica simple");
  // El valor cero distingue una apertura en inserción. Si algún consumidor
  // solicita registros antes de inicializar el alta, el filtro nunca devuelve filas.
  return id === 0 ? `${key}=0 AND ${key}>0` : `${key}=${id}`;
}

/** Verifica el destino y recupera únicamente los registros necesarios de su rama ancestral. */
export async function loadZoomContext(address: ZoomAddress) {
  const target = await resolveZoom(address);
  if (target.windowId !== address.windowId || target.tabId !== address.tabId || target.recordId !== address.recordId || !!target.browse !== !!address.browse)
    throw new Error("El destino de Zoom no coincide con el solicitado");
  const schema = await getWindowSchema(target.windowId);
  const activeIndex = schema.tabs.findIndex(tab => tab.ad_tab_id === target.tabId);
  if (activeIndex < 0) throw new Error("La pestaña de Zoom no está disponible");
  const targetTab = schema.tabs[activeIndex];
  if (target.browse) {
    if (target.recordId !== 0 || targetTab.tablevel !== 0 || Object.keys(target.ancestors).length !== 0)
      throw new Error("Destino de mantenimiento inválido");
    return { target, schema, activeIndex, currentRecords: {} };
  }
  zoomIdentityFilter(targetTab, target.recordId);
  if (target.recordId === 0 && (targetTab.tablevel !== 0 || target.canCreate !== true
    || !targetTab.crud_endpoints?.POST || targetTab.isreadonly || targetTab.isinsertrecord === false))
    throw new Error("La pestaña de destino no permite iniciar el alta mediante Zoom");

  const parents: WindowSchemaTab[] = [];
  const visited = new Set<number>([target.tabId]);
  let child = schema.tabs[activeIndex];
  while (child.tablevel > 0) {
    const parent = schema.tabs.find(tab => tab.ad_tab_id === child.parent_ad_tab_id);
    if (!parent || visited.has(parent.ad_tab_id) || parent.tablevel !== child.tablevel - 1)
      throw new Error("La jerarquía de Zoom está incompleta");
    visited.add(parent.ad_tab_id);
    parents.unshift(parent);
    child = parent;
  }
  if (Object.keys(target.ancestors).length !== parents.length)
    throw new Error("El contexto ancestral de Zoom está incompleto");

  const currentRecords: Record<number, Record<string, unknown>> = {};
  let previous: WindowSchemaTab | undefined;
  for (const parent of parents) {
    const identity = target.ancestors[String(parent.ad_tab_id)];
    const normalized = getRecordIdentity(parent, identity);
    if (!identity || !normalized || Object.keys(identity).length !== 1)
      throw new Error("Identidad ancestral de Zoom inválida");
    const id = Number(Object.values(normalized)[0]);
    const parentValues = previous ? buildParentContextValues(previous, currentRecords[previous.ad_tab_id]) : undefined;
    if (previous && !parentValues) throw new Error("Falta el contexto de la pestaña padre");
    const { records } = await getTabRecords(parent.ad_tab_id, {
      parent_values: parentValues,
      filter: zoomIdentityFilter(parent, id),
      limit: 1,
      page: 1,
    });
    if (records.length !== 1 || !sameIdentity(normalized, getRecordIdentity(parent, records[0])))
      throw new Error("El registro ancestral no está disponible");
    currentRecords[parent.ad_tab_id] = records[0];
    previous = parent;
  }
  return { target, schema, activeIndex, currentRecords };
}

