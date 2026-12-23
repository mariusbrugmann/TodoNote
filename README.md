# TodoNote

Projects and notes for your own computer. Each project has To Do, Doing and Done columns, and every todo is a page with a checklist, formatted text and pictures. See a project as notes or as a board, and all your deadlines in a calendar. No account and no internet connection needed.

Light and dark mode follow your system. On Windows the accent color does too, and both update while the app is open.

## Installers

Every push to `main` builds the installers: `-setup.exe` for Windows, `.dmg` for Mac, `.deb` and `.AppImage` for Linux. Open the latest run under **Actions**, download them from **Artifacts** and attach them to a release. For the next release, raise `version` in `src-tauri/tauri.conf.json` first.

They are not signed with a paid certificate, so Windows and macOS warn the first time someone opens them. `.github/release-notes.md` has text for the release page that explains how to continue.

Their look comes from `src-tauri/installer`: `window.nsh` is the Windows installer and uninstaller window, and the numbered folders hold its pictures for each display scale.

## Run it from source

You need [Rust](https://rustup.rs) and [Node.js](https://nodejs.org) 22 or newer, plus what your system needs:

- **Windows:** "Desktop development with C++" from the [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/). WebView2 is already part of Windows 10 and 11.
- **macOS:** run `xcode-select --install`.
- **Linux (Debian/Ubuntu):** `sudo apt install libwebkit2gtk-4.1-dev build-essential libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev`

Then, in this folder:

```bash
npm install
```

```bash
npm run tauri dev
```

To make an installer for the system you are on:

```bash
npm run tauri build
```

The result is in `src-tauri/target/release/bundle`.

## Shortcuts

| Keys | What it does |
| --- | --- |
| Ctrl/Cmd + Z | Undo the last move or delete (inside a note, undo typing) |
| Ctrl/Cmd + 1, 2, 3 | Notes, Board, Calendar |
| Ctrl/Cmd + \ | Show or hide the list next to a note |
| Right-click a todo | Set or remove its deadline, edit it, or delete it |
| Enter on a todo | Open its page |
| Space on a todo | Pick it up, move it with the arrow keys, Space to drop, Escape to cancel |
| Escape | Go back to the board or calendar, or cancel a drag |

## Where your data is

Everything, pictures included, is in one SQLite file, `todonote.db`. To back it up, close TodoNote and copy the file.

- **Windows:** `%APPDATA%\app.todonote.desktop`
- **macOS:** `~/Library/Application Support/app.todonote.desktop`
- **Linux:** `~/.local/share/app.todonote.desktop`

## Code

- `src-tauri/src/db.rs`: all storage, with tests (`cargo test` in `src-tauri`)
- `src-tauri/src/lib.rs`: the commands the screen can call
- `src-tauri/src/accent.rs`: the Windows accent color
- `src/lib/store.ts`: app state, saving and undo
- `src/components`: the screen

The board and note editor are adapted from [Kanban Board](https://21st.dev/@uvain/components/kanban-board) and [Rich Text Editor](https://21st.dev/@uvain/components/rich-text-editor-toolbar) by Liro UI on 21st.dev.
