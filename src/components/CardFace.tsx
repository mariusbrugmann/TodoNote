import { CalendarDays, Flag, Image, NotepadText } from "lucide-react";
import { dueLabel, dueTone, isOverdue } from "@/lib/dates";
import { titleOf, type Card } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = {
  card: Card;
  finished?: boolean;
  /** Without a box of its own, for the list. */
  row?: boolean;
  open?: boolean;
  floating?: boolean;
};

/** A neutral todo with its color as a bar on the side. */
export function CardFace({ card, finished, row, open, floating }: Props) {
  const done = card.checklist.filter((i) => i.done).length;
  const total = card.checklist.length;
  const hasPicture = card.note.includes("data-image=");
  const hasNote = card.note !== "" && card.note !== "<p></p>" && !hasPicture;
  const late = !!card.due && !finished && isOverdue(card.due);

  return (
    <div
      data-note={card.color}
      className={cn(
        "relative rounded-[9px] py-2 pr-3 pl-5 transition-colors",
        row ? "hover:bg-accent" : "border border-border bg-card py-3 pl-6 hover:bg-card-hover",
        open && "bg-white shadow-xs hover:bg-white dark:bg-white/10 dark:hover:bg-white/10",
        floating && "border-brand shadow-[0_20px_40px_-12px_rgb(0_0_0/0.5)]",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-2.5 left-2 w-[3.5px] rounded-full bg-note transition-colors",
          !row && "inset-y-3 left-2.5",
          finished && "opacity-50",
        )}
      />
      <p
        className={cn(
          "text-[14px] leading-snug font-medium wrap-anywhere",
          finished && "text-muted-foreground",
        )}
      >
        {titleOf(card)}
      </p>
      {(card.priority || card.due || total > 0 || hasNote || hasPicture) && (
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted-foreground tabular-nums [&_svg]:size-3.5">
          {card.due && (
            <span className={cn("flex items-center gap-1", dueTone(card.due, !!finished))}>
              <CalendarDays aria-hidden />
              {late ? `Overdue, ${dueLabel(card.due)}` : dueLabel(card.due)}
            </span>
          )}
          {card.priority && (
            <span className="flex items-center gap-1">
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
          {hasPicture && <Image role="img" aria-label="Has a note with pictures" />}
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
