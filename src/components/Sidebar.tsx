import { MoreHorizontal, PanelLeftClose, Pencil, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import {
  createProject,
  deleteProject,
  openProject,
  renameProject,
  toggleSidebar,
  useStore,
} from "@/lib/store";
import type { Project } from "@/lib/types";
import { cn, shortcut } from "@/lib/utils";
import { TrashDialog } from "./TrashDialog";
import {
  Button,
  Dialog,
  IconButton,
  MenuContent,
  MenuItem,
  MenuRoot,
  MenuTrigger,
  NameField,
  Tooltip,
} from "./ui";

export function Sidebar() {
  const open = useStore((s) => s.sidebarOpen);
  const projects = useStore((s) => s.projects);
  const [adding, setAdding] = React.useState(false);
  const [trash, setTrash] = React.useState(false);

  return (
    <aside
      aria-label="Projects"
      inert={!open}
      className={cn(
        "shrink-0 overflow-hidden border-border bg-panel transition-[width] duration-200 ease-out",
        open ? "w-58 border-r" : "w-0",
      )}
    >
      <div className="flex h-full w-58 flex-col p-3">
        <div className="flex h-8 items-center justify-between pl-2">
          <h2 className="text-[13px] font-semibold">Projects</h2>
          <Tooltip label="Hide projects" keys={shortcut("\\")} side="right">
            <IconButton label="Hide projects" onClick={toggleSidebar}>
              <PanelLeftClose />
            </IconButton>
          </Tooltip>
        </div>

        <ul className="mt-2 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-0.5">
          {projects.map((p) => (
            <ProjectRow key={p.id} project={p} />
          ))}
          <li className="mt-0.5">
            {adding ? (
              <NameField
                label="Project name"
                placeholder="Project name"
                onSave={createProject}
                onClose={() => setAdding(false)}
              />
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="flex h-8 w-full items-center gap-2 rounded-[8px] px-2 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Plus aria-hidden className="size-4" />
                New project
              </button>
            )}
          </li>
        </ul>

        <button
          type="button"
          onClick={() => setTrash(true)}
          className="flex h-8 items-center gap-2 rounded-[8px] px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <Trash2 aria-hidden className="size-4" />
          Trash
        </button>
      </div>
      {trash && <TrashDialog onClose={() => setTrash(false)} />}
    </aside>
  );
}

function ProjectRow({ project }: { project: Project }) {
  const current = useStore((s) => s.projectId === project.id);
  const [renaming, setRenaming] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  if (renaming) {
    return (
      <li>
        <NameField
          label="Project name"
          initial={project.name}
          onSave={(name) => renameProject(project.id, name)}
          onClose={() => setRenaming(false)}
        />
      </li>
    );
  }

  return (
    <li
      className={cn(
        "group relative flex items-center rounded-[8px] pr-0.5 transition-colors hover:bg-accent",
        current &&
          "bg-accent before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-brand",
      )}
    >
      <button
        type="button"
        aria-current={current ? "page" : undefined}
        onClick={() => openProject(project.id)}
        onDoubleClick={() => setRenaming(true)}
        className={cn(
          "h-8 min-w-0 flex-1 truncate rounded-[8px] px-3 text-left text-[13px]",
          current && "font-medium",
        )}
      >
        {project.name}
      </button>
      <MenuRoot>
        <MenuTrigger asChild>
          <IconButton
            label={`Options for ${project.name}`}
            className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
          >
            <MoreHorizontal />
          </IconButton>
        </MenuTrigger>
        {/* Focus would otherwise jump back to the button and close the name field. */}
        <MenuContent onCloseAutoFocus={(e) => e.preventDefault()}>
          <MenuItem onSelect={() => setRenaming(true)}>
            <Pencil /> Rename
          </MenuItem>
          <MenuItem danger onSelect={() => setDeleting(true)}>
            <Trash2 /> Delete project
          </MenuItem>
        </MenuContent>
      </MenuRoot>
      {deleting && (
        <Dialog
          title={`Delete “${project.name}”?`}
          description="Its columns, todos and notes are deleted for good, including any in the trash. This can't be undone."
          onClose={() => setDeleting(false)}
        >
          <div className="mt-5 flex justify-end gap-2">
            <Button onClick={() => setDeleting(false)}>Cancel</Button>
            <Button tone="danger" onClick={() => deleteProject(project.id)}>
              Delete project
            </Button>
          </div>
        </Dialog>
      )}
    </li>
  );
}
