import type {
  WindowSchemaField,
  WindowSchemaTab,
} from "../types/metadata";
import type { WindowRecordFieldState } from "../api/libertyaApi";
import { normalizeDynamicFieldValue } from "./dynamicFieldValue";

export const CONFIDENTIAL_VALUE = "[LYRESTAPI_CONFIDENTIAL_VALUE]";

function isUnchangedConfidentialValue(field: WindowSchemaField, value: unknown): boolean {
  return field.isencrypted === true &&
    (value === CONFIDENTIAL_VALUE || value === "" || value == null);
}


/*
 * Valores que no deben provenir del formulario
 * al crear un registro.
 *
 * El backend los completa desde el contexto/JWT.
 */
const SERVER_MANAGED_COLUMNS =
  new Set([
    "ad_client_id",
    "created",
    "createdby",
    "updated",
    "updatedby",
  ]);


export function isIdentityColumn(tab: WindowSchemaTab, field: WindowSchemaField): boolean {
  return field.iskey || (tab.pk_columns ?? []).some(column => column.toLowerCase() === field.columnname.toLowerCase());
}

export function isGeneratedIdentityColumn(tab: WindowSchemaTab, field: WindowSchemaField): boolean {
  return field.iskey && (tab.pk_columns?.length ?? 0) === 1
    && tab.pk_columns?.[0].toLowerCase() === field.columnname.toLowerCase()
    && field.columnname.toLowerCase() === tab.tablename.toLowerCase() + "_id";
}

export function isContextualParentColumn(tab: WindowSchemaTab, field: WindowSchemaField): boolean {
  return tab.tablevel > 0 && tab.link_columnname?.toLowerCase() === field.columnname.toLowerCase();
}

function isEmptyValue(
  value: unknown
): boolean {

  if (
    value === null ||
    value === undefined
  ) {
    return true;
  }


  if (
    typeof value === "string" &&
    value.trim() === ""
  ) {
    return true;
  }


  return false;
}


/**
 * Construye el payload destinado al POST.
 *
 * Sólo se consideran columnas pertenecientes
 * al schema de la pestaña.
 */
export function buildCreatePayload(
  tab: WindowSchemaTab,
  record: Record<string, unknown>,
  contextual = false
): Record<string, unknown> {

  const payload:
    Record<string, unknown> = {};


  tab.fields.forEach((field) => {
    if (field.isvirtual === true || field.reference?.type === "binary") return;

    const columnName =
      field.columnname.toLowerCase();


    /*
     * Omitir la identidad autogenerada y el vínculo parental.
     * Las claves explícitas deben formar parte del payload contextual.
     */
    if (contextual ? isGeneratedIdentityColumn(tab, field) || isContextualParentColumn(tab, field) : field.iskey) {
      return;
    }


    /*
     * Contexto y auditoría son responsabilidad
     * del backend.
     */
    if (
      SERVER_MANAGED_COLUMNS.has(
        columnName
      )
    ) {
      return;
    }


    /*
     * Los botones no representan un valor
     * editable para la inserción.
     */
    if (
      field.reference?.type === "button"
    ) {
      return;
    }


    const value =
      record[columnName];


    /*
     * No enviar propiedades sin valor.
     *
     * Esto permite que Libertya aplique su
     * propia lógica cuando corresponda.
     */
    if (field.isencrypted === true ? isUnchangedConfidentialValue(field, value) : isEmptyValue(value)) {
      return;
    }


    payload[columnName] =
      normalizeDynamicFieldValue(
        field,
        value
      );

  });


  if (contextual) {
    // Validar el payload real, incluso si una PK no tiene AD_Field visible.
    const columns = tab.pk_columns ?? [];
    if (columns.length === 0)
      throw new Error("No se dispone de la identidad de la tabla");

    const missing = columns.filter(column => {
      const name = column.toLowerCase();
      const generated = columns.length === 1 && name === tab.tablename.toLowerCase() + "_id"
        && (tab.crud_endpoints?.POST === `/v1.0/windowrecords/${tab.ad_tab_id}/records`
          || (tab.tablevel === 0 && !!tab.crud_endpoints?.POST
            && !/^\/v1\.0\/(generic|genericidentity|windowrecords|windowidentity)\//i.test(tab.crud_endpoints.POST)
            && (tab.crud_endpoints.POST === tab.create_endpoint || tab.crud_endpoints.POST === tab.data_endpoint)));
      const parent = tab.tablevel > 0 && name === tab.link_columnname?.toLowerCase();
      if (generated || parent) return false;
      const value = payload[name];
      return !(typeof value === "string" && value.trim().length > 0)
        && !(typeof value === "number" && Number.isSafeInteger(value));
    });
    if (missing.length > 0)
      throw new Error("Complete los componentes de identidad: " + missing.join(", "));
  }

  return payload;
}


