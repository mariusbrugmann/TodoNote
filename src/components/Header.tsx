import { CalendarDays, Check, ChevronDown, Columns3, NotebookText, Pencil, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { createProject, deleteProject, openProject, renameProject, setView, useStore } from "@/lib/store";
import type { View } from "@/lib/types";
import { cn, shortcut } from "@/lib/utils";
import { TrashDialog } from "./TrashDialog";
import {
  Button,
  Dialog,
  MenuContent,
  MenuItem,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
  NameField,
  Tooltip,
} from "./ui";

const TABS: [View, string, React.ReactNode][] = [
  ["notes", "Notes", <NotebookText key="n" />],
  ["board", "Board", <Columns3 key="b" />],
  ["calendar", "Calendar", <CalendarDays key="c" />],
];

/** Sits in the same corner in every view, so switching never moves the tabs. */
export function Header() {
  const view = useStore((s) => s.view);
  return (
    <header className="w-85 shrink-0 px-3.5 pt-3">
      <ProjectMenu />
      <nav aria-label="View" className="mt-2 flex rounded-[10px] bg-muted p-[3px]">
        {TABS.map(([key, label, icon], i) => (
          <Tooltip key={key} label={label} keys={shortcut(String(i + 1))} side="bottom">
            <button
              type="button"
              aria-current={view === key ? "page" : undefined}
              onClick={() => setView(key)}
              className={cn(
                "flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[7px] text-[13px] text-muted-foreground transition-colors hover:text-foreground [&_svg]:size-4",
                view === key && "bg-card font-semibold text-foreground shadow-xs dark:bg-white/12",
              )}
            >
              {icon}
              {label}
            </button>
          </Tooltip>
        ))}
      </nav>
    </header>
  );
}

function ProjectMenu() {
  const projects = useStore((s) => s.projects);
  const current = useStore((s) => s.projects.find((p) => p.id === s.projectId))!;
  const [mode, setMode] = React.useState<"add" | "rename" | "delete" | "trash" | null>(null);
  const close = () => setMode(null);

  if (mode === "add" || mode === "rename") {
    return (
      <NameField
        key={mode}
        label="Project name"
        placeholder="Project name"
        initial={mode === "rename" ? current.name : ""}
        className="h-9 text-[15px]"
        onSave={(name) => (mode === "add" ? createProject(name) : renameProject(current.id, name))}
        onClose={close}
      />
    );
  }

  return (
    <>
      <MenuRoot>
        <MenuTrigger
          aria-label={`Project: ${current.name}`}
          className="flex h-9 max-w-full items-center gap-1.5 rounded-[8px] px-2 text-[17px] font-bold tracking-[-0.01em] transition-colors hover:bg-accent data-[state=open]:bg-accent"
        >
          <span className="truncate">{current.name}</span>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </MenuTrigger>
        {/* Focus would otherwise jump back to the button and close the name field. */}
        <MenuContent align="start" className="w-72" onCloseAutoFocus={(e) => e.preventDefault()}>
          <div className="max-h-[45vh] overflow-y-auto">
            {projects.map((p) => (
              <MenuItem key={p.id} onSelect={() => openProject(p.id)}>
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                {p.id === current.id && <Check aria-label="Open now" />}
              </MenuItem>
            ))}
          </div>
          <MenuItem onSelect={() => setMode("add")}>
            <Plus /> New project
          </MenuItem>
          <MenuSeparator />
          <MenuItem onSelect={() => setMode("rename")}>
            <Pencil /> Rename this project
          </MenuItem>
          <MenuItem onSelect={() => setMode("trash")}>
            <Trash2 /> Open the trash
          </MenuItem>
          <MenuSeparator />
          <MenuItem danger onSelect={() => setMode("delete")}>
            <Trash2 /> Delete this project
          </MenuItem>
        </MenuContent>
      </MenuRoot>
      {mode === "trash" && <TrashDialog onClose={close} />}
      {mode === "delete" && (
        <Dialog
          title={`Delete “${current.name}”?`}
          description="Its columns, todos and notes are deleted for good, including any in the trash. This can't be undone."
          onClose={close}
        >
          <div className="mt-5 flex justify-end gap-2">
            <Button onClick={close}>Cancel</Button>
            <Button
              tone="danger"
              onClick={() => {
                close();
                deleteProject(current.id);
              }}
            >
              Delete project
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
