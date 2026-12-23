//! Everything that touches the SQLite file.
//!
//! Order is stored as `position`, always 0..n without gaps inside its parent.
//! A trashed card keeps the position it had, so restoring puts it back there.

use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    fmt,
    path::Path,
};

#[derive(Debug)]
pub enum Error {
    Sql(rusqlite::Error),
    Invalid(&'static str),
}

pub type Result<T> = std::result::Result<T, Error>;

impl From<rusqlite::Error> for Error {
    fn from(e: rusqlite::Error) -> Self {
        Error::Sql(e)
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            Error::Sql(rusqlite::Error::QueryReturnedNoRows) => write!(f, "That item no longer exists"),
            Error::Sql(e) => write!(f, "{e}"),
            Error::Invalid(m) => write!(f, "{m}"),
        }
    }
}

#[derive(Serialize, Debug)]
pub struct Project {
    pub id: i64,
    pub name: String,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Column {
    pub id: i64,
    pub name: String,
    pub accent: String,
    /// Cards here count as finished, so they are never shown as overdue.
    pub is_done: bool,
}

#[derive(Serialize, Debug)]
pub struct ChecklistItem {
    pub id: i64,
    pub text: String,
    pub done: bool,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Card {
    pub id: i64,
    pub column_id: i64,
    pub title: String,
    pub note: String,
    pub color: String,
    pub priority: Option<String>,
    pub due: Option<String>,
    pub checklist: Vec<ChecklistItem>,
}

#[derive(Deserialize)]
pub struct CardEdit {
    pub title: String,
    pub note: String,
    pub color: String,
    pub priority: Option<String>,
    pub due: Option<String>,
}

#[derive(Serialize, Debug)]
pub struct Board {
    pub columns: Vec<Column>,
    pub cards: Vec<Card>,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TrashedCard {
    pub id: i64,
    pub title: String,
    pub color: String,
    pub project_id: i64,
    pub project_name: String,
}

/// A todo with a deadline, from any project, for the calendar.
#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DueCard {
    pub id: i64,
    pub title: String,
    pub color: String,
    pub due: String,
    pub is_done: bool,
    pub project_id: i64,
    pub project_name: String,
}

/// One step per version of the file. A file at version n still needs the steps
/// from n on, so only ever add to the end.
const MIGRATIONS: [&str; 2] = [
    "
CREATE TABLE projects (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    name     TEXT NOT NULL,
    position INTEGER NOT NULL
);
CREATE TABLE columns (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    accent     TEXT NOT NULL,
    is_done    INTEGER NOT NULL DEFAULT 0,
    position   INTEGER NOT NULL
);
CREATE INDEX columns_project ON columns(project_id);
CREATE TABLE cards (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    column_id  INTEGER NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    note       TEXT NOT NULL DEFAULT '',
    color      TEXT NOT NULL DEFAULT 'blue',
    priority   TEXT CHECK (priority IN ('low', 'medium', 'high')),
    due        TEXT,
    position   INTEGER NOT NULL,
    trashed_at TEXT
);
CREATE INDEX cards_column ON cards(column_id);
CREATE TABLE checklist_items (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id  INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    text     TEXT NOT NULL,
    done     INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL
);
CREATE INDEX checklist_card ON checklist_items(card_id);
CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
",
    // Pictures in notes. A note refers to one as <img data-image="id">.
    "
CREATE TABLE images (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    data BLOB NOT NULL
);
",
];

pub fn open(path: &Path) -> Result<Connection> {
    prepare(Connection::open(path)?)
}

fn prepare(mut conn: Connection) -> Result<Connection> {
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "synchronous", "NORMAL")?;
    conn.pragma_update(None, "foreign_keys", true)?;
    let version: i64 = conn.pragma_query_value(None, "user_version", |r| r.get(0))?;
    let Some(missing) = usize::try_from(version).ok().and_then(|v| MIGRATIONS.get(v..)) else {
        return Err(Error::Invalid("This file was made by a newer version of TodoNote"));
    };
    if !missing.is_empty() {
        let tx = conn.transaction()?;
        for step in missing {
            tx.execute_batch(step)?;
        }
        tx.pragma_update(None, "user_version", MIGRATIONS.len() as i64)?;
        tx.commit()?;
    }
    drop_unused_images(&mut conn)?;
    Ok(conn)
}

fn required(text: &str) -> Result<&str> {
    let text = text.trim();
    if text.is_empty() {
        return Err(Error::Invalid("A name is needed"));
    }
    Ok(text)
}

fn changed(rows: usize) -> Result<()> {
    if rows == 0 {
        return Err(rusqlite::Error::QueryReturnedNoRows.into());
    }
    Ok(())
}

fn ids(conn: &Connection, sql: &str, parent: i64) -> Result<Vec<i64>> {
    let mut q = conn.prepare_cached(sql)?;
    let rows = q.query_map([parent], |r| r.get(0))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

/// Rewrites positions so they match the order of `ids`.
fn renumber(conn: &Connection, table: &str, ids: &[i64]) -> Result<()> {
    let mut q = conn.prepare_cached(&format!("UPDATE {table} SET position = ?1 WHERE id = ?2"))?;
    for (i, id) in ids.iter().enumerate() {
        q.execute(params![i as i64, id])?;
    }
    Ok(())
}

fn insert_at(list: &mut Vec<i64>, id: i64, index: usize) {
    list.retain(|x| *x != id);
    list.insert(index.min(list.len()), id);
}

// ---------------------------------------------------------------- projects

pub fn list_projects(conn: &Connection) -> Result<Vec<Project>> {
    let mut q = conn.prepare("SELECT id, name FROM projects ORDER BY position, id")?;
    let rows = q.query_map([], |r| Ok(Project { id: r.get(0)?, name: r.get(1)? }))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn create_project(conn: &mut Connection, name: &str) -> Result<Project> {
    let name = required(name)?;
    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO projects (name, position)
         VALUES (?1, (SELECT COALESCE(MAX(position) + 1, 0) FROM projects))",
        [name],
    )?;
    let id = tx.last_insert_rowid();
    for (i, (name, accent, done)) in
        [("To Do", "blue", false), ("Doing", "amber", false), ("Done", "emerald", true)].iter().enumerate()
    {
        tx.execute(
            "INSERT INTO columns (project_id, name, accent, is_done, position) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![id, name, accent, done, i as i64],
        )?;
    }
    tx.commit()?;
    Ok(Project { id, name: name.into() })
}

pub fn rename_project(conn: &Connection, id: i64, name: &str) -> Result<()> {
    changed(conn.execute("UPDATE projects SET name = ?1 WHERE id = ?2", params![required(name)?, id])?)
}

pub fn delete_project(conn: &Connection, id: i64) -> Result<()> {
    changed(conn.execute("DELETE FROM projects WHERE id = ?1", [id])?)
}

// ------------------------------------------------------------------- board

fn card_row(r: &Row) -> rusqlite::Result<Card> {
    Ok(Card {
        id: r.get(0)?,
        column_id: r.get(1)?,
        title: r.get(2)?,
        note: r.get(3)?,
        color: r.get(4)?,
        priority: r.get(5)?,
        due: r.get(6)?,
        checklist: Vec::new(),
    })
}

pub fn load_board(conn: &Connection, project_id: i64) -> Result<Board> {
    let mut q = conn.prepare(
        "SELECT id, name, accent, is_done FROM columns WHERE project_id = ?1 ORDER BY position",
    )?;
    let columns = q
        .query_map([project_id], |r| {
            Ok(Column { id: r.get(0)?, name: r.get(1)?, accent: r.get(2)?, is_done: r.get(3)? })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    let mut q = conn.prepare(
        "SELECT c.id, c.column_id, c.title, c.note, c.color, c.priority, c.due
         FROM cards c JOIN columns k ON k.id = c.column_id
         WHERE k.project_id = ?1 AND c.trashed_at IS NULL
         ORDER BY k.position, c.position",
    )?;
    let mut cards = q.query_map([project_id], card_row)?.collect::<rusqlite::Result<Vec<_>>>()?;

    let mut q = conn.prepare(
        "SELECT i.card_id, i.id, i.text, i.done
         FROM checklist_items i JOIN cards c ON c.id = i.card_id JOIN columns k ON k.id = c.column_id
         WHERE k.project_id = ?1 AND c.trashed_at IS NULL
         ORDER BY i.position",
    )?;
    let mut lists: HashMap<i64, Vec<ChecklistItem>> = HashMap::new();
    let mut rows = q.query([project_id])?;
    while let Some(r) = rows.next()? {
        lists.entry(r.get(0)?).or_default().push(ChecklistItem {
            id: r.get(1)?,
            text: r.get(2)?,
            done: r.get(3)?,
        });
    }
    for card in &mut cards {
        card.checklist = lists.remove(&card.id).unwrap_or_default();
    }
    Ok(Board { columns, cards })
}

// ----------------------------------------------------------------- columns

const COLUMN_IDS: &str = "SELECT id FROM columns WHERE project_id = ?1 ORDER BY position";

fn project_of_column(conn: &Connection, id: i64) -> Result<i64> {
    Ok(conn.query_row("SELECT project_id FROM columns WHERE id = ?1", [id], |r| r.get(0))?)
}

pub fn create_column(conn: &Connection, project_id: i64, name: &str) -> Result<Column> {
    let name = required(name)?;
    let count = ids(conn, COLUMN_IDS, project_id)?.len();
    let accent = ["blue", "rose", "amber", "violet"][count % 4];
    conn.execute(
        "INSERT INTO columns (project_id, name, accent, position) VALUES (?1, ?2, ?3, ?4)",
        params![project_id, name, accent, count as i64],
    )?;
    Ok(Column { id: conn.last_insert_rowid(), name: name.into(), accent: accent.into(), is_done: false })
}

pub fn update_column(conn: &Connection, id: i64, name: &str, is_done: bool) -> Result<()> {
    changed(conn.execute(
        "UPDATE columns SET name = ?1, is_done = ?2 WHERE id = ?3",
        params![required(name)?, is_done, id],
    )?)
}

pub fn move_column(conn: &mut Connection, id: i64, index: usize) -> Result<()> {
    let tx = conn.transaction()?;
    let mut order = ids(&tx, COLUMN_IDS, project_of_column(&tx, id)?)?;
    insert_at(&mut order, id, index);
    renumber(&tx, "columns", &order)?;
    Ok(tx.commit()?)
}

/// Removes a column after moving all of its cards, trashed ones included, to
/// the end of `move_to`.
pub fn delete_column(conn: &mut Connection, id: i64, move_to: i64) -> Result<()> {
    let tx = conn.transaction()?;
    let project = project_of_column(&tx, id)?;
    if id == move_to || project_of_column(&tx, move_to)? != project {
        return Err(Error::Invalid("Choose another column of the same project for the cards"));
    }
    let mut order = ids(&tx, CARD_IDS, move_to)?;
    order.extend(ids(&tx, CARD_IDS, id)?);
    tx.execute("UPDATE cards SET column_id = ?1 WHERE column_id = ?2", [move_to, id])?;
    renumber(&tx, "cards", &order)?;
    tx.execute("DELETE FROM columns WHERE id = ?1", [id])?;
    renumber(&tx, "columns", &ids(&tx, COLUMN_IDS, project)?)?;
    Ok(tx.commit()?)
}

// ------------------------------------------------------------------- cards

const CARD_IDS: &str = "SELECT id FROM cards WHERE column_id = ?1 AND trashed_at IS NULL ORDER BY position";

/// The column of a card that is on the board (or, with `trashed`, in the trash).
fn column_of_card(conn: &Connection, id: i64, trashed: bool) -> Result<i64> {
    Ok(conn.query_row(
        "SELECT column_id FROM cards WHERE id = ?1 AND (trashed_at IS NOT NULL) = ?2",
        params![id, trashed],
        |r| r.get(0),
    )?)
}

pub fn create_card(conn: &Connection, column_id: i64, title: &str) -> Result<Card> {
    let position = ids(conn, CARD_IDS, column_id)?.len() as i64;
    conn.execute(
        "INSERT INTO cards (column_id, title, position) VALUES (?1, ?2, ?3)",
        params![column_id, required(title)?, position],
    )?;
    Ok(conn.query_row(
        "SELECT id, column_id, title, note, color, priority, due FROM cards WHERE id = ?1",
        [conn.last_insert_rowid()],
        card_row,
    )?)
}

/// The title may be empty here: it is saved on every keystroke, and clearing
/// it before typing a new one is normal.
pub fn update_card(conn: &Connection, id: i64, e: &CardEdit) -> Result<()> {
    changed(conn.execute(
        "UPDATE cards SET title = ?1, note = ?2, color = ?3, priority = ?4, due = ?5 WHERE id = ?6",
        params![e.title, e.note, e.color, e.priority, e.due, id],
    )?)
}

pub fn move_card(conn: &mut Connection, id: i64, column_id: i64, index: usize) -> Result<()> {
    let tx = conn.transaction()?;
    let from = column_of_card(&tx, id, false)?;
    if project_of_column(&tx, from)? != project_of_column(&tx, column_id)? {
        return Err(Error::Invalid("Cards can only move within their project"));
    }
    tx.execute("UPDATE cards SET column_id = ?1 WHERE id = ?2", [column_id, id])?;
    let mut order = ids(&tx, CARD_IDS, column_id)?;
    insert_at(&mut order, id, index);
    renumber(&tx, "cards", &order)?;
    if from != column_id {
        renumber(&tx, "cards", &ids(&tx, CARD_IDS, from)?)?;
    }
    Ok(tx.commit()?)
}

pub fn trash_card(conn: &mut Connection, id: i64) -> Result<()> {
    let tx = conn.transaction()?;
    let column = column_of_card(&tx, id, false)?;
    tx.execute("UPDATE cards SET trashed_at = strftime('%Y-%m-%d %H:%M:%f', 'now') WHERE id = ?1", [id])?;
    renumber(&tx, "cards", &ids(&tx, CARD_IDS, column)?)?;
    Ok(tx.commit()?)
}

pub fn restore_card(conn: &mut Connection, id: i64) -> Result<()> {
    let tx = conn.transaction()?;
    let column = column_of_card(&tx, id, true)?;
    let index: i64 = tx.query_row("SELECT position FROM cards WHERE id = ?1", [id], |r| r.get(0))?;
    let mut order = ids(&tx, CARD_IDS, column)?;
    insert_at(&mut order, id, index as usize);
    tx.execute("UPDATE cards SET trashed_at = NULL WHERE id = ?1", [id])?;
    renumber(&tx, "cards", &order)?;
    Ok(tx.commit()?)
}

pub fn list_trash(conn: &Connection) -> Result<Vec<TrashedCard>> {
    let mut q = conn.prepare(
        "SELECT c.id, c.title, c.color, p.id, p.name
         FROM cards c JOIN columns k ON k.id = c.column_id JOIN projects p ON p.id = k.project_id
         WHERE c.trashed_at IS NOT NULL ORDER BY c.trashed_at DESC, c.id DESC",
    )?;
    let rows = q.query_map([], |r| {
        Ok(TrashedCard {
            id: r.get(0)?,
            title: r.get(1)?,
            color: r.get(2)?,
            project_id: r.get(3)?,
            project_name: r.get(4)?,
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn empty_trash(conn: &Connection) -> Result<()> {
    conn.execute("DELETE FROM cards WHERE trashed_at IS NOT NULL", [])?;
    Ok(())
}

// ---------------------------------------------------------------- calendar

pub fn list_due(conn: &Connection) -> Result<Vec<DueCard>> {
    let mut q = conn.prepare(
        "SELECT c.id, c.title, c.color, c.due, k.is_done, p.id, p.name
         FROM cards c JOIN columns k ON k.id = c.column_id JOIN projects p ON p.id = k.project_id
         WHERE c.due IS NOT NULL AND c.trashed_at IS NULL
         ORDER BY c.due, k.is_done, p.position, k.position, c.position",
    )?;
    let rows = q.query_map([], |r| {
        Ok(DueCard {
            id: r.get(0)?,
            title: r.get(1)?,
            color: r.get(2)?,
            due: r.get(3)?,
            is_done: r.get(4)?,
            project_id: r.get(5)?,
            project_name: r.get(6)?,
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn set_due(conn: &Connection, id: i64, due: &str) -> Result<()> {
    changed(conn.execute("UPDATE cards SET due = ?1 WHERE id = ?2", params![due, id])?)
}

// ----------------------------------------------------------------- pictures

const MAX_IMAGE: usize = 25 * 1024 * 1024;

/// The picture formats every webview can show, told apart by their first bytes.
pub fn image_type(data: &[u8]) -> Option<&'static str> {
    match data {
        [0x89, b'P', b'N', b'G', ..] => Some("image/png"),
        [0xff, 0xd8, 0xff, ..] => Some("image/jpeg"),
        [b'G', b'I', b'F', b'8', ..] => Some("image/gif"),
        [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P', ..] => Some("image/webp"),
        _ => None,
    }
}

pub fn add_image(conn: &Connection, data: &[u8]) -> Result<i64> {
    if image_type(data).is_none() {
        return Err(Error::Invalid("Only PNG, JPEG, GIF and WebP pictures work here"));
    }
    if data.len() > MAX_IMAGE {
        return Err(Error::Invalid("Pictures can be up to 25 MB"));
    }
    conn.execute("INSERT INTO images (data) VALUES (?1)", [data])?;
    Ok(conn.last_insert_rowid())
}

pub fn get_image(conn: &Connection, id: i64) -> Result<Vec<u8>> {
    Ok(conn.query_row("SELECT data FROM images WHERE id = ?1", [id], |r| r.get(0))?)
}

/// Deletes pictures that no note shows any more. This waits for the next start,
/// because until then undo in the notepad can still bring a picture back.
fn drop_unused_images(conn: &mut Connection) -> Result<()> {
    let tx = conn.transaction()?;
    let mut used = HashSet::new();
    {
        let mut q = tx.prepare("SELECT note FROM cards WHERE note LIKE '%data-image=%'")?;
        let mut rows = q.query([])?;
        while let Some(r) = rows.next()? {
            let note: String = r.get(0)?;
            for part in note.split("data-image=\"").skip(1) {
                used.extend(part.split('"').next().and_then(|id| id.parse::<i64>().ok()));
            }
        }
        for id in ids(&tx, "SELECT id FROM images WHERE id > ?1", 0)? {
            if !used.contains(&id) {
                tx.execute("DELETE FROM images WHERE id = ?1", [id])?;
            }
        }
    }
    Ok(tx.commit()?)
}

// --------------------------------------------------------------- checklist

const ITEM_IDS: &str = "SELECT id FROM checklist_items WHERE card_id = ?1 ORDER BY position";

pub fn add_item(conn: &mut Connection, card_id: i64, text: &str, index: usize) -> Result<ChecklistItem> {
    let tx = conn.transaction()?;
    let mut order = ids(&tx, ITEM_IDS, card_id)?;
    tx.execute(
        "INSERT INTO checklist_items (card_id, text, position) VALUES (?1, ?2, ?3)",
        params![card_id, text, order.len() as i64],
    )?;
    let id = tx.last_insert_rowid();
    insert_at(&mut order, id, index);
    renumber(&tx, "checklist_items", &order)?;
    tx.commit()?;
    Ok(ChecklistItem { id, text: text.into(), done: false })
}

pub fn update_item(conn: &Connection, id: i64, text: &str, done: bool) -> Result<()> {
    changed(conn.execute(
        "UPDATE checklist_items SET text = ?1, done = ?2 WHERE id = ?3",
        params![text, done, id],
    )?)
}

pub fn delete_item(conn: &Connection, id: i64) -> Result<()> {
    changed(conn.execute("DELETE FROM checklist_items WHERE id = ?1", [id])?)
}

// ---------------------------------------------------------------- settings

pub fn get_setting(conn: &Connection, key: &str) -> Result<Option<String>> {
    Ok(conn.query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| r.get(0)).optional()?)
}

pub fn set_setting(conn: &Connection, key: &str, value: &str) -> Result<()> {
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2",
        [key, value],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A project with cards a, b, c in To Do. Returns column ids and card ids.
    fn setup() -> (Connection, i64, Vec<i64>, Vec<i64>) {
        let mut c = prepare(Connection::open_in_memory().unwrap()).unwrap();
        let p = create_project(&mut c, " Game ").unwrap();
        assert_eq!(p.name, "Game");
        let cols: Vec<i64> = load_board(&c, p.id).unwrap().columns.iter().map(|k| k.id).collect();
        let cards = ["a", "b", "c"].map(|t| create_card(&c, cols[0], t).unwrap().id).to_vec();
        (c, p.id, cols, cards)
    }

    fn titles(c: &Connection, project: i64, column: i64) -> String {
        let board = load_board(c, project).unwrap();
        board.cards.iter().filter(|k| k.column_id == column).map(|k| k.title.as_str()).collect()
    }

    #[test]
    fn new_project_has_three_columns() {
        let (c, p, _, _) = setup();
        let names: Vec<_> = load_board(&c, p).unwrap().columns.into_iter().map(|k| (k.name, k.is_done)).collect();
        assert_eq!(names, [("To Do".into(), false), ("Doing".into(), false), ("Done".into(), true)]);
    }

    #[test]
    fn cards_move_within_and_between_columns() {
        let (mut c, p, k, id) = setup();
        move_card(&mut c, id[0], k[0], 2).unwrap();
        assert_eq!(titles(&c, p, k[0]), "bca");
        move_card(&mut c, id[2], k[1], 99).unwrap();
        move_card(&mut c, id[1], k[1], 0).unwrap();
        assert_eq!(titles(&c, p, k[0]), "a");
        assert_eq!(titles(&c, p, k[1]), "bc");
    }

    #[test]
    fn cards_cannot_move_to_another_project() {
        let (mut c, _, _, id) = setup();
        let other = create_project(&mut c, "Other").unwrap();
        let col = load_board(&c, other.id).unwrap().columns[0].id;
        assert!(move_card(&mut c, id[0], col, 0).is_err());
    }

    #[test]
    fn restored_card_returns_to_its_place() {
        let (mut c, p, k, id) = setup();
        trash_card(&mut c, id[1]).unwrap();
        assert_eq!(titles(&c, p, k[0]), "ac");
        assert_eq!(list_trash(&c).unwrap()[0].title, "b");
        restore_card(&mut c, id[1]).unwrap();
        assert_eq!(titles(&c, p, k[0]), "abc");
        assert!(list_trash(&c).unwrap().is_empty());
        assert!(restore_card(&mut c, id[1]).is_err());
    }

    #[test]
    fn deleting_a_column_keeps_every_card() {
        let (mut c, p, k, id) = setup();
        create_card(&c, k[1], "x").unwrap();
        trash_card(&mut c, id[0]).unwrap();
        assert!(delete_column(&mut c, k[0], k[0]).is_err());
        delete_column(&mut c, k[0], k[1]).unwrap();
        assert_eq!(titles(&c, p, k[1]), "xbc");
        restore_card(&mut c, id[0]).unwrap();
        assert_eq!(titles(&c, p, k[1]), "axbc");
    }

    #[test]
    fn columns_can_be_added_and_reordered() {
        let (mut c, p, k, _) = setup();
        let ideas = create_column(&c, p, "Ideas").unwrap().id;
        move_column(&mut c, ideas, 0).unwrap();
        assert_eq!(ids(&c, COLUMN_IDS, p).unwrap(), [ideas, k[0], k[1], k[2]]);
        assert!(update_column(&c, ideas, "  ", false).is_err());
    }

    #[test]
    fn checklist_keeps_order_and_state() {
        let (mut c, p, _, id) = setup();
        let one = add_item(&mut c, id[0], "one", 0).unwrap().id;
        add_item(&mut c, id[0], "three", 1).unwrap();
        add_item(&mut c, id[0], "two", 1).unwrap();
        update_item(&c, one, "one", true).unwrap();
        let list = &load_board(&c, p).unwrap().cards[0].checklist;
        let got: Vec<_> = list.iter().map(|i| (i.text.as_str(), i.done)).collect();
        assert_eq!(got, [("one", true), ("two", false), ("three", false)]);
    }

    #[test]
    fn deleting_a_project_removes_its_contents() {
        let (mut c, p, _, id) = setup();
        add_item(&mut c, id[0], "one", 0).unwrap();
        delete_project(&c, p).unwrap();
        for table in ["columns", "cards", "checklist_items"] {
            let n: i64 = c.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r.get(0)).unwrap();
            assert_eq!(n, 0, "{table}");
        }
    }

    #[test]
    fn edits_survive_reopening_the_file() {
        let dir = std::env::temp_dir().join(format!("todonote-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("t.db");
        let mut c = open(&file).unwrap();
        let p = create_project(&mut c, "P").unwrap().id;
        let col = load_board(&c, p).unwrap().columns[0].id;
        let id = create_card(&c, col, "t").unwrap().id;
        let edit = CardEdit {
            title: "new".into(),
            note: "<p>hi</p>".into(),
            color: "pink".into(),
            priority: Some("high".into()),
            due: Some("2027-01-02".into()),
        };
        update_card(&c, id, &edit).unwrap();
        drop(c);
        let c = open(&file).unwrap();
        let card = &load_board(&c, p).unwrap().cards[0];
        assert_eq!((card.title.as_str(), card.note.as_str(), card.color.as_str()), ("new", "<p>hi</p>", "pink"));
        assert_eq!((card.priority.as_deref(), card.due.as_deref()), (Some("high"), Some("2027-01-02")));
        drop(c);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_file_from_the_first_version_is_upgraded() {
        let c = Connection::open_in_memory().unwrap();
        c.execute_batch(MIGRATIONS[0]).unwrap();
        c.pragma_update(None, "user_version", 1).unwrap();
        c.execute("INSERT INTO projects (name, position) VALUES ('Old', 0)", []).unwrap();
        let c = prepare(c).unwrap();
        assert_eq!(list_projects(&c).unwrap()[0].name, "Old");
        add_image(&c, b"GIF89a").unwrap();
        c.pragma_update(None, "user_version", 99).unwrap();
        assert!(prepare(c).is_err());
    }

    #[test]
    fn pictures_stay_while_a_note_shows_them() {
        let (c, _, _, id) = setup();
        let kept = add_image(&c, b"GIF89a kept").unwrap();
        let unused = add_image(&c, b"GIF89a unused").unwrap();
        assert!(add_image(&c, b"<svg>").is_err());
        let note = format!("<p>x</p><img data-image=\"{kept}\">");
        c.execute("UPDATE cards SET note = ?1 WHERE id = ?2", params![note, id[0]]).unwrap();
        let c = prepare(c).unwrap();
        assert_eq!(get_image(&c, kept).unwrap(), b"GIF89a kept");
        assert!(get_image(&c, unused).is_err());
    }

    #[test]
    fn calendar_lists_deadlines_of_every_project() {
        let (mut c, _, _, id) = setup();
        let other = create_project(&mut c, "Other").unwrap();
        let col = load_board(&c, other.id).unwrap().columns[2].id;
        let x = create_card(&c, col, "x").unwrap().id;
        set_due(&c, id[0], "2027-02-01").unwrap();
        set_due(&c, id[1], "2027-01-03").unwrap();
        set_due(&c, x, "2027-01-02").unwrap();
        trash_card(&mut c, id[1]).unwrap();
        let got: Vec<_> = list_due(&c).unwrap().into_iter().map(|d| (d.title, d.project_name, d.is_done)).collect();
        assert_eq!(got, [("x".into(), "Other".into(), true), ("a".into(), "Game".into(), false)]);
    }
}
