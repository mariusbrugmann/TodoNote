import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import {
  titleOf,
  type Card,
  type CardEdit,
  type ChecklistItem,
  type Column,
  type DueCard,
  type Project,
  type Slot,
  type TrashedCard,
  type View,
  VIEWS,
} from "./types";

/*
  The screen changes at once and the Rust side saves right behind it. Calls run
  strictly one after another, so an older save can never overwrite a newer one.
*/

type Undo = { kind: "move"; id: number; to: Slot } | { kind: "trash"; id: number };

export type Notice = { id: number; text: string; undo?: boolean; error?: boolean };

type State = {
  ready: boolean;
  /** Set when the database could not be opened at all. */
  fatal: string | null;
  projects: Project[];
  projectId: number | null;
  columns: Column[];
  cards: Card[];
  view: View;
  /** The todo whose page covers the board or calendar. */
  openCardId: number | null;
  /** The todo last picked in the notes view. Use `shownCard` to read it. */
  noteCardId: number | null;
  /** Whether the notes view shows its list next to the page. */
  listOpen: boolean;
  saving: boolean;
  notice: Notice | null;
  undo: Record<number, Undo[]>;
};

export const useStore = create<State>(() => ({
  ready: false,
  fatal: null,
  projects: [],
  projectId: null,
  columns: [],
  cards: [],
  view: "notes",
  openCardId: null,
  noteCardId: null,
  listOpen: true,
  saving: false,
  notice: null,
  undo: {},
}));

const set = useStore.setState;
const get = useStore.getState;

// ------------------------------------------------------------------ saving

let queue: Promise<unknown> = Promise.resolve();
let waiting = 0;

const call = <T>(command: string, args?: Record<string, unknown>) =>
  enqueue(() => invoke<T>(command, args));

function enqueue<T>(run: () => Promise<T>): Promise<T> {
  waiting++;
  set({ saving: true });
  const result = queue.then(run);
  queue = result
    .catch(() => {})
    .then(() => {
      if (--waiting === 0) set({ saving: false });
    });
  return result;
}

let noticeId = 0;

export function notify(text: string, extra: Partial<Notice> = {}) {
  set({ notice: { id: ++noticeId, text, ...extra } });
}

export const dismissNotice = () => set({ notice: null });

/** Takes down an "Undo" message once it would undo something else. */
const dropUndoNotice = () => get().notice?.undo && dismissNotice();

function report(error: unknown) {
  notify(`That wasn't saved: ${error}`, { error: true });
}

/** Saves a change already on screen. If it fails, shows what is really stored. */
function save(command: string, args: Record<string, unknown>) {
  call(command, args).catch(async (e) => {
    report(e);
    await reload().catch(report);
  });
}

/** Saves typing. If it fails the text stays on screen so it can be copied. */
function saveText(command: string, args: Record<string, unknown>) {
  call(command, args).catch(report);
}

function remember(key: string, value: string) {
  call("set_setting", { key, value }).catch(report);
}

async function reload() {
  const { projectId } = get();
  if (projectId === null) return;
  const board = await call<{ columns: Column[]; cards: Card[] }>("load_board", { projectId });
  if (get().projectId === projectId) set(board);
}

// ----------------------------------------------------------------- startup

export async function start() {
  try {
    const projects = await call<Project[]>("list_projects");
    const last = Number(await call<string | null>("get_setting", { key: "project" }));
    const list = await call<string | null>("get_setting", { key: "sidebar" });
    const saved = await call<string | null>("get_setting", { key: "view" });
    set({ projects, listOpen: list !== "closed", view: VIEWS.find((v) => v === saved) ?? "notes" });
    const first = projects.find((p) => p.id === last) ?? projects[0];
    if (first) await openProject(first.id);
    set({ ready: true });
  } catch (e) {
    set({ fatal: String(e) });
  }
}

export function toggleList() {
  if (get().view !== "notes") return;
  const listOpen = !get().listOpen;
  set({ listOpen });
  remember("sidebar", listOpen ? "open" : "closed");
}

export function setView(view: View) {
  set({ view, openCardId: null });
  remember("view", view);
}

// ---------------------------------------------------------------- projects

export async function openProject(id: number) {
  if (get().projectId === id) return;
  dropUndoNotice();
  set({ projectId: id, columns: [], cards: [], openCardId: null, noteCardId: null });
  remember("project", String(id));
  await reload().catch(report);
}

