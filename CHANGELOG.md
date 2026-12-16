# Changelog

## Unreleased

### Fixed

- Choose-folder now uses the Desktop preload fast path (`globalThis.__DSH_DIRECTORY_PICKER__.pick()`) when available, like the official directory flow. Previously the dialog always went through `uiWorkspace.pickDirectory()` (Remote -> Host -> Win32 dialog worker), which could take ~20 seconds to open on Desktop. The web fallback still uses the Remote picker.

## 1.0.0-beta.1 — 2026-12-16

First public beta for **DSH Desktop 0.3.0-rc.2 on Windows**.

### Added

- Native multi-root workspace data model: `path` (primary root) + `roots` list, stored in `storages/workspace.json` (paths referenced only, no copying, no junctions).
- Create dialog (via the official "Add workspace" button) with multiple folders.
- Manage existing workspace dialog: add/remove folders; the primary folder cannot be removed.
- Workspace roots shared with the model through the runtime context (`Workspace roots: [...]`).
- Multi-root directory listing, file search, file read/stat and watch in `workspaceFiles`, exposed in the file tree via virtual alias folders.
- Duplicate root folder names are disambiguated by parent folder name (e.g. `common (dup-a)`).
- `/multiws-cd [root path or folder name]` to switch the session working directory to another root.
- Extra roots added to the writable set and to the Windows ACL grant.
- Portable `patcher/apply.py` with `install`, `uninstall`, `status`; version/hash checks; backup and restore of `app.asar`.

### Known limits

- Windows only; tested on DSH Desktop 0.3.0-rc.2 only. `app.asar` patch is hash-locked to this build.
- Other roots appear as alias folders under the current root, not as peer top-level roots.
- A DSH upgrade overwrites `app.asar`; uninstall before upgrading.
- `watch` was verified in a CLI test instance, not exhaustively in the desktop UI.
- Beta quality; keep the original backup and use `status`/`uninstall` if anything looks wrong.
