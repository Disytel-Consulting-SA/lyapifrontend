import type { MenuOption } from "../types/metadata";

/** Contrato común entre el contenedor de formularios especiales y sus implementaciones. */
export interface FormProps {
  form: MenuOption;
  onClose: () => void;
}
