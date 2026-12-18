# Changelog

## 2.0.0-beta.1 — 2026-12-18

### Changed — rewritten as a pure plugin

- **No `app.asar` patch.** The plugin no longer modifies DSH core data, `workspaceFiles`, or sandbox policy code; it uses only official extension points (`workingDirectory.set`, `sandboxPolicy.registerWritableRoot`, `systemPrompt.context`, client slots and the Host webserver).
- Workspace → project group: the workspace's official `path` is the primary project; related projects (frontend/backend/…) are stored in `$DSH_HOME/storages/multiroot-projects.json` instead of a patched `workspace.roots`.
- The model context lists **all** projects of the group and the active one; the file tree and search show **only the active project**. `/multiws-cd` switches the active project by changing the session working directory.
- A project switcher dropdown now appears in the files panel toolbar (`sidebar.right.tab.files.actions`) when the active workspace has a project group.
- Legacy roots left in `workspace.json` by the abandoned 1.x patch are migrated automatically into project groups on first load (five groups were migrated in the author's install).
- New `installer/install.py` + `install.ps1` / `install.cmd` for the pure plugin: copies the package to `<DSH_HOME>/plugins/dsh-native-multiroot`, updates the desktop profile dependency/bundles and node_modules link (no DSH CLI; desktop profile is Electron-managed).
- `engines.dsh` relaxed to `>=0.3.0-rc.2 <0.4.0-0`; verified on DSH Desktop 0.3.0-rc.3 with the official `app.asar` (`CE00D0E1…`).

### Removed

- The 1.x `patcher/` scripts, version/hash tables and app.asar backup handling (still available in the 1.x tags, e.g. `v1.0.0-beta.3`).

## 1.0.0-beta.3 — 2026-12-17

### Added

- DSH Desktop **0.3.0-rc.3** support. The seven DSH source files touched by the patch are byte-for-byte identical between rc.2 and rc.3; only the `app.asar` hash differs, so the same v1-v6 patch chain produces the rc.3 patched build (`9EE57E92…`).
- The installer/patcher now uses a version table (`manifest.json` → `supported`). It reads the installed `app.asar` original hash, selects the matching DSH build, applies the patch, and checks that build's expected patched hash.
- When installing over a newer DSH original, the `app.asar.multiroot-orig` backup is refreshed to that original; uninstall restores the backup only if it matches the patched build's version.
- Plugin `engines.dsh` now accepts `0.3.0-rc.2 || 0.3.0-rc.3` (exact union; rc.4+ is still rejected as incompatible until added to the table).

## 1.0.0-beta.2 — 2026-12-16

### Changed

- Multi-root search now runs one ripgrep per root concurrently (`Promise.all`) instead of sequentially, so latency no longer multiplies with the root count. Measured on the test host: v5 46s(timeout) / 36s / 24s vs v6 13s / 9.5s / 26.5s.

### Fixed

- Removing a root that contains the session's current working directory now moves the working directory back to the workspace's primary root before removing the root.
- The installer now copies the plugin to `<DSH_HOME>/plugins/dsh-native-multiroot` and registers that stable path, so deleting or moving the unpacked release folder no longer breaks the installed plugin.

### Upgrading from 1.0.0-beta.1

- Run the installer again. It recognises the older patched `app.asar` hash, rebuilds the current patch from `app.asar.multiroot-orig`, and re-registers the plugin from its stable directory. Keep `app.asar.multiroot-orig` in `resources`.

## 1.0.0-beta.1 — 2026-12-16

First public beta for **DSH Desktop 0.3.0-rc.2 on Windows**.

### Fixed (also included in the re-tagged beta.1 zip)

- Choose-folder now uses the Desktop preload fast path (`globalThis.__DSH_DIRECTORY_PICKER__.pick()`) when available, like the official directory flow. Previously the dialog always went through `uiWorkspace.pickDirectory()` (Remote -> Host -> Win32 dialog worker), which could take ~20 seconds to open on Desktop. The web fallback still uses the Remote picker.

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
