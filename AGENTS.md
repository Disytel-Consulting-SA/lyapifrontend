# Instrucciones de desarrollo del frontend

## Material UI y compilación

- Consultar `package.json` y `package-lock.json` antes de incorporar componentes,
  propiedades o iconos de MUI. La referencia vigente al crear esta guía es MUI
  9.4.0 (`@mui/material` y `@mui/icons-material` en el lockfile).
- Reutilizar componentes, patrones e imports ya presentes en el proyecto.
  Para eliminar registros o elementos, utilizar `@mui/icons-material/Delete`,
  como en DynamicTab y AttachmentDialog. Verificar que cualquier icono nuevo
  exista en la versión instalada; no inferir su nombre por analogía.
- Utilizar la API vigente de MUI: por ejemplo, `slotProps.htmlInput` y
  `slotProps.inputLabel` en TextField, `slotProps.input` en Checkbox y
  propiedades de estilo a través de `sx` cuando corresponda.
  No reutilizar propiedades eliminadas de versiones anteriores como
  `inputProps` o `InputLabelProps`.
- Usar `npm ci` para instalar exactamente las dependencias del lockfile y
  ejecutar `npm run build` antes de entregar cambios cuando el entorno lo permita.
  Si no es posible ejecutar la compilación, comunicar esa limitación expresamente.
- No actualizar dependencias ni cambiar la versión de MUI como solución a un
  error de importación o tipado sin analizar su impacto y acordar la actualización.
