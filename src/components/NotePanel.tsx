import { Flag, Trash2, X } from "lucide-react";
import * as React from "react";
import { editCard, moveCard, openCard, recordMove, slotOf, trashCard, useStore } from "@/lib/store";
import { COLORS, titleOf, type Card, type Priority } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Checklist } from "./Checklist";
import { DueDate } from "./DueDate";
import { RichTextEditor } from "./RichTextEditor";
import { IconButton, Select, Tooltip } from "./ui";

export function NotePanel({ card }: { card: Card }) {
  const columns = useStore((s) => s.columns);
  const saving = useStore((s) => s.saving);

  const changeColumn = (columnId: number) => {
    const from = slotOf(card.id)!;
    const index = useStore.getState().cards.filter((c) => c.columnId === columnId).length;
    moveCard(card.id, { columnId, index });
    recordMove(card.id, from);
  };

  return (
    <aside
      aria-label={`Notepad for ${titleOf(card)}`}
      data-note={card.color}
      className="flex w-[min(440px,48vw)] shrink-0 animate-panel flex-col border-l border-border bg-popup"
    >
      <div className="border-b border-border px-5 pt-3 pb-4">
        <div className="-mr-2 flex items-center gap-1">
          <Select
            aria-label="Column"
            value={card.columnId}
            onChange={(e) => changeColumn(Number(e.target.value))}
            className="max-w-44 border border-border bg-card font-medium"
          >
            {columns.map((c) => (
              <option key={c.id} value={c.id} className="bg-card text-foreground">
                {c.name}
              </option>
            ))}
          </Select>
          <span role="status" className="mr-1 ml-auto text-xs text-muted-foreground">
            {saving ? "Saving…" : "Saved"}
          </span>
          <Tooltip label="Move to trash" side="bottom">
            <IconButton label="Move to trash" onClick={() => trashCard(card.id)}>
              <Trash2 />
            </IconButton>
          </Tooltip>
          <Tooltip label="Close" keys="Esc" side="bottom">
            <IconButton label="Close notepad" onClick={() => openCard(null)}>
              <X />
            </IconButton>
          </Tooltip>
        </div>
        <div className="mt-3 flex gap-3">
          <span aria-hidden className="w-1 shrink-0 rounded-full bg-note transition-colors" />
          <Title card={card} />
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">
        <div className="flex flex-col gap-2.5 text-[13px]">
          <Row label="Color">
            <div role="radiogroup" aria-label="Color" className="flex gap-2.5">
              {COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  role="radio"
                  aria-checked={card.color === color}
                  aria-label={color}
                  data-note={color}
                  onClick={() => editCard(card.id, { color })}
                  className={cn(
                    "size-5 rounded-full bg-note",
                    card.color === color && "ring-2 ring-foreground ring-offset-2 ring-offset-popup",
                  )}
                />
              ))}
            </div>
          </Row>
          <Row label="Due date">
            <DueDate value={card.due} onChange={(due) => editCard(card.id, { due })} />
          </Row>
          <Row label="Priority">
            <PriorityPicker value={card.priority} onChange={(priority) => editCard(card.id, { priority })} />
          </Row>
        </div>

        <Checklist card={card} />

        <section>
          <h3 className="mb-2 text-[13px] font-semibold">Notes</h3>
          <RichTextEditor
            defaultValue={card.note}
            label="Notes"
            placeholder="Write down ideas, links, anything…"
            minHeight={260}
            onChange={(note) => editCard(card.id, { note })}
          />
        </section>
      </div>
    </aside>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-8 items-center">
      <span className="w-24 shrink-0 text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

function Title({ card }: { card: Card }) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  React.useLayoutEffect(() => {
    const el = ref.current!;
    el.style.height = "0";
    el.style.height = `${el.scrollHeight}px`;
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
      className="block max-h-40 w-full resize-none rounded-[6px] bg-transparent px-1 text-xl leading-snug font-semibold placeholder:text-muted-foreground"
    />
  );
}

const PRIORITIES: [Priority | null, string][] = [
  [null, "None"],
  ["low", "Low"],
  ["medium", "Medium"],
  ["high", "High"],
];

function PriorityPicker({
  value,
  onChange,
}: {
  value: Priority | null;
  onChange: (p: Priority | null) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Priority" className="flex rounded-[9px] bg-muted p-0.5">
      {PRIORITIES.map(([key, label]) => (
        <button
          key={label}
          type="button"
          role="radio"
          aria-checked={value === key}
          onClick={() => onChange(key)}
          className={cn(
            "flex h-7 items-center gap-1 rounded-[7px] px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground",
            value === key && "bg-brand text-brand-foreground hover:text-brand-foreground",
          )}
        >
          {key === "high" && <Flag aria-hidden className="size-3" fill="currentColor" />}
          {label}
        </button>
      ))}
    </div>
  );
}