export async function createProject(name: string) {
  try {
    const project = await call<Project>("create_project", { name });
    set((s) => ({ projects: [...s.projects, project] }));
    await openProject(project.id);
  } catch (e) {
    report(e);
  }
}

export function renameProject(id: number, name: string) {
  set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, name } : p)) }));
  saveText("rename_project", { id, name });
}

export async function deleteProject(id: number) {
  try {
    await call("delete_project", { id });
  } catch (e) {
    return report(e);
  }
  const projects = get().projects.filter((p) => p.id !== id);
  set({ projects });
  if (get().projectId !== id) return;
  set({ projectId: null, columns: [], cards: [], openCardId: null });
  if (projects[0]) await openProject(projects[0].id);
}

// ----------------------------------------------------------------- columns

export async function createColumn(name: string) {
  const { projectId } = get();
  try {
    const column = await call<Column>("create_column", { projectId, name });
    if (get().projectId === projectId) set((s) => ({ columns: [...s.columns, column] }));
  } catch (e) {
    report(e);
  }
}

export function updateColumn(id: number, change: Partial<Pick<Column, "name" | "isDone">>) {
  const column = get().columns.find((c) => c.id === id);
  if (!column) return;
  const next = { ...column, ...change };
  set((s) => ({ columns: s.columns.map((c) => (c.id === id ? next : c)) }));
  save("update_column", { id, name: next.name, isDone: next.isDone });
}

export function moveColumn(id: number, index: number) {
  const columns = [...get().columns];
  const from = columns.findIndex((c) => c.id === id);
  columns.splice(index, 0, ...columns.splice(from, 1));
  set({ columns });
  save("move_column", { id, index });
}

export async function deleteColumn(id: number, moveTo: number) {
  const projectId = get().projectId!;
  try {
    await call("delete_column", { id, moveTo });
    // Remembered moves may point at the column that is now gone.
    dropUndoNotice();
    set((s) => ({ undo: { ...s.undo, [projectId]: [] } }));
    await reload();
  } catch (e) {
    report(e);
  }
}

// ------------------------------------------------------------------- cards

export async function createCard(columnId: number, title: string) {
  try {
    const card = await call<Card>("create_card", { columnId, title });
    if (get().columns.some((c) => c.id === columnId)) set((s) => ({ cards: [...s.cards, card] }));
    return card.id;
  } catch (e) {
    report(e);
    return null;
  }
}

/** Opens a todo's page: next to the list in the notes view, on top of the others. */
export function openCard(id: number) {
  set((s) => ({ noteCardId: id, openCardId: s.view === "notes" ? null : id }));
}

export const closeCard = () => set({ openCardId: null });

/** The notes view always has a page open, so it falls back to the first unfinished todo. */
export function shownCard(s: State) {
  if (s.view !== "notes") return s.cards.find((c) => c.id === s.openCardId);
  const finished = new Set(s.columns.filter((c) => c.isDone).map((c) => c.id));
  return (
    s.cards.find((c) => c.id === s.noteCardId) ?? s.cards.find((c) => !finished.has(c.columnId)) ?? s.cards[0]
  );
}

export function editCard(id: number, change: Partial<CardEdit>) {
  const card = get().cards.find((c) => c.id === id);
  if (!card) return;
  const next = { ...card, ...change };
  set((s) => ({ cards: s.cards.map((c) => (c.id === id ? next : c)) }));
  const { title, note, color, priority, due } = next;
  saveText("update_card", { id, edit: { title, note, color, priority, due } });
}

export function slotOf(id: number): Slot | null {
  const { cards } = get();
  const card = cards.find((c) => c.id === id);
  if (!card) return null;
  const { columnId } = card;
  return { columnId, index: cards.filter((c) => c.columnId === columnId).findIndex((c) => c.id === id) };
}

const sameSlot = (a: Slot, b: Slot) => a.columnId === b.columnId && a.index === b.index;

function pushUndo(entry: Undo) {
  const projectId = get().projectId!;
  set((s) => ({ undo: { ...s.undo, [projectId]: [...(s.undo[projectId] ?? []), entry].slice(-100) } }));
}

