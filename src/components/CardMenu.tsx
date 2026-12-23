import * as Context from "@radix-ui/react-context-menu";
import { Check, Pencil, Trash2, X } from "lucide-react";
import * as React from "react";
import { daysFromToday, fromKey, toKey } from "@/lib/dates";
import { editCard, openCard, trashCard } from "@/lib/store";
import type { Card } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Calendar } from "./DueDate";
import { MENU_ITEM } from "./ui";

const LINE = "mx-1 my-1 h-px bg-border";

function MenuDay({ onPick, children }: { onPick: () => void; children: React.ReactElement }) {
  return (
    <Context.Item asChild onSelect={onPick}>
      {children}
    </Context.Item>
  );
}

/** Right-click on a todo: open it, give it a deadline, or delete it. */
export function CardMenu({ card }: { card: Card }) {
  return (
    <Context.Portal>
      <Context.Content
        collisionPadding={10}
        className="z-60 max-h-(--radix-context-menu-content-available-height) w-66 animate-pop overflow-y-auto rounded-[12px] border border-border bg-popup p-1.5 shadow-xl outline-none"
      >
        <Items card={card} />
      </Context.Content>
    </Context.Portal>
  );
}

function Items({ card }: { card: Card }) {
  const setDue = (due: string | null) => editCard(card.id, { due });
  const untilMonday = (8 - new Date().getDay()) % 7 || 7;
  const quick: [string, string][] = [
    ["Today", toKey(daysFromToday(0))],
    ["Tomorrow", toKey(daysFromToday(1))],
    ["Next Monday", toKey(daysFromToday(untilMonday))],
    ["In 1 week", toKey(daysFromToday(7))],
  ];
  return (
    <>
      <Context.Item className={MENU_ITEM} onSelect={() => openCard(card.id)}>
        <Pencil /> Open
      </Context.Item>
      <Context.Separator className={LINE} />
      {quick.map(([label, key]) => (
        <Context.Item key={label} className={MENU_ITEM} onSelect={() => setDue(key)}>
          <span className="grid size-4 place-items-center">
            {card.due === key && <Check aria-label="Chosen" />}
          </span>
          {label}
          <span className="ml-auto text-xs text-muted-foreground tabular-nums">
            {fromKey(key).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}
          </span>
        </Context.Item>
      ))}
      <Context.Separator className={LINE} />
      <div className="px-1 py-1">
        <Calendar value={card.due} onPick={setDue} Day={MenuDay} />
      </div>
      <Context.Separator className={LINE} />
      {card.due && (
        <Context.Item className={MENU_ITEM} onSelect={() => setDue(null)}>
          <X /> Remove deadline
        </Context.Item>
      )}
      <Context.Item
        className={cn(MENU_ITEM, "text-danger [&_svg]:text-danger")}
        onSelect={() => trashCard(card.id)}
      >
        <Trash2 /> Move to trash
      </Context.Item>
    </>
  );
}
