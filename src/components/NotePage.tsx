import { ArrowLeft, Flag, PanelLeftClose, PanelLeftOpen, Trash2 } from "lucide-react";
import * as Popover from "@radix-ui/react-popover";
import * as React from "react";
import {
  closeCard,
  editCard,
  moveCard,
  recordMove,
  slotOf,
  toggleList,
  trashCard,
  useStore,
} from "@/lib/store";
import { COLORS, titleOf, type Card, type Priority } from "@/lib/types";
import { cn, shortcut } from "@/lib/utils";
import { Checklist } from "./Checklist";
import { DueDate } from "./DueDate";
import { LinkBar, NoteEditor, Toolbar, useNoteEditor } from "./RichTextEditor";
import { Button, CHIP, IconButton, MenuContent, MenuItem, MenuRoot, MenuTrigger, Select, Tooltip } from "./ui";

/** A todo as one page: title, details, steps and the notepad below them. */
export function NotePage({ card }: { card: Card }) {
  const columns = useStore((s) => s.columns);
  const saving = useStore((s) => s.saving);
  const view = useStore((s) => s.view);
  const listOpen = useStore((s) => s.listOpen);
  const finished = !!columns.find((c) => c.id === card.columnId)?.isDone;
  const [linking, setLinking] = React.useState(false);
  const editor = useNoteEditor({ content: card.note, onChange: (note) => editCard(card.id, { note }) });

  const changeColumn = (columnId: number) => {
    const from = slotOf(card.id)!;
    const index = useStore.getState().cards.filter((c) => c.columnId === columnId).length;
    moveCard(card.id, { columnId, index });
    recordMove(card.id, from);
  };

  return (
    <article
      aria-label={`Notepad for ${titleOf(card)}`}
      data-note={card.color}
      className="flex h-full min-w-0 flex-1 flex-col bg-background"
    >
      <div className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-1 gap-y-0.5 px-4 py-2">
        {view === "notes" ? (
          <Tooltip label={listOpen ? "Hide the list" : "Show the list"} keys={shortcut("\\")} side="bottom">
            <IconButton label={listOpen ? "Hide the list" : "Show the list"} onClick={toggleList}>
              {listOpen ? <PanelLeftClose /> : <PanelLeftOpen />}
            </IconButton>
          </Tooltip>
        ) : (
          <Button className="flex items-center gap-1.5 px-2" onClick={closeCard}>
            <ArrowLeft aria-hidden className="size-4" />
            {view === "board" ? "Board" : "Calendar"}
          </Button>
        )}
        <Select
          aria-label="Column"
          value={card.columnId}
          onChange={(e) => changeColumn(Number(e.target.value))}
          className="max-w-44 bg-transparent text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          {columns.map((c) => (
            <option key={c.id} value={c.id} className="bg-popup text-foreground">
              {c.name}
            </option>
          ))}
        </Select>
        <span role="status" className={cn("text-xs text-muted-foreground", !saving && "sr-only")}>
          {saving ? "Saving…" : "Saved"}
        </span>
        <div className="ml-auto flex items-center">
          <Toolbar editor={editor} onLink={() => setLinking(true)} />
          <Tooltip label="Move to trash" side="bottom">
            <IconButton label="Move to trash" className="ml-2" onClick={() => trashCard(card.id)}>
              <Trash2 />
            </IconButton>
          </Tooltip>
        </div>
      </div>
      {linking && <LinkBar editor={editor} onClose={() => setLinking(false)} />}

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-172 flex-col px-8 pt-6">
          <Title card={card} />
          <div className="mt-3 mb-5 flex flex-wrap gap-x-4">
            <DueDate value={card.due} finished={finished} onChange={(due) => editCard(card.id, { due })} />
            <PriorityPicker value={card.priority} onChange={(priority) => editCard(card.id, { priority })} />
            <ColorPicker card={card} />
          </div>
          <Checklist card={card} />
          <NoteEditor editor={editor} />
        </div>
      </div>
    </article>
  );
}

function Title({ card }: { card: Card }) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  React.useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => {
      el.style.height = "0";
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    const watcher = new ResizeObserver(fit);
    watcher.observe(el.parentElement!);
    return () => watcher.disconnect();
  }, [card.title]);
  return (
    <textarea
      ref={ref}
      aria-label="Title"
      placeholder="Untitled"
      rows={1}
      maxLength={300}
      value={card.title}
      onChange={(e) => editCard(card.id, { title: e.target.value.replace(/\n/g, " ") })}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      className="block w-full shrink-0 resize-none overflow-hidden bg-transparent text-[34px] leading-[1.15] font-bold tracking-[-0.025em] outline-none placeholder:text-muted-foreground"
    />
  );
}

const PRIORITIES: [Priority | null, string][] = [
  ["high", "High"],
  ["medium", "Medium"],
  ["low", "Low"],
  [null, "None"],
];

function PriorityPicker({
  value,
  onChange,
}: {
  value: Priority | null;
  onChange: (p: Priority | null) => void;
}) {
  const label = PRIORITIES.find(([key]) => key === value)![1];
  return (
    <MenuRoot>
      <MenuTrigger
        aria-label={`Priority: ${label}`}
        className={cn(CHIP, value === "high" && "text-foreground")}
      >
        <Flag aria-hidden fill={value === "high" ? "currentColor" : "none"} />
        {value ? label : "Priority"}
      </MenuTrigger>
      <MenuContent align="start">
        {PRIORITIES.map(([key, name]) => (
          <MenuItem key={name} onSelect={() => onChange(key)}>
            <Flag fill={key === "high" ? "currentColor" : "none"} className={cn(!key && "invisible")} />
            {name}
          </MenuItem>
        ))}
      </MenuContent>
    </MenuRoot>
  );
}

function ColorPicker({ card }: { card: Card }) {
  return (
    <Popover.Root>
      <Popover.Trigger aria-label={`Color: ${card.color}`} className={CHIP}>
        <span aria-hidden className="h-4 w-1 rounded-full bg-note" />
        Color
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          collisionPadding={10}
          aria-label="Pick a color"
          className="z-60 flex animate-pop gap-2.5 rounded-[12px] border border-border bg-popup p-3 shadow-xl outline-none"
        >
          {COLORS.map((color) => (
            <Popover.Close
              key={color}
              aria-pressed={card.color === color}
              aria-label={color}
              data-note={color}
              onClick={() => editCard(card.id, { color })}
              className={cn(
                "size-6 rounded-full bg-note",
                card.color === color && "ring-2 ring-foreground ring-offset-2 ring-offset-popup",
              )}
            />
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
