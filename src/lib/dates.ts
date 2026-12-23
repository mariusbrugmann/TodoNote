/* Due dates are plain "YYYY-MM-DD" strings in the user's own time zone. */

export function toKey(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function daysFromToday(n: number) {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export const isOverdue = (key: string) => key < toKey(new Date());

/** The text color for a deadline: red once missed, amber today and tomorrow. */
export function dueTone(key: string | null, finished: boolean) {
  if (!key || finished) return "";
  if (isOverdue(key)) return "text-danger";
  return key <= toKey(daysFromToday(1)) ? "text-soon" : "";
}

export function dueLabel(key: string) {
  if (key === toKey(daysFromToday(0))) return "Today";
  if (key === toKey(daysFromToday(1))) return "Tomorrow";
  if (key === toKey(daysFromToday(-1))) return "Yesterday";
  const d = fromKey(key);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
  });
}
