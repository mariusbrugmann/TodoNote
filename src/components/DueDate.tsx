import * as Popover from "@radix-ui/react-popover";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import * as React from "react";
import { daysFromToday, dueLabel, dueTone, fromKey, toKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Button, CHIP, IconButton } from "./ui";

/** Our own calendar, because the built-in date field differs on each system. */
export function DueDate({
  value,
  finished,
  onChange,
}: {
  value: string | null;
  finished: boolean;
  onChange: (due: string | null) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const tone = dueTone(value, finished);
  const pick = (due: string | null) => {
    onChange(due);
    setOpen(false);
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger aria-label={value ? `Due ${dueLabel(value)}` : "Add a date"}
        className={cn(CHIP, tone)}>
        <CalendarDays aria-hidden />
        {value ? (tone === "text-danger" ? `Overdue, ${dueLabel(value)}` : dueLabel(value)) : "Add a date"}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          collisionPadding={10}
          aria-label="Pick a due date"
          className="z-60 w-66 animate-pop rounded-[12px] border border-border bg-popup p-3 shadow-xl outline-none"
        >
          <Calendar value={value} onPick={pick} />
          <div className="mt-2 flex justify-between border-t border-border pt-2">
            <Button className="px-2" onClick={() => pick(toKey(daysFromToday(0)))}>
              Today
            </Button>
            <Button className="px-2" onClick={() => pick(toKey(daysFromToday(1)))}>
              Tomorrow
            </Button>
            <Button className="px-2 text-muted-foreground" disabled={!value} onClick={() => pick(null)}>
              Clear
            </Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

type DayProps = { onPick: () => void; children: React.ReactElement<{ onClick?: () => void }> };

const PlainDay = ({ onPick, children }: DayProps) => React.cloneElement(children, { onClick: onPick });

/** `Day` wraps each date, so the same calendar also works as menu items. */
export function Calendar({
  value,
  onPick,
  Day = PlainDay,
}: {
  value: string | null;
  onPick: (due: string) => void;
  Day?: React.ComponentType<DayProps>;
}) {
  const [month, setMonth] = React.useState(() => {
    const d = value ? fromKey(value) : new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  // Weeks start on Monday.
  const lead = (month.getDay() + 6) % 7;
  const days = Array.from(
    { length: 42 },
    (_, i) => new Date(month.getFullYear(), month.getMonth(), 1 - lead + i),
  );
  const today = toKey(new Date());

  return (
    <>
      <div className="flex items-center justify-between">
        <IconButton label="Previous month" onClick={() => shift(-1)}>
          <ChevronLeft />
        </IconButton>
        <span aria-live="polite" className="text-[13px] font-semibold">
          {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </span>
        <IconButton label="Next month" onClick={() => shift(1)}>
          <ChevronRight />
        </IconButton>
      </div>
      <div className="mt-1 grid grid-cols-7 text-center text-xs tabular-nums">
        {days.slice(0, 7).map((d) => (
          <span key={d.getDay()} aria-hidden className="py-1.5 text-muted-foreground">
            {d.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 2)}
          </span>
        ))}
        {days.map((d) => {
          const key = toKey(d);
          return (
            <Day key={key} onPick={() => onPick(key)}>
              <button
                type="button"
                aria-label={d.toLocaleDateString(undefined, { dateStyle: "full" })}
                aria-pressed={key === value}
                className={cn(
                  "h-8 rounded-[7px] hover:bg-accent data-highlighted:bg-accent",
                  d.getMonth() !== month.getMonth() && "text-muted-foreground opacity-60",
                  key === today && "font-bold text-brand",
                  key === value &&
                    "bg-brand text-brand-foreground opacity-100 hover:bg-brand data-highlighted:bg-brand",
                )}
              >
                {d.getDate()}
              </button>
            </Day>
          );
        })}
      </div>
    </>
  );
}
