import { AnimatePresence, LayoutGroup, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { Plus } from "lucide-react";
import * as Context from "@radix-ui/react-context-menu";
import * as React from "react";
import { createCard, createColumn, moveCard, openCard, recordMove, shownCard, slotOf, useStore } from "@/lib/store";
import { titleOf, type Card, type Slot } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CardFace } from "./CardFace";
import { CardMenu } from "./CardMenu";
import { ColumnHeader } from "./ColumnHeader";
import { NameField } from "./ui";

/*
  Drag and drop, adapted from the Liro UI Kanban Board on 21st.dev. The same
  code draws the board, with columns side by side, and the list in the notes
  view, with the columns under each other.

  It uses raw pointer events. The held card leaves its list and follows the
  pointer, and a gap opens where it would land. Card midpoints are measured
  once, when the drag starts, as if the held card were already gone. Measuring
  during the drag would let the moving gap change its own answer and flicker.

  From the keyboard: Enter opens a card, Space picks it up, arrows move it,
  Space drops it and Escape puts it back.
*/

const DRAG_THRESHOLD = 5;
const FLOW = { type: "spring", stiffness: 420, damping: 36, mass: 0.9 } as const;
const LIFT = { type: "spring", stiffness: 520, damping: 34, mass: 0.7 } as const;

type Drag = { id: number; width: number; height: number; offsetX: number; offsetY: number };

