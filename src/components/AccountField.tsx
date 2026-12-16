import { TextField } from "@mui/material";
import type { WindowSchemaField } from "../types/metadata";
import { getFieldStateSx, type FieldVisualState } from "../styles/fieldStateStyles";
import { useReferencedValue } from "./RecordDisplayValue";

interface Props {
  field: WindowSchemaField;
  rawValue: unknown;
  visualState: FieldVisualState;
}

export default function AccountField({ field, rawValue, visualState }: Props) {
  const value = rawValue == null ? "" : String(rawValue);
  const displayValue = useReferencedValue({ field, value });

  return (
    <TextField
      label={field.name}
      value={displayValue}
      fullWidth
      required={field.ismandatory}
      sx={getFieldStateSx(visualState)}
      slotProps={{ inputLabel: { shrink: true }, input: { readOnly: true } }}
    />
  );
}
