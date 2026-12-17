import { useState } from "react";
import { IconButton, InputAdornment, TextField, Tooltip } from "@mui/material";
import AccountBalanceOutlinedIcon from "@mui/icons-material/AccountBalanceOutlined";
import ClearIcon from "@mui/icons-material/Clear";
import type { WindowSchemaField } from "../types/metadata";
import { getFieldStateSx, type FieldVisualState } from "../styles/fieldStateStyles";
import { useReferencedValue } from "./RecordDisplayValue";
import AccountDialog from "./AccountDialog";

interface Props {
  field: WindowSchemaField;
  rawValue: unknown;
  editable: boolean;
  visualState: FieldVisualState;
  requiredEmpty: boolean;
  contextValues: Record<string, string>;
  onChange: (value: string) => void;
}

export default function AccountField({
  field, rawValue, editable, visualState, requiredEmpty, contextValues, onChange,
}: Props) {
  const value = rawValue == null || String(rawValue) === "0" ? "" : String(rawValue);
  const displayValue = useReferencedValue({ field, value });
  const [open, setOpen] = useState(false);
  const endpoint = field.reference?.endpoint;

  return (
    <>
      <TextField
        label={field.name}
        value={value ? displayValue : ""}
        fullWidth
        required={field.ismandatory}
        sx={getFieldStateSx(visualState, requiredEmpty)}
        slotProps={{
          inputLabel: { shrink: true },
          input: {
            readOnly: true,
            endAdornment: (
              <InputAdornment position="end">
                {!field.ismandatory && editable && value && (
                  <Tooltip title="Quitar combinación">
                    <IconButton aria-label="Quitar combinación" onClick={() => onChange("")}>
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
                <Tooltip title="Seleccionar combinación contable">
                  <span>
                    <IconButton
                      edge="end"
                      aria-label="Seleccionar combinación contable"
                      disabled={!editable || !endpoint}
                      onClick={() => setOpen(true)}
                    >
                      <AccountBalanceOutlinedIcon />
                    </IconButton>
                  </span>
                </Tooltip>
              </InputAdornment>
            ),
          },
        }}
      />
      {open && editable && endpoint && (
        <AccountDialog
          key={value}
          title={field.name}
          endpoint={endpoint}
          combinationId={value}
          contextValues={contextValues}
          onClose={() => setOpen(false)}
          onAccept={(id) => {
            setOpen(false);
            onChange(id);
          }}
        />
      )}
    </>
  );
}
