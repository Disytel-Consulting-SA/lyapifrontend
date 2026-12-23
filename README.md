# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Formularios especiales de Libertya

El endpoint REST `GET /v1.0/forms/options` informa los formularios autorizados
en el menú del perfil y su `classname` (AD_Form). El frontend no mantiene un
mapeo manual. Vite descubre los puntos de entrada bajo `src/forms/` y
`formResolver.ts` los resuelve por coincidencia exacta con el nombre completo
de clase Java.

Para implementar un formulario, crear un archivo `.tsx` cuya ruta relativa a
`src/forms/` coincida con el paquete y la clase de Java, por ejemplo:

```
org.openXpertya.apps.form.VOrdenPago
  → src/forms/org/openXpertya/apps/form/VOrdenPago.tsx
```

El archivo debe exportar por defecto un componente React que acepte
`FormProps` (definido en `src/forms/types.ts`). Los componentes auxiliares
y compartidos deben ubicarse fuera del árbol de entradas, por ejemplo en
`src/forms/shared/`, que no se incluye en el registro. Los adaptadores de
órdenes de pago y recibos de cliente reutilizan allí `OprcWindow`.

No es necesario modificar el menú, el contenedor ni el resolver para incorporar
otra clase. El módulo se carga al abrir el formulario. Si no existe una
implementación, se muestra un aviso; si existe pero falla la carga o el
renderizado, se muestra un error y se puede volver al menú. La aplicación sólo
puede cargar módulos que forman parte de su propia compilación.
