import { lazy } from "react";
import type { ComponentType, LazyExoticComponent } from "react";
import type { FormProps } from "../forms/types";

type FormModule = { default: ComponentType<FormProps> };
type FormComponent = LazyExoticComponent<ComponentType<FormProps>>;

const prefix = "../forms/";

// Vite descubre los puntos de entrada al compilar. Las implementaciones compartidas
// y los archivos de pruebas no constituyen formularios instanciables.
const modules = import.meta.glob<FormModule>([
  "../forms/**/*.tsx",
  "!../forms/shared/**",
  "!../forms/**/*.test.tsx",
  "!../forms/**/*.spec.tsx",
]);

const registry = new Map<string, FormComponent>();
for (const [path, loader] of Object.entries(modules)) {
  const classname = path.slice(prefix.length, -".tsx".length).replaceAll("/", ".");
  if (registry.has(classname)) {
    throw new Error(`Implementaciones duplicadas para el formulario ${classname}`);
  }
  // React.lazy conserva el componente entre renderizados y no importa el módulo
  // hasta que el formulario se monta.
  registry.set(classname, lazy(loader));
}

/** Resolución exacta por classname; nunca se ejecuta un import indicado por el servidor. */
export function resolveForm(classname?: string | null): FormComponent | null {
  return classname ? registry.get(classname) ?? null : null;
}
