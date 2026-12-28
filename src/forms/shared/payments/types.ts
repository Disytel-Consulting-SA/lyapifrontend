import type { ComponentType } from "react";
import type { OprcOption, OprcPaymentMedium, OprcPaymentOptions, OprcPaymentType } from "../../../api/libertyaApi";

export interface EditorProps {
  options: OprcPaymentOptions;
  receipt: boolean;
  date: string;
  currency: string;
  balance: number | string | undefined;
  foreignCurrency?: boolean;
  rateValid?: boolean;
  busy: boolean;
  initial?: OprcPaymentMedium;
  onSave: (medium: OprcPaymentMedium) => Promise<boolean>;
  onCancel?: () => void;
}
export interface PaymentEditorDefinition {
  type: OprcPaymentType;
  label: string;
  configured: (options: OprcPaymentOptions) => OprcOption[];
  sourceLabel: (options: OprcPaymentOptions, item: OprcPaymentMedium) => string | number;
  Editor: ComponentType<EditorProps>;
}
export const money = (value: number | string | undefined) =>
  Number(value ?? 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 8 });
