import { TooltipProvider } from "@radix-ui/react-tooltip";
import { PanelLeftOpen, Undo2, X } from "lucide-react";
import * as React from "react";
import { Board } from "@/components/Board";
import { NotePanel } from "@/components/NotePanel";
import { Sidebar } from "@/components/Sidebar";
import { Button, IconButton, Tooltip } from "@/components/ui";
import { followAccent } from "@/lib/accent";
import { createProject, dismissNotice, openCard, start, toggleSidebar, undo, useStore } from "@/lib/store";
import { cn, shortcut } from "@/lib/utils";

let started = false;

export function App() {
  const ready = useStore((s) => s.ready);
  const fatal = useStore((s) => s.fatal);
  const project = useStore((s) => s.projects.find((p) => p.id === s.projectId));
  const card = useStore((s) => s.cards.find((c) => c.id === s.openCardId));

  React.useEffect(() => {
    if (!started) {
      followAccent();
      start();
    }
    started = true;
  }, []);
  useShortcuts();

  if (fatal) {
    return (
      <main className="grid h-full place-items-center p-10">
        <div className="max-w-120">
          <h1 className="text-lg font-semibold">TodoNote can't open its saved data</h1>
          <p className="mt-2 leading-relaxed text-muted-foreground">
            Nothing has been changed or deleted. Check that the file below exists and isn't locked, then start
            TodoNote again.
          </p>
          <p className="mt-4 rounded-[8px] bg-muted p-3 font-mono text-xs wrap-anywhere select-text">
            {fatal}
          </p>
        </div>
      </main>
    );
  }
  if (!ready) return null;

  return (
    <TooltipProvider delayDuration={400}>
      <div className="relative isolate flex h-full">
        <div aria-hidden className="grid-backdrop absolute inset-0 -z-10" />
        <Sidebar />
        <main className="flex min-w-0 flex-1 flex-col">
          {project ? (
            <>
              <BoardHeader name={project.name} />
              <Board key={project.id} />
            </>
          ) : (
            <Welcome />
          )}
        </main>
        {card && <NotePanel key={card.id} card={card} />}
      </div>
      <NoticeBar />
    </TooltipProvider>
  );
}

function useShortcuts() {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The note editor claims Escape for itself, but it should still close the notepad.
      const inEditor = !!(e.target as HTMLElement).closest?.(".ProseMirror");
      if (e.defaultPrevented && !(e.key === "Escape" && inEditor)) return;
      const mod = e.ctrlKey || e.metaKey;
      const typing = (e.target as HTMLElement).closest?.("input, textarea, [contenteditable=true]");
      const inDialog = document.querySelector("[role=dialog]");
      if (mod && !e.shiftKey && e.key.toLowerCase() === "z" && !typing && !inDialog) {
        e.preventDefault();
        undo();
      } else if (mod && e.key === "\\") {
        e.preventDefault();
        toggleSidebar();
      } else if (e.key === "Escape" && !inDialog) {
        openCard(null);
      }
    };
    // The webview's own menu (Reload, Save as…) only makes sense in text fields.
    const onMenu = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("input, textarea, .ProseMirror")) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("contextmenu", onMenu);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("contextmenu", onMenu);
    };
  }, []);
}

function BoardHeader({ name }: { name: string }) {
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const canUndo = useStore((s) => (s.undo[s.projectId!] ?? []).length > 0);
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 px-5">
      {!sidebarOpen && (
        <Tooltip label="Show projects" keys={shortcut("\\")} side="bottom">
          <IconButton label="Show projects" className="-ml-1.5" onClick={toggleSidebar}>
            <PanelLeftOpen />
          </IconButton>
        </Tooltip>
      )}
      <h1 className="truncate text-[19px] font-semibold tracking-[-0.01em]">{name}</h1>
      <Tooltip label="Undo move or delete" keys={shortcut("Z")} side="bottom">
        <IconButton
          label="Undo move or delete"
          className="ml-auto"
          disabled={!canUndo}
          onClick={() => undo()}
        >
          <Undo2 />
        </IconButton>
      </Tooltip>
    </header>
  );
}

function Welcome() {
  const [name, setName] = React.useState("");
  return (
    <form
      className="m-auto w-full max-w-100 rounded-[14px] border border-border bg-panel p-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) createProject(name);
      }}
    >
      <h1 className="text-xl font-semibold">What are you working on?</h1>
      <p className="mt-1.5 leading-relaxed text-muted-foreground">
        Name a project and it gets its own board with To Do, Doing and Done.
      </p>
      <div className="mt-4 flex gap-2">
        <input
          autoFocus
          aria-label="Project name"
          placeholder="Project name"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-9 min-w-0 flex-1 rounded-[8px] border border-input bg-card px-3 placeholder:text-muted-foreground"
        />
        <Button type="submit" tone="primary" className="h-9" disabled={!name.trim()}>
          Create project
        </Button>
      </div>
    </form>
  );
}

function NoticeBar() {
  const notice = useStore((s) => s.notice);
  React.useEffect(() => {
    if (!notice || notice.error) return;
    const timer = setTimeout(dismissNotice, 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  if (!notice) return null;
  return (
    <div
      key={notice.id}
      role={notice.error ? "alert" : "status"}
      className={cn(
        "fixed bottom-5 left-1/2 z-80 flex max-w-[80vw] -translate-x-1/2 animate-pop items-center gap-1 rounded-[10px] border border-border bg-popup py-1.5 pr-1.5 pl-4 text-[13px] shadow-xl",
        notice.error ? "text-danger" : "",
      )}
    >
      <span className="mr-2 min-w-0 truncate">{notice.text}</span>
      {notice.undo && (
        <Button className="h-7 px-2 font-semibold text-brand" onClick={() => undo()}>
          Undo
        </Button>
      )}
      <IconButton label="Dismiss" onClick={dismissNotice}>
        <X />
      </IconButton>
    </div>
  );
}
