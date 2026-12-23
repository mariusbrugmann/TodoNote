mod accent;
mod db;

use db::{Board, Card, CardEdit, ChecklistItem, Column, DueCard, Project, TrashedCard};
use rusqlite::Connection;
use std::sync::Mutex;
use tauri::{
    http::{header, Response, StatusCode},
    ipc::{InvokeBody, Request},
    Manager, RunEvent, State,
};

/// The open database, or the reason it could not be opened. Keeping the error
/// lets the window explain the problem instead of the app closing silently.
struct Store(Mutex<Result<Connection, String>>);

type Reply<T> = Result<T, String>;

impl Store {
    fn with<T>(&self, f: impl FnOnce(&mut Connection) -> db::Result<T>) -> Reply<T> {
        let mut guard = self.0.lock().map_err(|e| e.to_string())?;
        let conn = guard.as_mut().map_err(|e| e.clone())?;
        f(conn).map_err(|e| e.to_string())
    }
}

#[tauri::command]
fn list_projects(store: State<Store>) -> Reply<Vec<Project>> {
    store.with(|c| db::list_projects(c))
}

#[tauri::command]
fn create_project(store: State<Store>, name: String) -> Reply<Project> {
    store.with(|c| db::create_project(c, &name))
}

#[tauri::command]
fn rename_project(store: State<Store>, id: i64, name: String) -> Reply<()> {
    store.with(|c| db::rename_project(c, id, &name))
}

#[tauri::command]
fn delete_project(store: State<Store>, id: i64) -> Reply<()> {
    store.with(|c| db::delete_project(c, id))
}

#[tauri::command]
fn load_board(store: State<Store>, project_id: i64) -> Reply<Board> {
    store.with(|c| db::load_board(c, project_id))
}

#[tauri::command]
fn create_column(store: State<Store>, project_id: i64, name: String) -> Reply<Column> {
    store.with(|c| db::create_column(c, project_id, &name))
}

#[tauri::command]
fn update_column(store: State<Store>, id: i64, name: String, is_done: bool) -> Reply<()> {
    store.with(|c| db::update_column(c, id, &name, is_done))
}

#[tauri::command]
fn move_column(store: State<Store>, id: i64, index: usize) -> Reply<()> {
    store.with(|c| db::move_column(c, id, index))
}

#[tauri::command]
fn delete_column(store: State<Store>, id: i64, move_to: i64) -> Reply<()> {
    store.with(|c| db::delete_column(c, id, move_to))
}

#[tauri::command]
fn create_card(store: State<Store>, column_id: i64, title: String) -> Reply<Card> {
    store.with(|c| db::create_card(c, column_id, &title))
}

#[tauri::command]
fn update_card(store: State<Store>, id: i64, edit: CardEdit) -> Reply<()> {
    store.with(|c| db::update_card(c, id, &edit))
}

#[tauri::command]
fn move_card(store: State<Store>, id: i64, column_id: i64, index: usize) -> Reply<()> {
    store.with(|c| db::move_card(c, id, column_id, index))
}

#[tauri::command]
fn trash_card(store: State<Store>, id: i64) -> Reply<()> {
    store.with(|c| db::trash_card(c, id))
}

#[tauri::command]
fn restore_card(store: State<Store>, id: i64) -> Reply<()> {
    store.with(|c| db::restore_card(c, id))
}

#[tauri::command]
fn list_trash(store: State<Store>) -> Reply<Vec<TrashedCard>> {
    store.with(|c| db::list_trash(c))
}

#[tauri::command]
fn empty_trash(store: State<Store>) -> Reply<()> {
    store.with(|c| db::empty_trash(c))
}

#[tauri::command]
fn list_due(store: State<Store>) -> Reply<Vec<DueCard>> {
    store.with(|c| db::list_due(c))
}

#[tauri::command]
fn set_due(store: State<Store>, id: i64, due: String) -> Reply<()> {
    store.with(|c| db::set_due(c, id, &due))
}

