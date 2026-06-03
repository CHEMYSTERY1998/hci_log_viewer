# Tauri 2.x Packaging Design

## Goal

Package the HCI Log Viewer (vanilla JS web app) as a native Windows desktop application using Tauri 2.x with minimal changes.

## Approach: Minimal Rust Shell (方案 A)

Rust side only handles desktop integration; frontend code remains almost unchanged.

## Project Structure

```
src-tauri/
├── Cargo.toml
├── tauri.conf.json
├── icons/               # app icons (ico, png)
├── src/
│   └── main.rs          # minimal entry point
└── build.rs
```

## Rust Side (main.rs)

- Main window: title "HCI Log Viewer", 1200x800, resizable
- System tray icon with context menu (show/hide, quit)
- File association: `.log` files open in app, file path passed to frontend via Tauri event or URL query

## Frontend Changes

- `app.js`: check `window.__TAURI__` on startup, listen for file-open events from Tauri
- Drag-and-drop: no changes needed (WebView natively supports it)
- All existing logic untouched

## Build Output

- `npm run tauri dev` — dev mode with hot reload
- `npm run tauri build` — production NSIS installer for Windows

## Desktop Features

- System tray icon (show/hide window)
- File drag-and-drop (native)
- File type association (`.log` double-click)

## Platform

Windows only (current dev environment).
