# Developer tests

These tests are for maintainers, not end users.

## smoke.py

Starts a throwaway DSH web Host from a **patched app.asar** against an existing
test DSH_HOME/profile (do not point it at your real desktop profile), then drives
the Remote API.

```powershell
python tests\smoke.py --asar C:\path\to\app.asar --home C:\path\to\test-home `
  --profile native-test --exe "C:\...\DeepSeek Harness.exe"
```

It checks:

- `commands/list` has `multiws`, `multiws-remove-root`, `multiws-cd`
- primary listing contains the extra-root alias; listing through the alias works
- `workspaceFiles/read` through the alias works
- `workspaceFiles/search` returns alias-prefixed results (one retry for a slow first ripgrep start)
- `/multiws-cd` switches cwd to another root and back
- `/multiws` adds a temporary extra root (shows as alias) and `/multiws-remove-root` removes it

The test DSH_HOME should contain a workspace with at least one extra root and a
session. The patched app.asar must have a sibling `app.asar.unpacked` (copy/
junction the official one if you use an asar copy).

Result on 2026-12-16 with v5: **PASS: all smoke checks passed**.

Result on 2026-12-16 with v6 (parallel search + remove-current-cwd guard):
**PASS: all smoke checks passed** (the smoke now also switches cwd to a temporary
extra root, removes it, and verifies the cwd moved back to the primary root and
that `/multiws-cd primary` succeeds again).

v6 parallel search measurements on this slow test host: 13.0s / 9.5s / 26.5s
(3/3 succeeded) vs v5 46.3s (timeout) / 35.9s / 23.9s.

Result on 2026-12-17 with rc.3 (v6 patch applied to rc.3 original, hash
9EE57E92…): **PASS: all smoke checks passed**. The rc.3 patched build was
built from DSH 0.3.0-rc.3 original app.asar `CE00D0E1…`.

## Restart loop

A 3-round cold start / authenticate / `commands/list` / kill loop was also run
against the same test Host: 3/3 OK (23.6s, 23.2s, 17.7s).

## Crash investigation notes (2026-12-16)

After the v5 desktop restart there were two Host startup crashes (11:01 and
11:04 local), then a main crash while the recovery path was reinstalling. The
captured Host log says:

- `Error: dsh desktop host exited with 134: FATAL ERROR: Error::ThrowAsJavaScriptException napi_throw`
- native stack in `node::SetAbortHandler` / `napi_fatal_error` / V8 module evaluation
- JavaScript stack in `node-addon-native-custom-loader/lib/index.js:572 (requireBuiltin)` ->
  `node-addon-require-builtin` -> `dsh-app-boot/lib/worker/profile-resolution-bootstrap.js`
  (`internalModules` / `installRuntimeInterception`)

It does not show a JS exception thrown by the multi-root modules. The same day's
desktop later ran 37+ minutes without a new crash; after recovery the 3-round
cold-start loop and the full smoke test passed. There is also an unrelated old
crash log from 12-15 on DSH 0.2.0-rc.2. We could not prove the cause conclusively;
treat the beta as potentially unstable and report the crash log if it recurs.

Crash logs live at `%APPDATA%\@deepseek-ai\dsh-desktop\logs\crash-*.log`.

Note: DSH's recovery action "禁用第三方插件、备份 profile patch 并重启" renames
`cordis.patch.yml` to `cordis.patch.yml.bak-<ts>` and resets
`dsh.profile.bundles` to official bundles. It does not delete credentials. See
the README troubleshooting section for recovery.
