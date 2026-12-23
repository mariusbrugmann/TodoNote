import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import * as React from "react";
import { fromKey, toKey } from "@/lib/dates";
import { createDueCard, listDue, notify, openFromCalendar, setDue, useStore } from "@/lib/store";
import { titleOf, type DueCard } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button, IconButton, NameField } from "./ui";

const DRAG_THRESHOLD = 5;

type Drag = { card: DueCard; x: number; y: number; over: string | null };

/** Every deadline in a month. Drag a todo to another day to move its deadline. */
export function CalendarView() {
  const projectId = useStore((s) => s.projectId);
  const manyProjects = useStore((s) => s.projects.length > 1);
  // Any change to the open project can change what the calendar shows.
  const changes = useStore((s) => s.cards);
  const [all, setAll] = React.useState<DueCard[]>([]);
  const [everything, setEverything] = React.useState(true);
  const [adding, setAdding] = React.useState<string | null>(null);
  const [drag, setDrag] = React.useState<Drag | null>(null);
  const [month, setMonth] = React.useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const justDragged = React.useRef(false);

  const load = React.useCallback(async () => {
    try {
      setAll(await listDue());
    } catch (e) {
      notify(`The calendar could not be loaded: ${e}`, { error: true });
    }
  }, []);
  React.useEffect(() => void load(), [load, changes]);

  const cards = everything ? all : all.filter((c) => c.projectId === projectId);
  // Weeks start on Monday, and only the weeks this month touches are shown.
  const lead = (month.getDay() + 6) % 7;
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const days = Array.from(
    { length: Math.ceil((lead + length) / 7) * 7 },
    (_, i) => new Date(month.getFullYear(), month.getMonth(), 1 - lead + i),
  );
  const today = toKey(new Date());
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  const reschedule = async (card: DueCard, due: string) => {
    setAll((list) => list.map((c) => (c.id === card.id ? { ...c, due } : c)));
    try {
      await setDue(card.id, due);
      const day = fromKey(due).toLocaleDateString(undefined, { day: "numeric", month: "long" });
      notify(`“${titleOf(card)}” is now due ${day}`);
    } catch (e) {
      notify(`That wasn't saved: ${e}`, { error: true });
      load();
    }
  };

  const press = (e: React.PointerEvent<HTMLElement>, card: DueCard) => {
    if (e.button !== 0) return;
    justDragged.current = false;
    const start = { x: e.clientX, y: e.clientY };
    let over: string | null = null;
    const onMove = (ev: PointerEvent) => {
      if (!justDragged.current && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < DRAG_THRESHOLD)
        return;
      justDragged.current = true;
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      over = el?.closest<HTMLElement>("[data-day]")?.dataset.day ?? null;
      setDrag({ card, x: ev.clientX, y: ev.clientY, over });
    };
    const finish = (keep: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey, true);
      setDrag(null);
      if (keep && over && over !== card.due) reschedule(card, over);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (ev: KeyboardEvent) => {
      if (!justDragged.current) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.key === "Escape") finish(false);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey, true);
  };

  return (
    <section aria-label="Calendar" className="flex min-h-0 flex-1 flex-col select-none">
      <div className="flex h-10 shrink-0 items-center gap-1 px-5.5">
        <h2 aria-live="polite" className="mr-2 text-[22px] font-bold tracking-[-0.02em]">
          {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </h2>
        <IconButton label="Previous month" onClick={() => shift(-1)}>
          <ChevronLeft />
        </IconButton>
        <IconButton label="Next month" onClick={() => shift(1)}>
          <ChevronRight />
        </IconButton>
        <Button
          className="px-2.5 text-muted-foreground"
          onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}
        >
          Today
        </Button>
        {manyProjects && (
          <Button
            aria-pressed={everything}
            className="ml-auto px-2.5 text-muted-foreground"
            onClick={() => setEverything(!everything)}
          >
            {everything ? "Show only this project" : "Show all projects"}
          </Button>
        )}
      </div>
      <div aria-hidden className="mt-2 grid grid-cols-7 border-b border-border">
        {days.slice(0, 7).map((d) => (
          <span key={d.getDay()} className="px-2.5 pb-1.5 text-[12.5px] text-muted-foreground">
            {d.toLocaleDateString(undefined, { weekday: "short" })}
          </span>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-7">
        {days.map((d) => {
          const key = toKey(d);
          const here = cards.filter((c) => c.due === key);
          return (
            <div
              key={key}
              data-day={key}
              role="group"
              aria-label={d.toLocaleDateString(undefined, { dateStyle: "full" })}
              className={cn(
                "group flex min-h-0 min-w-0 flex-col border-r border-b border-border p-1 transition-colors nth-[7n]:border-r-0",
                d.getMonth() !== month.getMonth() && "bg-side",
                drag?.over === key && "bg-brand/15",
              )}
            >
              <div className="flex h-7 shrink-0 items-center justify-between">
                <span
                  className={cn(
                    "grid h-6 min-w-6 place-items-center rounded-full px-1 text-[12.5px] tabular-nums",
                    d.getMonth() !== month.getMonth() && "text-muted-foreground",
                    key === today && "bg-brand font-bold text-brand-foreground",
                  )}
                >
                  {d.getDate()}
                </span>
                <IconButton
                  label={`Add a todo due ${d.toLocaleDateString(undefined, { day: "numeric", month: "long" })}`}
                  className="size-6 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  onClick={() => setAdding(key)}
                >
                  <Plus />
                </IconButton>
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto">
                {adding === key && (
                  <NameField
                    label="New todo"
                    placeholder="What's due?"
                    className="shrink-0"
                    onSave={(title) => createDueCard(title, key)}
                    onClose={() => setAdding(null)}
                  />
                )}
                {here.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    data-note={card.color}
                    data-due-card={card.id}
                    title={manyProjects ? `${titleOf(card)}, ${card.projectName}` : titleOf(card)}
                    onPointerDown={(e) => press(e, card)}
                    onClick={() => !justDragged.current && openFromCalendar(card)}
                    className={cn(
                      "relative w-full shrink-0 touch-none rounded-[6px] py-1 pr-1.5 pl-3.5 text-left text-[12.5px] leading-tight hover:bg-accent",
                      drag?.card.id === card.id && "opacity-40",
                      card.isDone && "text-muted-foreground line-through",
                    )}
                  >
                    <span aria-hidden className="absolute inset-y-1 left-1.5 w-[3px] rounded-full bg-note" />
                    <span className={cn("block truncate", !card.isDone && key < today && "text-danger")}>
                      {titleOf(card)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {drag && (
        <div
          data-note={drag.card.color}
          style={{ left: drag.x + 10, top: drag.y + 8 }}
          className="pointer-events-none fixed z-50 max-w-56 rounded-[8px] border border-brand bg-card py-1.5 pr-3 pl-5 text-[13px] font-medium shadow-xl"
        >
          <span aria-hidden className="absolute inset-y-1.5 left-2 w-[3px] rounded-full bg-note" />
          <span className="block truncate">{titleOf(drag.card)}</span>
        </div>
      )}
    </section>
  );
}
