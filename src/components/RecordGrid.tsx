import { getRecordIdentity, identityKey } from "../utils/recordIdentity";
import { useEffect, useMemo, useState } from "react";
import type { MouseEvent } from "react";

import {
  Alert,
  Box,
  CircularProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
} from "@mui/material";

import {
  getTabRecords,
} from "../api/libertyaApi";

import type {
  WindowSchemaTab,
  WindowSchemaField,
} from "../types/metadata";

import RecordDisplayValue from "./RecordDisplayValue";


interface Props {
  tab: WindowSchemaTab;
  filter?: string;
  parentValues?: Record<string, string>;
  currentRecordPage: number;

  onZoomContextMenu?: (event: MouseEvent<HTMLElement>, field: WindowSchemaField, value: unknown) => void;

  onSelectRecord: (
    record: Record<string, unknown>,
    recordPage: number
  ) => void;
}


export default function RecordGrid({
  tab,
  filter,
  parentValues,
  currentRecordPage,
  onSelectRecord,
  onZoomContextMenu,
}: Props) {

  const [records, setRecords] =
    useState<Record<string, unknown>[]>([]);

  const [totalCount, setTotalCount] =
    useState(0);

  const [rowsPerPage, setRowsPerPage] =
    useState(25);

  const [gridPage, setGridPage] =
    useState(
      Math.floor(
        Math.max(currentRecordPage - 1, 0) / 25
      )
    );

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);


  /*
   * Campos configurados para mostrarse
   * en la grilla.
   */
  const gridFields = useMemo(() => {
    return tab.fields
      .filter(
        (field) =>
          !field.isencrypted &&
          field.isdisplayed &&
          field.isdisplayedingrid
      )
      .sort(
        (a, b) =>
          a.seqno - b.seqno
      );
  }, [tab.fields]);


  /*
   * La grilla solo necesita recuperar las columnas
   * que muestra y las columnas de la clave primaria.
   */
  const fields = useMemo(() => {
    const columns = new Set<string>();

    for (const columnName of tab.pk_columns ?? []) {
      columns.add(columnName);
    }

    for (const field of gridFields) {
      columns.add(field.columnname);
    }

    return Array.from(columns).join(",");
  }, [tab.pk_columns, gridFields]);


  /*
   * Al cambiar de pestaña, recuperar la página
   * correspondiente al registro actualmente
   * seleccionado.
   */
  useEffect(() => {
    setGridPage(
      Math.floor(
        Math.max(
          currentRecordPage - 1,
          0
        ) / rowsPerPage
      )
    );
  }, [tab.ad_tab_id]);


  /*
   * Recuperar los registros correspondientes
   * a la página actual.
   *
   * El backend aplica la semántica efectiva de AD_Tab:
   * WhereClause, contexto, parent/detail, permisos
   * y OrderByClause.
   */
  useEffect(() => {
    if (!tab.data_endpoint) {
      setRecords([]);
      setTotalCount(0);
      return;
    }

    let cancelled = false;

    setLoading(true);
    setError(null);

    getTabRecords(tab.ad_tab_id, {
      parent_values: parentValues,
      filter,
      fields,
      limit: rowsPerPage,
      page: gridPage + 1,
      include_total: true,
      include_binary_sizes: true,
    })
      .then((result) => {
        if (cancelled)
          return;

        setRecords(
          result.records
        );

        setTotalCount(
          result.totalCount
        );
      })
      .catch((err) => {
        console.error(
          `Error recuperando grilla para AD_Tab_ID=${tab.ad_tab_id}`,
          err
        );

        if (!cancelled) {
          setRecords([]);
          setTotalCount(0);

          setError(
            "No fue posible recuperar los registros."
          );
        }
      })
      .finally(() => {
        if (!cancelled)
          setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    tab.ad_tab_id,
    tab.data_endpoint,
    filter,
    parentValues,
    fields,
    gridPage,
    rowsPerPage,
  ]);


  /*
   * Seleccionar un registro de la grilla.
   *
   * recordPage representa la posición absoluta
   * del registro dentro del conjunto completo.
   */
  function rowIdentityKey(record: Record<string, unknown>, rowIndex: number): string {
    const identity = getRecordIdentity(tab, record);
    return identity ? identityKey(identity) : `missing:${tab.ad_tab_id}:${gridPage}:${rowIndex}`;
  }

  function handleSelectRecord(
    record: Record<string, unknown>,
    rowIndex: number
  ) {

    const recordPage =
      gridPage * rowsPerPage +
      rowIndex +
      1;

    onSelectRecord(
      record,
      recordPage
    );
  }


  function handleChangePage(
    _event: unknown,
    newPage: number
  ) {
    setGridPage(newPage);
  }


  function handleChangeRowsPerPage(
    event: React.ChangeEvent<HTMLInputElement>
  ) {

    setRowsPerPage(
      parseInt(
        event.target.value,
        10
      )
    );

    setGridPage(0);
  }


  /*
   * La pestaña necesita un endpoint de datos
   * para poder mostrar una grilla.
   */
  if (!tab.data_endpoint) {
    return (
      <Alert severity="warning">
        La pestaña no posee un endpoint REST configurado.
      </Alert>
    );
  }


  /*
   * No existen campos configurados para
   * mostrarse en grilla.
   */
  if (gridFields.length === 0) {
    return (
      <Alert severity="info">
        La pestaña no posee campos configurados para mostrarse en grilla.
      </Alert>
    );
  }


  return (
    <Paper
      variant="outlined"
      sx={{
        height: "100%",
        minHeight: 0,

        display: "flex",
        flexDirection: "column",

        overflow: "hidden",
      }}
    >

      {error && (
        <Alert severity="error">
          {error}
        </Alert>
      )}


      <TableContainer
        sx={{
          flex: 1,
          minHeight: 0,
          overflow: "auto",
        }}
      >

        <Table
          size="small"
          stickyHeader
          sx={{
            minWidth: "max-content",
          }}
        >

          <TableHead>
            <TableRow>

              {gridFields.map(
                (field) => (
                  <TableCell
                    key={
                      field.ad_field_id
                    }
                    sx={{
                      whiteSpace:
                        "nowrap",

                      fontWeight:
                        600,
                    }}
                  >
                    {field.name}
                  </TableCell>
                )
              )}

            </TableRow>
          </TableHead>


          <TableBody>

            {loading && (
              <TableRow>
                <TableCell
                  colSpan={
                    gridFields.length
                  }
                  align="center"
                  sx={{
                    py: 4,
                  }}
                >
                  <CircularProgress
                    size={28}
                  />
                </TableCell>
              </TableRow>
            )}


            {!loading &&
              records.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={
                      gridFields.length
                    }
                    align="center"
                    sx={{
                      py: 4,
                    }}
                  >
                    No existen registros.
                  </TableCell>
                </TableRow>
              )}


            {!loading &&
              records.map(
                (
                  record,
                  rowIndex
                ) => (

                  <TableRow
                    key={rowIdentityKey(record, rowIndex)}
                    hover

                    onClick={() =>
                      handleSelectRecord(
                        record,
                        rowIndex
                      )
                    }

                    sx={{
                      cursor:
                        "pointer",
                    }}
                  >

                    {gridFields.map(
                      (field) => (
                        <TableCell
                          key={
                            field.ad_field_id
                          }
                          onContextMenu={event => onZoomContextMenu?.(event, field, record[field.columnname.toLowerCase()])}
                          sx={{
                            whiteSpace:
                              "nowrap",
                          }}
                        >
                          <RecordDisplayValue
                            record={
                              record
                            }
                            field={
                              field
                            }
                          />
                        </TableCell>
                      )
                    )}

                  </TableRow>
                )
              )}

          </TableBody>

        </Table>

      </TableContainer>


      <Box
        sx={{
          flexShrink: 0,

          borderTop: 1,
          borderColor:
            "divider",
        }}
      >

        <TablePagination
          component="div"

          count={
            totalCount
          }

          page={
            gridPage
          }

          rowsPerPage={
            rowsPerPage
          }

          rowsPerPageOptions={[
            10,
            25,
            50,
          ]}

          onPageChange={
            handleChangePage
          }

          onRowsPerPageChange={
            handleChangeRowsPerPage
          }

          labelRowsPerPage={
            "Filas por página:"
          }

          labelDisplayedRows={({
            from,
            to,
            count,
          }) =>
            `${from}-${to} de ${count}`
          }
        />

      </Box>

    </Paper>
  );
}