/**
 * Valida los obligatorios que el usuario
 * puede completar visualmente.
 *
 * Campos ocultos o readonly pueden depender
 * de contexto/defaults/backend y no deben
 * bloquear el formulario.
 */
export function validateCreateRecord(
  tab: WindowSchemaTab,
  record: Record<string, unknown>,
  fieldStates: WindowRecordFieldState[],
  contextual = false
): WindowSchemaField[] {

  return tab.fields.filter(
    (field) => {
      if (field.isvirtual === true) return false;

      if (contextual && (isGeneratedIdentityColumn(tab, field) || isContextualParentColumn(tab, field)))
        return false;

      if (contextual && (tab.pk_columns ?? []).some(column => column.toLowerCase() === field.columnname.toLowerCase()))
        return isEmptyValue(record[field.columnname.toLowerCase()]);

      if (!field.ismandatory) {
        return false;
      }

      const state = fieldStates.find(
        (candidate) => candidate.ad_field_id === field.ad_field_id
      );

      if (!state || !state.displayed || state.readonly || field.isencrypted === true) {
        return false;
      }


      if (
        field.isdisplayed === false
      ) {
        return false;
      }


      if (
        tab.isreadonly === true ||
        field.isreadonly === true
      ) {
        return false;
      }


      const value =
        record[
          field.columnname.toLowerCase()
        ];


      return isEmptyValue(
        value
      );
    }
  );
}

/**
 * Construye el payload destinado al PUT.
 *
 * A diferencia del POST, un campo vacío debe poder
 * representar la intención explícita de limpiar su valor.
 */
export function buildUpdatePayload(
  tab: WindowSchemaTab,
  record: Record<string, unknown>,
  originalRecord: Record<string, unknown>,
  contextual = false,
  calloutDerivedFields: ReadonlySet<string> = new Set()
): Record<string, unknown> {

  const payload: Record<string, unknown> = {};
  const pkColumns = new Set(
    (tab.pk_columns ?? []).map((columnName) => columnName.toLowerCase())
  );

  tab.fields.forEach((field) => {
    if (field.isvirtual === true || field.reference?.type === "binary") return;
    const columnName = field.columnname.toLowerCase();

    if (field.iskey || pkColumns.has(columnName) || (contextual && isContextualParentColumn(tab, field)))
      return;

    if (SERVER_MANAGED_COLUMNS.has(columnName))
      return;

    if (field.reference?.type === "button")
      return;

    // Permitir campos calculados por el callout, no una edición manual
    // de campos de solo lectura. Las restricciones de identidad, auditoría,
    // columnas virtuales, binarias y botones conservan prioridad.
    if (tab.isreadonly === true || (field.isreadonly === true && !calloutDerivedFields.has(columnName)))
      return;
    if (field.isreadonly === true && ["processed", "docstatus", "docaction"].includes(columnName))
      return;

    const value = record[columnName];
    const originalValue = originalRecord[columnName];

    // null explícito sobre un valor almacenado representa una limpieza solicitada.
    // El texto vacío y el marcador conservan el valor anterior.
    if (field.isencrypted === true) {
      if (value === null && originalValue === CONFIDENTIAL_VALUE) {
        payload[columnName] = "[NULL]";
      } else if (!isUnchangedConfidentialValue(field, value) && value !== originalValue) {
        payload[columnName] = normalizeDynamicFieldValue(field, value);
      }
      return;
    }

    /*
     * No enviar campos que no cambiaron.
     */
    if (value === originalValue)
      return;

    /*
     * Si antes había un valor y ahora quedó vacío,
     * indicamos explícitamente al backend que debe
     * persistir NULL.
     */
    if (isEmptyValue(value)) {
      if (!isEmptyValue(originalValue))
        payload[columnName] = "[NULL]";

      return;
    }

    payload[columnName] = normalizeDynamicFieldValue(field, value);
  });

  return payload;
}


/**
 * Valida los campos obligatorios durante la edición.
 */
export function validateUpdateRecord(
  tab: WindowSchemaTab,
  record: Record<string, unknown>,
  fieldStates: WindowRecordFieldState[],
  contextual = false
): WindowSchemaField[] {

  return tab.fields.filter((field) => {
    if (field.isvirtual === true || field.reference?.type === "binary") return false;
    if (isIdentityColumn(tab, field) || (contextual && isContextualParentColumn(tab, field)) || !field.ismandatory)
      return false;

    const state = fieldStates.find(
      (candidate) => candidate.ad_field_id === field.ad_field_id
    );

    if (field.isencrypted === true || state?.displayed === false || state?.readonly === true)
      return false;

    if (field.isdisplayed === false)
      return false;

    if (tab.isreadonly === true || field.isreadonly === true)
      return false;

    const value = record[field.columnname.toLowerCase()];

    return isEmptyValue(value);
  });
}