export function Board({ list: asList = false }: { list?: boolean }) {
  const columns = useStore((s) => s.columns);
  const cards = useStore((s) => s.cards);
  const openId = useStore((s) => shownCard(s)?.id);
  const still = !!useReducedMotion();

  const [drag, setDrag] = React.useState<Drag | null>(null);
  const [slot, setSlot] = React.useState<Slot | null>(null);
  const [held, setHeld] = React.useState<{ id: number; from: Slot } | null>(null);
  const [message, setMessage] = React.useState("");
  const [addingTo, setAddingTo] = React.useState<number | null>(null);
  const [addingColumn, setAddingColumn] = React.useState(false);
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const track = React.useRef<HTMLDivElement>(null);
  const lists = React.useRef(new Map<number, HTMLDivElement>());
  const columnEls = React.useRef(new Map<number, HTMLElement>());
  const cardEls = React.useRef(new Map<number, HTMLElement>());
  const stopDrag = React.useRef<(() => void) | null>(null);

  React.useEffect(() => () => stopDrag.current?.(), []);

  // Moving to another column re-creates the card, so give it focus again.
  React.useEffect(() => {
    if (!held) return;
    const el = cardEls.current.get(held.id);
    if (el && document.activeElement !== el) el.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [cards, held]);

  /** Card midpoints in each list, measured from the top of its content. */
  const measure = (dragged: number) => {
    const result = new Map<number, number[]>();
    lists.current.forEach((list, columnId) => {
      const top = list.getBoundingClientRect().top - list.scrollTop;
      let removed = 0;
      const middles: number[] = [];
      list.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (Number(el.dataset.card) === dragged) removed = r.height + (asList ? 1 : 8);
        else middles.push(r.top - top - removed + r.height / 2);
      });
      result.set(columnId, middles);
    });
    return result;
  };

  const press = (e: React.PointerEvent<HTMLElement>, id: number) => {
    if (e.button !== 0 || stopDrag.current) return;
    drop();
    const start = { x: e.clientX, y: e.clientY };
    const pointer = { ...start };
    const box = e.currentTarget.getBoundingClientRect();
    const from = slotOf(id)!;
    let target = from;
    let middles: Map<number, number[]> | null = null;
    let frame = 0;

    const locate = (): Slot => {
      let columnId = target.columnId;
      let nearest = Infinity;
      columnEls.current.forEach((el, key) => {
        const r = el.getBoundingClientRect();
        const distance = asList
          ? Math.max(r.top - pointer.y, pointer.y - r.bottom, 0)
          : Math.max(r.left - pointer.x, pointer.x - r.right, 0);
        if (distance < nearest) {
          nearest = distance;
          columnId = key;
        }
      });
      const list = lists.current.get(columnId);
      const points = middles!.get(columnId) ?? [];
      if (!list) return target;
      const at = pointer.y - list.getBoundingClientRect().top + list.scrollTop;
      const before = points.findIndex((middle) => at < middle);
      return { columnId, index: before < 0 ? points.length : before };
    };

    const retarget = () => {
      const next = locate();
      if (next.columnId === target.columnId && next.index === target.index) return;
      target = next;
      setSlot(next);
    };

    /** Scrolls the board or a long column while the pointer rests near an edge. */
    const tick = () => {
      const speed = (at: number, low: number, high: number) =>
        at < low + 56 ? -10 : at > high - 56 ? 10 : 0;
      const board = track.current;
      const list = lists.current.get(target.columnId);
      if (board) {
        const r = board.getBoundingClientRect();
        if (asList) board.scrollTop += speed(pointer.y, r.top, r.bottom);
        else board.scrollLeft += speed(pointer.x, r.left, r.right);
      }
      if (list && list.scrollHeight > list.clientHeight) {
        const r = list.getBoundingClientRect();
        list.scrollTop += speed(pointer.y, r.top, r.bottom);
      }
      retarget();
      frame = requestAnimationFrame(tick);
    };

    const onMove = (ev: PointerEvent) => {
      pointer.x = ev.clientX;
      pointer.y = ev.clientY;
      if (!middles) {
        if (Math.hypot(pointer.x - start.x, pointer.y - start.y) < DRAG_THRESHOLD) return;
        middles = measure(id);
        setDrag({
          id,
          width: box.width,
          height: box.height,
          offsetX: start.x - box.left,
          offsetY: start.y - box.top,
        });
        setSlot(from);
        frame = requestAnimationFrame(tick);
      }
      x.set(pointer.x - (start.x - box.left));
      y.set(pointer.y - (start.y - box.top));
      retarget();
    };

    const finish = (keep: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey, true);
      cancelAnimationFrame(frame);
      stopDrag.current = null;
      if (!middles) return;
      if (keep) {
        moveCard(id, target);
        recordMove(id, from);
      }
      setDrag(null);
      setSlot(null);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (ev: KeyboardEvent) => {
      if (!middles) return;
      // Nothing else should react to keys while a card is in the air.
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.key === "Escape") finish(false);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey, true);
    stopDrag.current = onCancel;
  };

  const drop = () => {
    if (!held) return;
    recordMove(held.id, held.from);
    setHeld(null);
  };

  const onKeyDown = (e: React.KeyboardEvent, card: Card) => {
    const at = slotOf(card.id);
    if (!at) return;
    const place = (s: Slot) => `${columns.find((c) => c.id === s.columnId)?.name}, position ${s.index + 1}`;

    if (e.key === "Enter" && !held) {
      e.preventDefault();
      openCard(card.id);
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (held) {
        drop();
        setMessage(`Dropped ${titleOf(card)} in ${place(at)}.`);
      } else {
        setHeld({ id: card.id, from: at });
        setMessage(`Picked up ${titleOf(card)}. Use the arrow keys to move it.`);
      }
    } else if (held && e.key === "Escape") {
      e.preventDefault();
      moveCard(card.id, held.from);
      setHeld(null);
      setMessage(`${titleOf(card)} is back where it was.`);
    } else if (held && e.key.startsWith("Arrow")) {
      e.preventDefault();
      const count = (id: number) => cards.filter((c) => c.columnId === id).length;
      const column = columns.findIndex((c) => c.id === at.columnId);
      let to: Slot = at;
      if (e.key === "ArrowUp") to = { ...at, index: Math.max(0, at.index - 1) };
      if (e.key === "ArrowDown") to = { ...at, index: Math.min(count(at.columnId) - 1, at.index + 1) };
      const side =
        e.key === "ArrowLeft" ? columns[column - 1] : e.key === "ArrowRight" ? columns[column + 1] : null;
      if (side) to = { columnId: side.id, index: Math.min(at.index, count(side.id)) };
      // In the list, going past the end of a group enters the next one.
      const above = columns[column - 1];
      const below = columns[column + 1];
      if (asList && above && e.key === "ArrowUp" && at.index === 0)
        to = { columnId: above.id, index: count(above.id) };
      if (asList && below && e.key === "ArrowDown" && at.index === count(at.columnId) - 1)
        to = { columnId: below.id, index: 0 };
      moveCard(card.id, to);
      setMessage(`${titleOf(card)} is in ${place(to)}.`);
    }
  };

  const dragged = drag && cards.find((c) => c.id === drag.id);

  return (
    <div className="min-h-0 flex-1 select-none">
      <motion.div
        ref={track}
        layoutScroll
        role="group"
        aria-label={asList ? "Todos" : "Board"}
        className={cn(
          "flex h-full",
          asList ? "flex-col gap-4 overflow-x-hidden overflow-y-auto px-3.5 pb-6" : "items-start gap-5 overflow-x-auto px-5.5 pb-4",
        )}
      >
        <LayoutGroup>
          {columns.map((column, i) => {
            const shown = cards.filter((c) => c.columnId === column.id && c.id !== drag?.id);
            const gapAt = drag && slot?.columnId === column.id ? slot.index : -1;
            return (
              <section
                key={column.id}
                aria-label={column.name}
                data-column={column.id}
                ref={(el) => {
                  if (el) columnEls.current.set(column.id, el);
                  return () => void columnEls.current.delete(column.id);
                }}
                className={cn(
                  "flex shrink-0 flex-col",
                  !asList && "max-h-full w-[284px]",
                )}
              >
                <ColumnHeader
                  column={column}
                  index={i}
                  count={shown.length + (gapAt < 0 ? 0 : 1)}
                  asList={asList}
                  onAdd={() => setAddingTo(column.id)}
                />
                <motion.div
                  layoutScroll
                  ref={(el) => {
                    if (el) lists.current.set(column.id, el);
                    return () => void lists.current.delete(column.id);
                  }}
                  className={cn(
                    "relative flex min-h-2 flex-col",
                    // The list scrolls as a whole, a board column on its own.
                    asList ? "gap-px" : "-mx-1 gap-2 overflow-x-hidden overflow-y-auto p-1",
                  )}
                >
                  {shown.map((card, n) => (
                    <Context.Root key={card.id}>
                      {gapAt === n && <Gap height={drag!.height} />}
                      <Context.Trigger asChild>
                        <motion.div
                          ref={(el) => {
                            if (el) cardEls.current.set(card.id, el);
                            return () => void cardEls.current.delete(card.id);
                          }}
                          layout="position"
                          transition={still ? { duration: 0 } : FLOW}
                          data-card={card.id}
                          tabIndex={0}
                          role="button"
                          aria-current={asList && openId === card.id ? "true" : undefined}
                          aria-roledescription="Draggable todo"
                          aria-label={`${titleOf(card)}. Enter opens it, Space picks it up.`}
                          onPointerDown={(e) => press(e, card.id)}
                          onClick={() => openCard(card.id)}
                          onKeyDown={(e) => onKeyDown(e, card)}
                          onBlur={(e) => e.relatedTarget && drop()}
                          className={cn(
                            "shrink-0 cursor-grab touch-none rounded-[9px]",
                            held?.id === card.id && "ring-2 ring-ring",
                          )}
                        >
                          <CardFace
                            card={card}
                            finished={column.isDone}
                            row={asList}
                            open={asList && openId === card.id}
                          />
                        </motion.div>
                      </Context.Trigger>
                      <CardMenu card={card} />
                    </Context.Root>
                  ))}
                  {gapAt >= shown.length && <Gap height={drag!.height} />}
                </motion.div>
                <AddCard
                  columnId={column.id}
                  open={addingTo === column.id}
                  // In the list only the first group spells it out. The others have a plus.
                  hidden={asList && i > 0}
                  onOpen={() => setAddingTo(column.id)}
                  onClose={() => setAddingTo((id) => (id === column.id ? null : id))}
                  onAdded={() => {
                    const list = lists.current.get(column.id);
                    list?.lastElementChild?.scrollIntoView({ block: "nearest" });
                  }}
                />
              </section>
            );
          })}
        </LayoutGroup>

        <div className={cn("w-[200px] shrink-0", asList && "hidden")}>
          {addingColumn ? (
            <NameField
              label="Column name"
              placeholder="Column name"
              className="h-9"
              onSave={async (name) => {
                await createColumn(name);
                requestAnimationFrame(() => {
                  const board = track.current;
                  board?.scrollTo({ left: board.scrollWidth });
                });
              }}
              onClose={() => setAddingColumn(false)}
            />
          ) : (
            <button
              type="button"
              onClick={() => setAddingColumn(true)}
              className="flex h-9 w-full items-center gap-2 rounded-[9px] px-2 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Plus aria-hidden className="size-4" />
              Add column
            </button>
          )}
        </div>
      </motion.div>

      <AnimatePresence>
        {drag && dragged && (
          <motion.div
            style={{ x, y, width: drag.width, transformOrigin: `${drag.offsetX}px ${drag.offsetY}px` }}
            initial={{ scale: 1, rotate: 0 }}
            animate={still ? {} : { scale: 1.03, rotate: 1.6 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={LIFT}
            className="pointer-events-none fixed top-0 left-0 z-50"
          >
            <CardFace
              card={dragged}
              finished={columns.find((c) => c.id === dragged.columnId)?.isDone}
              floating
            />
          </motion.div>
        )}
      </AnimatePresence>
      <p className="sr-only" role="status">
        {message}
      </p>
    </div>
  );
}

function Gap({ height }: { height: number }) {
  return (
    <div
      data-gap
      style={{ height }}
      className="shrink-0 animate-pop rounded-[9px] border border-dashed border-brand bg-brand/10"
    />
  );
}

type AddCardProps = {
  columnId: number;
  open: boolean;
  hidden: boolean;
  onOpen: () => void;
  onClose: () => void;
  onAdded: () => void;
};

function AddCard({ columnId, open, hidden, onOpen, onClose, onAdded }: AddCardProps) {
  const [title, setTitle] = React.useState("");

  const add = async () => {
    const name = title.trim();
    if (!name) return;
    setTitle("");
    await createCard(columnId, name);
    requestAnimationFrame(onAdded);
  };

  if (!open && hidden) return null;
  if (!open) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="mt-1 flex h-9 shrink-0 items-center gap-2 rounded-[9px] px-2 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <Plus aria-hidden className="size-4" />
        Add todo
      </button>
    );
  }
  return (
    <input
      autoFocus
      aria-label="New todo"
      placeholder="What needs doing? Enter adds it"
      value={title}
      maxLength={300}
      onChange={(e) => setTitle(e.target.value)}
      onBlur={() => {
        add();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) add();
        if (e.key === "Escape") {
          e.preventDefault();
          setTitle("");
          onClose();
        }
      }}
      className="mt-1 h-9 shrink-0 rounded-[9px] border border-input bg-card px-2.5 text-[13px] placeholder:text-muted-foreground"
    />
  );
}