/// The picture arrives as raw bytes, which is much faster than a JSON list.
#[tauri::command]
fn add_image(store: State<Store>, request: Request) -> Reply<i64> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("A picture was expected".into());
    };
    store.with(|c| db::add_image(c, data))
}

/// Answers `note-image://localhost/<id>`, which is how notes load pictures.
fn serve_image(store: &Store, path: &str) -> Response<Vec<u8>> {
    let found = path.trim_start_matches('/').parse().ok().and_then(|id| store.with(|c| db::get_image(c, id)).ok());
    let reply = match &found {
        Some(data) => Response::builder()
            .header(header::CONTENT_TYPE, db::image_type(data).unwrap_or("application/octet-stream"))
            // An id is never used twice, so the webview can keep its copy.
            .header(header::CACHE_CONTROL, "max-age=31536000, immutable"),
        None => Response::builder().status(StatusCode::NOT_FOUND),
    };
    reply.body(found.unwrap_or_default()).expect("a valid response")
}

#[tauri::command]
fn add_item(store: State<Store>, card_id: i64, text: String, index: usize) -> Reply<ChecklistItem> {
    store.with(|c| db::add_item(c, card_id, &text, index))
}

#[tauri::command]
fn update_item(store: State<Store>, id: i64, text: String, done: bool) -> Reply<()> {
    store.with(|c| db::update_item(c, id, &text, done))
}

#[tauri::command]
fn delete_item(store: State<Store>, id: i64) -> Reply<()> {
    store.with(|c| db::delete_item(c, id))
}

#[tauri::command]
fn get_setting(store: State<Store>, key: String) -> Reply<Option<String>> {
    store.with(|c| db::get_setting(c, &key))
}

#[tauri::command]
fn set_setting(store: State<Store>, key: String, value: String) -> Reply<()> {
    store.with(|c| db::set_setting(c, &key, &value))
}

fn open_store(app: &tauri::App) -> Reply<Connection> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("{}: {e}", dir.display()))?;
    let file = dir.join("todonote.db");
    db::open(&file).map_err(|e| format!("{}: {e}", file.display()))
}

/// The window is made here and not by the config, so that it can start in the
/// page's own background color. Otherwise a dark window begins with a white flash.
fn open_window(app: &tauri::App) -> tauri::Result<()> {
    let config = &app.config().app.windows[0];
    let window = tauri::WebviewWindowBuilder::from_config(app, config)?;
    #[cfg(windows)]
    let window = if accent::is_dark() {
        window.background_color(tauri::window::Color(22, 22, 20, 255))
    } else {
        window
    };
    window.build()?;
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        // Two copies would overwrite each other's notes, so a second launch
        // brings the first window forward instead.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .register_uri_scheme_protocol("note-image", |ctx, request| {
            serve_image(&ctx.app_handle().state::<Store>(), request.uri().path())
        })
        .setup(|app| {
            app.manage(Store(Mutex::new(open_store(app))));
            accent::watch(app.handle());
            open_window(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_projects,
            create_project,
            rename_project,
            delete_project,
            load_board,
            create_column,
            update_column,
            move_column,
            delete_column,
            create_card,
            update_card,
            move_card,
            trash_card,
            restore_card,
            list_trash,
            empty_trash,
            list_due,
            set_due,
            add_image,
            add_item,
            update_item,
            delete_item,
            get_setting,
            set_setting,
            accent::get_accent,
        ])
        .build(tauri::generate_context!())
        .expect("TodoNote could not start")
        .run(|app, event| {
            // Closing the database folds its -wal side file back in, so that
            // todonote.db alone is a complete backup.
            if let RunEvent::Exit = event {
                if let Ok(mut store) = app.state::<Store>().0.lock() {
                    *store = Err("TodoNote is closing".into());
                }
            }
        });
}
