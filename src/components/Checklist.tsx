import { Check, Plus, X } from "lucide-react";
import * as React from "react";
import { addItem, deleteItem, editItem } from "@/lib/store";
import type { Card } from "@/lib/types";
import { cn } from "@/lib/utils";
import { IconButton } from "./ui";

/** Enter adds a step below, Backspace in an empty step removes it. */
export function Checklist({ card }: { card: Card }) {
  const list = card.checklist;
  const done = list.filter((i) => i.done).length;
  const fields = React.useRef(new Map<number, HTMLInputElement>());
  const [focusId, setFocusId] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (focusId === null) return;
    fields.current.get(focusId)?.focus();
    setFocusId(null);
  }, [focusId]);

  const add = async (index: number) => setFocusId(await addItem(card.id, "", index));

  return (
    <section>
      <div className="flex items-baseline gap-2">
        <h3 className="text-[13px] font-semibold">Checklist</h3>
        {list.length > 0 && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {done}/{list.length}
          </span>
        )}
      </div>
      <ul className="mt-1">
        {list.map((item, i) => (
          <li key={item.id} className="group flex items-center gap-2">
            <button
              type="button"
              role="checkbox"
              aria-checked={item.done}
              aria-label={item.text || "Empty step"}
              onClick={() => editItem(card.id, { ...item, done: !item.done })}
              className={cn(
                "grid size-[18px] shrink-0 place-items-center rounded-[5px] border border-input transition-colors",
                item.done && "border-brand bg-brand text-brand-foreground",
              )}
            >
              {item.done && <Check aria-hidden className="size-3" strokeWidth={3} />}
            </button>
            <input
              ref={(el) => {
                if (el) fields.current.set(item.id, el);
                return () => void fields.current.delete(item.id);
              }}
              aria-label="Step"
              placeholder="Describe this step"
              value={item.text}
              onChange={(e) => editItem(card.id, { ...item, text: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  if (item.text) add(i + 1);
                }
                if (e.key === "Backspace" && !item.text) {
                  e.preventDefault();
                  deleteItem(card.id, item.id);
                  setFocusId(list[i - 1]?.id ?? list[i + 1]?.id ?? null);
                }
              }}
              className={cn(
                "h-8 min-w-0 flex-1 rounded-[6px] bg-transparent px-1 text-[13px] placeholder:text-muted-foreground",
                item.done && "text-muted-foreground line-through",
              )}
            />
            <IconButton
              label={`Remove step ${item.text}`}
              onClick={() => deleteItem(card.id, item.id)}
              className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
            >
              <X />
            </IconButton>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => add(list.length)}
        className="-ml-1.5 flex h-8 items-center gap-2 rounded-[8px] px-2 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <Plus aria-hidden className="size-4" />
        Add step
      </button>
    </section>
  );
}
