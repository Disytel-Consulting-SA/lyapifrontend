import { Box, Button } from "@mui/material";
import { useState } from "react";
import type { WindowSchemaField } from "../types/metadata";
import DocumentActionButton from "./DocumentActionButton";
import ProcessButton from "./ProcessButton";
import CreateFromDialog from "./CreateFromDialog";

interface ButtonFieldProps {
  field: WindowSchemaField;
  tableName: string;
  tabId?: number;
  recordId?: string | number;
  disabled?: boolean;
  onProcessed: () => void;
  compact?: boolean;
}

export default function ButtonField({
  field,
  tableName,
  tabId,
  recordId,
  disabled = false,
  onProcessed,
  compact = false,
}: ButtonFieldProps) {

  const buttonType = field.reference?.button_type;

  if (buttonType === "document-action" && recordId !== undefined) {
    return (
      <Box sx={compact ? { display: "inline-flex" } : { marginTop: 2, marginBottom: 1 }}>
        <DocumentActionButton
          tableName={tableName}
          recordId={recordId}
          disabled={disabled}
          onProcessed={onProcessed}
        />
      </Box>
    );
  }

  if (buttonType === "create-from" && tabId !== undefined && recordId !== undefined) {
    const id = Number(recordId);
    return (
      <Box sx={compact ? { display: "inline-flex" } : { marginTop: 2, marginBottom: 1 }}>
        <CreateFromButton key={`${tabId}:${id}`} tabId={tabId} recordId={id}
          label={field.name} disabled={disabled || !Number.isInteger(id) || id <= 0}
          onProcessed={onProcessed} />
      </Box>
    );
  }

  if (buttonType === "process" && field.reference?.process_id !== undefined) {
    return (
      <Box sx={compact ? { display: "inline-flex" } : { marginTop: 2, marginBottom: 1 }}>
        <ProcessButton processId={field.reference.process_id} label={field.name} tableName={tableName} recordId={recordId} disabled={disabled} onProcessed={onProcessed} />
      </Box>
    );
  }

  return (
    <Box sx={compact ? { display: "inline-flex" } : { marginTop: 2, marginBottom: 1 }}>
      <Button variant="contained" size="small" disabled>
        {field.name}
      </Button>
    </Box>
  );
}

function CreateFromButton({ tabId, recordId, label, disabled, onProcessed }: {
  tabId: number;
  recordId: number;
  label: string;
  disabled: boolean;
  onProcessed: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="contained" size="small" disabled={disabled} onClick={() => setOpen(true)}>{label}</Button>
      {open && <CreateFromDialog title={label} tabId={tabId} recordId={recordId}
        onClose={() => setOpen(false)} onProcessed={onProcessed} />}
    </>
  );
}
