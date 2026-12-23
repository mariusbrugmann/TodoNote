import { TooltipProvider } from "@radix-ui/react-tooltip";
import { Undo2, X } from "lucide-react";
import * as React from "react";
import { Board } from "@/components/Board";
import { CalendarView } from "@/components/CalendarView";
import { Header } from "@/components/Header";
import { NotePage } from "@/components/NotePage";
import { Button, IconButton, Tooltip } from "@/components/ui";
import { followAccent } from "@/lib/accent";
import {
  closeCard,
  createProject,
  dismissNotice,
  setView,
  shownCard,
  start,
  toggleList,
  undo,
  useStore,
} from "@/lib/store";
import { VIEWS } from "@/lib/types";
import { cn, shortcut } from "@/lib/utils";

let started = false;

export function App() {
  const ready = useStore((s) => s.ready);
  const fatal = useStore((s) => s.fatal);
  const projectId = useStore((s) => s.projectId);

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
      <main className="relative isolate h-full">{projectId === null ? <Welcome /> : <Project key={projectId} />}</main>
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
        toggleList();
      } else if (mod && VIEWS[Number(e.key) - 1] && !inDialog && useStore.getState().projectId !== null) {
        e.preventDefault();
        setView(VIEWS[Number(e.key) - 1]);
      } else if (e.key === "Escape" && !inDialog) {
        closeCard();
      }
    };
    // The webview's own menu (Reload, Save as…) only makes sense in text fields.
    const onMenu = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("input, textarea, .ProseMirror")) e.preventDefault();
    };
    // A file dropped next to the notepad must not replace the whole app.
    const onFile = (e: DragEvent) => {
      if (!(e.target as HTMLElement).closest?.(".ProseMirror")) e.preventDefault();
    };
    window.addEventListener("dragover", onFile);
    window.addEventListener("drop", onFile);
    window.addEventListener("keydown", onKey);
    window.addEventListener("contextmenu", onMenu);
    return () => {
      window.removeEventListener("dragover", onFile);
      window.removeEventListener("drop", onFile);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("contextmenu", onMenu);
    };
  }, []);
}

function Project() {
  const view = useStore((s) => s.view);
  const listOpen = useStore((s) => s.listOpen);
  const loaded = useStore((s) => s.columns.length > 0);
  const card = useStore(shownCard);
  const page = card && <NotePage key={card.id} card={card} />;

  if (view === "notes") {
    // Without a todo the list is the only way on, so it cannot stay hidden.
    const showList = listOpen || !card;
    return (
      <div className="flex h-full">
        <aside
          aria-label="List"
          inert={!showList}
          className={cn(
            "shrink-0 overflow-hidden border-border bg-side transition-[width] duration-200 ease-out",
            showList ? "w-85 border-r max-[880px]:w-64" : "w-0",
          )}
        >
          <div className="flex h-full w-85 flex-col gap-3 max-[880px]:w-64 [&>header]:w-full">
            <Header />
            <Board list />
          </div>
        </aside>
        {page ||
          (loaded && (
            <div className="m-auto max-w-80 p-6 text-center">
              <h2 className="text-xl font-bold">No todos yet</h2>
              <p className="mt-1.5 leading-relaxed text-muted-foreground">
                Add one to the list. It opens here as a page for your ideas, steps and pictures.
              </p>
            </div>
          ))}
      </div>
    );
  }
  if (page) return page;
  return (
    <div className="flex h-full flex-col gap-3">
      {view === "board" && <div aria-hidden className="grid-backdrop absolute inset-0 -z-10" />}
      <div className="flex items-end justify-between">
        <Header />
        <UndoButton />
      </div>
      {view === "board" ? <Board /> : <CalendarView />}
    </div>
  );
}

function UndoButton() {
  const canUndo = useStore((s) => (s.undo[s.projectId!] ?? []).length > 0);
  return (
    <Tooltip label="Undo move or delete" keys={shortcut("Z")} side="bottom">
      <IconButton label="Undo move or delete" className="mr-4 mb-1" disabled={!canUndo} onClick={() => undo()}>
        <Undo2 />
      </IconButton>
    </Tooltip>
  );
}

function Welcome() {
  const [name, setName] = React.useState("");
  return (
    <form
      className="absolute inset-0 m-auto h-fit w-full max-w-108 p-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) createProject(name);
      }}
    >
      <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em]">What are you working on?</h1>
      <p className="mt-1.5 leading-relaxed text-muted-foreground">
        Name a project. You get To Do, Doing and Done, and a page for notes in every todo.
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