/** Moves a card. Undo is recorded separately so one keyboard carry is one step. */
export function moveCard(id: number, to: Slot) {
  const from = slotOf(id);
  if (!from || sameSlot(from, to)) return;
  const { cards } = get();
  const card = { ...cards.find((c) => c.id === id)!, columnId: to.columnId };
  const rest = cards.filter((c) => c.id !== id);
  const next = rest.filter((c) => c.columnId === to.columnId)[to.index];
  rest.splice(next ? rest.indexOf(next) : rest.length, 0, card);
  set({ cards: rest });
  save("move_card", { id, columnId: to.columnId, index: to.index });
}

export function recordMove(id: number, from: Slot) {
  const now = slotOf(id);
  if (!now || sameSlot(now, from)) return;
  dropUndoNotice();
  pushUndo({ kind: "move", id, to: from });
}

export function trashCard(id: number) {
  const card = get().cards.find((c) => c.id === id);
  if (!card) return;
  set((s) => ({
    cards: s.cards.filter((c) => c.id !== id),
    openCardId: s.openCardId === id ? null : s.openCardId,
  }));
  save("trash_card", { id });
  pushUndo({ kind: "trash", id });
  notify(`Moved “${titleOf(card)}” to the trash`, { undo: true });
}

export async function undo() {
  const projectId = get().projectId;
  if (projectId === null) return;
  const steps = [...(get().undo[projectId] ?? [])];
  const step = steps.pop();
  if (!step) return notify("Nothing to undo");
  set((s) => ({ undo: { ...s.undo, [projectId]: steps }, notice: null }));
  if (step.kind === "move") return moveCard(step.id, step.to);
  try {
    await call("restore_card", { id: step.id });
    await reload();
  } catch (e) {
    report(e);
  }
}

// ---------------------------------------------------------------- calendar

export const listDue = () => call<DueCard[]>("list_due");

export async function setDue(id: number, due: string) {
  set((s) => ({ cards: s.cards.map((c) => (c.id === id ? { ...c, due } : c)) }));
  await call("set_due", { id, due });
}

export async function openFromCalendar(card: DueCard) {
  await openProject(card.projectId);
  if (get().projectId === card.projectId) openCard(card.id);
}

/** Adds a todo for a day to the first column of the open project. */
export async function createDueCard(title: string, due: string) {
  const column = get().columns[0];
  if (!column) return;
  const id = await createCard(column.id, title);
  if (id !== null) editCard(id, { due });
}

// ---------------------------------------------------------------- pictures

/** Stores a picture and gives back its id, or null after telling the user why not. */
export async function addImage(file: Blob) {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return await enqueue(() => invoke<number>("add_image", bytes));
  } catch (e) {
    notify(`That picture wasn't added: ${e}`, { error: true });
    return null;
  }
}

// ------------------------------------------------------------------- trash

export const listTrash = () => call<TrashedCard[]>("list_trash");

/** Drops undo steps about cards that no longer match them. */
function forget(matches: (step: Undo) => boolean) {
  set((s) => ({
    undo: Object.fromEntries(Object.entries(s.undo).map(([k, v]) => [k, v.filter((u) => !matches(u))])),
  }));
}

export async function restoreCard(id: number) {
  await call("restore_card", { id });
  dropUndoNotice();
  forget((u) => u.kind === "trash" && u.id === id);
  await reload();
}

export async function emptyTrash() {
  const gone = new Set((await listTrash()).map((c) => c.id));
  await call("empty_trash");
  dropUndoNotice();
  forget((u) => gone.has(u.id));
}

// --------------------------------------------------------------- checklist

function setChecklist(cardId: number, change: (list: ChecklistItem[]) => ChecklistItem[]) {
  set((s) => ({
    cards: s.cards.map((c) => (c.id === cardId ? { ...c, checklist: change(c.checklist) } : c)),
  }));
}

export async function addItem(cardId: number, text: string, index: number) {
  try {
    const item = await call<ChecklistItem>("add_item", { cardId, text, index });
    setChecklist(cardId, (list) => [...list.slice(0, index), item, ...list.slice(index)]);
    return item.id;
  } catch (e) {
    report(e);
    return null;
  }
}

export function editItem(cardId: number, item: ChecklistItem) {
  setChecklist(cardId, (list) => list.map((i) => (i.id === item.id ? item : i)));
  saveText("update_item", item);
}

export function deleteItem(cardId: number, id: number) {
  setChecklist(cardId, (list) => list.filter((i) => i.id !== id));
  save("delete_item", { id });
}
