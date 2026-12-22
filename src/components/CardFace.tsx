import { CalendarDays, Flag, NotepadText } from "lucide-react";
import { dueLabel, isOverdue, toKey } from "@/lib/dates";
import { titleOf, type Card } from "@/lib/types";
import { cn } from "@/lib/utils";

/** A neutral todo with its color as a bar on the side. */
export function CardFace({
  card,
  finished,
  floating,
}: {
  card: Card;
  finished?: boolean;
  floating?: boolean;
}) {
  const done = card.checklist.filter((i) => i.done).length;
  const total = card.checklist.length;
  const hasNote = card.note !== "" && card.note !== "<p></p>";
  const late = !!card.due && !finished && isOverdue(card.due);
  const today = !finished && card.due === toKey(new Date());

  return (
    <div
      data-note={card.color}
      className={cn(
        "relative rounded-[9px] border border-border bg-card py-2.5 pr-3 pl-5 transition-colors hover:bg-card-hover",
        floating && "border-brand shadow-[0_20px_40px_-12px_rgb(0_0_0/0.5)]",
      )}
    >
      <span
        aria-hidden
        className="absolute inset-y-2.5 left-2 w-[3px] rounded-full bg-note transition-colors"
      />
      <p className="text-[13.5px] leading-snug font-medium wrap-anywhere">{titleOf(card)}</p>
      {(card.priority || card.due || total > 0 || hasNote) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-muted-foreground tabular-nums [&_svg]:size-3.5">
          {card.due && (
            <span
              className={cn(
                "flex h-[22px] items-center gap-1 rounded-[6px] bg-accent px-1.5",
                today && "bg-soon-soft font-medium text-soon",
                late && "bg-danger-soft font-medium text-danger",
              )}
            >
              <CalendarDays aria-hidden />
              {late ? `Overdue, ${dueLabel(card.due)}` : dueLabel(card.due)}
            </span>
          )}
          {card.priority && (
            <span
              className={cn(
                "flex items-center gap-1",
                card.priority === "high" && "font-medium text-foreground",
              )}
            >
              <Flag aria-hidden fill={card.priority === "high" ? "currentColor" : "none"} />
              {{ low: "Low", medium: "Medium", high: "High" }[card.priority]}
            </span>
          )}
          {total > 0 && (
            <span className="flex items-center gap-1" aria-label={`${done} of ${total} steps done`}>
              <Ring value={done / total} />
              {done}/{total}
            </span>
          )}
          {hasNote && <NotepadText role="img" aria-label="Has a note" />}
        </div>
      )}
    </div>
  );
}

function Ring({ value }: { value: number }) {
  const length = 2 * Math.PI * 6;
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className="-rotate-90"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
    >
      <circle cx="8" cy="8" r="6" opacity="0.25" />
      {value > 0 && (
        <circle
          cx="8"
          cy="8"
          r="6"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - value)}
          className="transition-[stroke-dashoffset] duration-300"
        />
      )}
    </svg>
  );
}
