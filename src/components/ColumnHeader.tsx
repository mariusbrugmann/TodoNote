import { ArrowLeft, ArrowRight, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import * as React from "react";
import { deleteColumn, moveColumn, updateColumn, useStore } from "@/lib/store";
import type { Column } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  Button,
  Dialog,
  IconButton,
  MenuCheck,
  MenuContent,
  MenuItem,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
  NameField,
  Select,
} from "./ui";

const DOT: Record<string, string> = {
  amber: "bg-amber-500",
  violet: "bg-violet-500",
  emerald: "bg-emerald-500",
  blue: "bg-blue-500",
  rose: "bg-rose-500",
};

export function ColumnHeader({ column, index, count }: { column: Column; index: number; count: number }) {
  const total = useStore((s) => s.columns.length);
  const [renaming, setRenaming] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  if (renaming) {
    return (
      <div className="px-1 pb-1">
        <NameField
          label="Column name"
          initial={column.name}
          onSave={(name) => updateColumn(column.id, { name })}
          onClose={() => setRenaming(false)}
        />
      </div>
    );
  }

  return (
    <header className="flex h-9 shrink-0 items-center gap-2 pr-1 pb-1 pl-2">
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", DOT[column.accent])} />
      <h3 className="truncate text-[13px] font-semibold" onDoubleClick={() => setRenaming(true)}>
        {column.name}
      </h3>
      <span
        aria-label={`${count} todos`}
        className="ml-auto grid h-5 min-w-6 place-items-center rounded-full bg-accent px-1.5 text-xs text-muted-foreground tabular-nums"
      >
        {count}
      </span>
      <MenuRoot>
        <MenuTrigger asChild>
          <IconButton label={`Options for ${column.name}`}>
            <MoreHorizontal />
          </IconButton>
        </MenuTrigger>
        <MenuContent onCloseAutoFocus={(e) => e.preventDefault()}>
          <MenuItem onSelect={() => setRenaming(true)}>
            <Pencil /> Rename
          </MenuItem>
          <MenuItem disabled={index === 0} onSelect={() => moveColumn(column.id, index - 1)}>
            <ArrowLeft /> Move left
          </MenuItem>
          <MenuItem disabled={index === total - 1} onSelect={() => moveColumn(column.id, index + 1)}>
            <ArrowRight /> Move right
          </MenuItem>
          <MenuCheck
            checked={column.isDone}
            onCheckedChange={(isDone) => updateColumn(column.id, { isDone })}
          >
            Todos here are finished
          </MenuCheck>
          <MenuSeparator />
          <MenuItem danger disabled={total === 1} onSelect={() => setDeleting(true)}>
            <Trash2 /> Remove column
          </MenuItem>
        </MenuContent>
      </MenuRoot>
      {deleting && <RemoveColumn column={column} count={count} onClose={() => setDeleting(false)} />}
    </header>
  );
}

function RemoveColumn({ column, count, onClose }: { column: Column; count: number; onClose: () => void }) {
  const columns = useStore((s) => s.columns);
  const others = columns.filter((c) => c.id !== column.id);
  const [target, setTarget] = React.useState(others[0].id);
  return (
    <Dialog
      title={`Remove “${column.name}”?`}
      description={
        count === 0
          ? "It has no todos in it."
          : `Its ${count === 1 ? "todo moves" : `${count} todos move`} to the column you pick.`
      }
      onClose={onClose}
    >
      {count > 0 && (
        <label className="mt-4 grid grid-cols-[auto_1fr] items-center gap-3 text-[13px]">
          Move to
          <Select
            value={target}
            onChange={(e) => setTarget(Number(e.target.value))}
            className="border border-input bg-card"
          >
            {others.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </label>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button tone="danger" onClick={() => deleteColumn(column.id, target)}>
          Remove column
        </Button>
      </div>
    </Dialog>
  );
}
