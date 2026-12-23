export type Project = { id: number; name: string };

export type Column = { id: number; name: string; accent: string; isDone: boolean };

export type ChecklistItem = { id: number; text: string; done: boolean };

export type Priority = "low" | "medium" | "high";

export const COLORS = ["blue", "yellow", "orange", "pink", "purple", "green", "plain"] as const;
export type Color = (typeof COLORS)[number];

export type Card = {
  id: number;
  columnId: number;
  title: string;
  /** HTML from the notepad. Pictures are <img data-image="id">. */
  note: string;
  color: Color;
  priority: Priority | null;
  due: string | null;
  checklist: ChecklistItem[];
};

export type CardEdit = Pick<Card, "title" | "note" | "color" | "priority" | "due">;

export type TrashedCard = {
  id: number;
  title: string;
  color: Color;
  projectId: number;
  projectName: string;
};

/** A todo with a deadline, from any project. */
export type DueCard = {
  id: number;
  title: string;
  color: Color;
  due: string;
  isDone: boolean;
  projectId: number;
  projectName: string;
};

export const VIEWS = ["notes", "board", "calendar"] as const;
export type View = (typeof VIEWS)[number];

/** A place on the board: before the card now at `index`, not counting the moved card. */
export type Slot = { columnId: number; index: number };

export const titleOf = (card: { title: string }) => card.title.trim() || "Untitled";
