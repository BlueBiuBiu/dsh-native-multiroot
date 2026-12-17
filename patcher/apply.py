#!/usr/bin/env python3
"""Portable installer for the DSH native multi-root workspace beta.

Runs on the user's own machine: nothing here redistributes DeepSeek's app.asar.
The patch is generated locally from the user's installed DSH 0.3.0-rc.2 app.asar.

Usage:
  python apply.py status
  python apply.py install
  python apply.py uninstall

Options:
  --asar PATH       explicit app.asar path (default: %LOCALAPPDATA%\\Programs\\DeepSeek Harness\\resources\\app.asar)
  --profile PATH    explicit DSH profile directory (default: ~/.dsh/profiles/desktop, or $DSH_HOME)
  --force           skip the "DSH is running" check and allow installer use against custom paths
  --skip-plugin     only patch app.asar; do not install the client plugin into the profile
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
RELEASE = HERE.parent
PLUGIN_DIR = RELEASE / "plugin"
MANIFEST = json.loads((HERE / "manifest.json").read_text(encoding="utf-8"))
SUPPORTED = MANIFEST["supported"]
ENTRY_BY_ORIGINAL = {entry["originalAsarSha256"].upper(): entry for entry in SUPPORTED}
ENTRY_BY_PATCHED = {entry["patchedAsarSha256"].upper(): entry for entry in SUPPORTED}
LEGACY_PATCHED_HASHES = {h.upper() for h in MANIFEST.get("legacyPatchedAsarSha256", [])}
BUNDLE = MANIFEST["pluginBundle"]
BACKUP_NAME = MANIFEST["backupName"]


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest().upper()


def die(message: str, code: int = 1):
    print("ERROR: " + message, file=sys.stderr)
    raise SystemExit(code)


def default_asar() -> Path | None:
    local = os.environ.get("LOCALAPPDATA")
    if not local:
        return None
    return Path(local) / "Programs" / "DeepSeek Harness" / "resources" / "app.asar"


def default_profile() -> Path:
    home = os.environ.get("DSH_HOME")
    base = Path(home) if home else Path.home() / ".dsh"
    return base / "profiles" / "desktop"


def resolve_paths(args):
    asar = Path(args.asar).expanduser().resolve() if args.asar else default_asar()
    if asar is None or not asar.is_file():
        die("app.asar not found. Pass --asar \"<...>\\resources\\app.asar\".")
    profile = Path(args.profile).expanduser().resolve() if args.profile else default_profile()
    return asar, profile


def dsh_running() -> bool:
    if os.name != "nt":
        return False
    try:
        out = subprocess.run(
            ["tasklist", "/FI", "IMAGENAME eq DeepSeek Harness.exe", "/NH"],
            capture_output=True, text=True, errors="ignore", timeout=15,
        ).stdout
        return "DeepSeek Harness.exe" in out
    except Exception:
        return False


def ensure_dsh_closed(args):
    if args.force:
        return
    if dsh_running():
        die("DSH is running. Quit DeepSeek Harness completely first, then run the installer again.\n"
            "       (Use --force only for tests against a copy of app.asar.)")


def load_patch_module(name: str):
    path = HERE / (name + ".py")
    spec = importlib.util.spec_from_file_location("mw_" + name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def apply_patch_chain(original: Path, target: Path, expected_hash: str):
    """Run patch_v1..patch_v6 in a temp directory and atomically replace target."""
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    with tempfile.TemporaryDirectory(prefix="dsh-multiroot-patch-") as tdname:
        td = Path(tdname)
        work_orig = td / "app.asar.orig"
        shutil.copy2(original, work_orig)

        m1 = load_patch_module("patch_v1")
        m1.ORIG = str(work_orig)
        out1 = td / "p1.asar"
        old_argv = sys.argv
        sys.argv = ["patch_v1", str(out1)]
        try:
            m1.main()
        finally:
            sys.argv = old_argv

        prev = out1
        for index in (2, 3, 4, 5, 6):
            module = load_patch_module("patch_v" + str(index))
            out = td / ("p%d.asar" % index)
            module.IN = str(prev)
            module.OUT = str(out)
            module.main()
            prev = out

        got = sha256(prev)
        if got != expected_hash:
            die("patched asar hash mismatch: %s (expected %s). Nothing was installed." % (got, expected_hash))

        staging = target.with_name(target.name + ".multiroot-new")
        shutil.copy2(prev, staging)
        os.replace(staging, target)


def read_pnpm_store_dir(profile: Path) -> str | None:
    modules = profile / "node_modules" / ".modules.yaml"
    if not modules.is_file():
        return None
    try:
        text = modules.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return None
    m = re.search(r'"storeDir"\s*:\s*"((?:[^"\\]|\\.)*)"', text)
    if not m:
        return None
    try:
        return json.loads('"' + m.group(1) + '"')
    except Exception:
        return None


def stable_plugin_dir(profile: Path) -> Path:
    """Persistent copy owned by the installation, independent of the unzip dir."""
    return profile.parent.parent / "plugins" / "dsh-native-multiroot"


def copy_plugin_to_stable(profile: Path) -> Path:
    dest = stable_plugin_dir(profile)
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not PLUGIN_DIR.is_dir():
        die("bundled plugin directory not found: %s" % PLUGIN_DIR)
    shutil.copytree(PLUGIN_DIR, dest, dirs_exist_ok=True)
    print("Copied plugin files to %s" % dest)
    return dest


def replace_dir_link(link: Path, target: Path):
    """Make `link` point at `target` without ever deleting the target's files."""
    if link.exists() or link.is_symlink():
        if link.is_symlink():
            link.unlink()
        elif hasattr(os.path, "isjunction") and os.path.isjunction(link):
            subprocess.run(["cmd", "/c", "rmdir", str(link)], check=True, capture_output=True, text=True)
        elif link.is_dir():
            shutil.rmtree(link)
        else:
            link.unlink()
    link.parent.mkdir(parents=True, exist_ok=True)
    try:
        os.symlink(str(target), str(link), target_is_directory=True)
    except OSError:
        subprocess.run(["cmd", "/c", "mklink", "/J", str(link), str(target)], check=True, capture_output=True, text=True)


def manual_install_plugin(profile: Path, plugin_dest: Path):
    """Desktop profiles are owned by the Electron app; dsh plugin CLI refuses them.

    Do what plugin_manager's install does for the runtime: add the bundle to
    `dsh.profile.bundles`, point the dependency at the stable plugin copy, and
    make the `@local/...` link resolvable from the profile's node_modules.
    """
    pkg = profile / "package.json"
    manifest = json.loads(pkg.read_text(encoding="utf-8"))
    deps = manifest.setdefault("dependencies", {})
    deps[BUNDLE] = "link:" + str(plugin_dest).replace("\\", "/")
    profile_section = (manifest.setdefault("dsh", {})).setdefault("profile", {})
    bundles = profile_section.setdefault("bundles", [])
    if BUNDLE not in bundles:
        bundles.append(BUNDLE)
    pkg.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    link = profile / "node_modules"
    for part in BUNDLE.split("/"):
        link = link / part
    replace_dir_link(link, plugin_dest)
    print("Desktop profile plugin registered directly (%s -> %s)." % (BUNDLE, plugin_dest))


def install_plugin(profile: Path, asar: Path, exe_arg: str | None = None):
    pkg = profile / "package.json"
    if not pkg.is_file():
        die("DSH profile not found at %s (expected package.json). Is DSH desktop installed and started once?" % profile)
    try:
        manifest = json.loads(pkg.read_text(encoding="utf-8"))
    except Exception as e:
        die("cannot read profile package.json: %s" % e)

    if exe_arg:
        exe = Path(exe_arg).expanduser().resolve()
    else:
        exe = asar.parent.parent / "DeepSeek Harness.exe"
        if not exe.is_file():
            fallback = default_asar()
            if fallback is not None:
                exe = fallback.parent.parent / "DeepSeek Harness.exe"
    if not exe.is_file():
        die("DeepSeek Harness.exe not found at %s" % exe)
    bin_arg = str(asar) + "\\dsh\\node_modules\\@deepseek-ai\\dsh\\lib\\bin.js"

    env = os.environ.copy()
    env["ELECTRON_RUN_AS_NODE"] = "1"
    env["DSH_HOME"] = str(profile.parent.parent)
    for key in ("DSH_PROFILE", "DSH_PROFILE_DIR", "DSH_INSTALL_DIR", "DSH_NODE_EXECUTABLE"):
        env.pop(key, None)

    plugin_dest = copy_plugin_to_stable(profile)
    if profile.name.lower() == "desktop":
        print("Desktop profile is managed by the Electron app; installing plugin without dsh CLI ...")
        manual_install_plugin(profile, plugin_dest)
        print("Plugin installed (%s)." % BUNDLE)
        return

    cmd = [str(exe), bin_arg, "plugin", "--profile", profile.name, "add", str(plugin_dest)]
    store = read_pnpm_store_dir(profile)
    if store:
        cmd += ["--store-dir", store]

    print("Installing plugin into %s ..." % profile)
    try:
        result = subprocess.run(
            cmd, env=env, capture_output=True, text=True, errors="replace", timeout=300,
        )
    except subprocess.TimeoutExpired:
        die("plugin install timed out")
    if result.returncode != 0:
        tail = ((result.stdout or "") + "\n" + (result.stderr or "")).strip()[-3000:]
        die("DSH plugin install failed (exit %s):\n%s" % (result.returncode, tail))

    manifest = json.loads(pkg.read_text(encoding="utf-8"))
    profile_section = ((manifest.setdefault("dsh", {})).setdefault("profile", {}))
    bundles = profile_section.setdefault("bundles", [])
    if BUNDLE not in bundles:
        # `dsh plugin add` is a no-op when the dependency is already installed
        # (for example after a reinstall following uninstall). Register the
        # bundle explicitly so re-enabling works.
        bundles.append(BUNDLE)
        pkg.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("Registered %s in profile bundles." % BUNDLE)
    print("Plugin installed (%s)." % BUNDLE)


def uninstall_plugin(profile: Path):
    pkg = profile / "package.json"
    if not pkg.is_file():
        print("Profile not found, skipping plugin removal: %s" % pkg)
        return
    try:
        manifest = json.loads(pkg.read_text(encoding="utf-8"))
    except Exception as e:
        die("cannot read profile package.json: %s" % e)
    profile_section = (manifest.get("dsh") or {}).get("profile") or {}
    bundles = profile_section.get("bundles") or []
    before = list(bundles)
    profile_section["bundles"] = [b for b in bundles if b != BUNDLE]
    if profile_section["bundles"] != before:
        pkg.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("Removed %s from profile bundles." % BUNDLE)
    else:
        print("Plugin bundle was not enabled in this profile.")


def print_status(asar: Path, profile: Path):
    if not asar.is_file():
        die("app.asar not found: %s" % asar)
    current = sha256(asar)
    if current in ENTRY_BY_PATCHED:
        state = "PATCHED v6 (%s)" % ENTRY_BY_PATCHED[current]["version"]
    elif current in LEGACY_PATCHED_HASHES:
        state = "PATCHED (legacy beta; run install to refresh)"
    elif current in ENTRY_BY_ORIGINAL:
        state = "ORIGINAL (%s)" % ENTRY_BY_ORIGINAL[current]["version"]
    else:
        state = "UNKNOWN / different DSH version"
    backup = asar.with_name(BACKUP_NAME)
    if backup.is_file():
        backup_hash = sha256(backup)
        if backup_hash in ENTRY_BY_ORIGINAL:
            backup_state = "%s (original %s)" % (backup, ENTRY_BY_ORIGINAL[backup_hash]["version"])
        else:
            backup_state = "%s (unexpected hash)" % backup
    else:
        backup_state = "not found"
    print("app.asar : %s" % asar)
    print("  sha256 : %s" % current)
    print("  state  : %s" % state)
    print("  backup : %s" % backup_state)
    print("  supported: %s" % ", ".join(e["version"] for e in SUPPORTED))
    pkg = profile / "package.json"
    if pkg.is_file():
        manifest = json.loads(pkg.read_text(encoding="utf-8"))
        bundles = (((manifest.get("dsh") or {}).get("profile") or {}).get("bundles") or [])
        print("profile  : %s" % profile)
        print("  plugin : %s" % ("enabled" if BUNDLE in bundles else "not enabled"))
    else:
        print("profile  : %s (package.json missing)" % profile)
    print("DSH running: %s" % ("yes" if dsh_running() else "no"))


def do_install(args):
    asar, profile = resolve_paths(args)
    current = sha256(asar)
    entry = ENTRY_BY_PATCHED.get(current)
    if entry is not None:
        print("app.asar is already patched (v6 for %s)." % entry["version"])
    elif current in ENTRY_BY_ORIGINAL or current in LEGACY_PATCHED_HASHES:
        ensure_dsh_closed(args)
        backup = asar.with_name(BACKUP_NAME)
        if current in ENTRY_BY_ORIGINAL:
            entry = ENTRY_BY_ORIGINAL[current]
            if backup.is_file() and sha256(backup) != current:
                print("Existing backup is for another DSH build; replacing it with the current original.")
            shutil.copy2(asar, backup)
            print("Backup saved: %s" % backup)
            patch_source = asar
        else:
            print("app.asar is a legacy beta patch; rebuilding the current patch from the original backup ...")
            if not backup.is_file():
                die("cannot rebuild: original backup %s is missing. Restore DSH, then install again." % backup)
            source_hash = sha256(backup)
            entry = ENTRY_BY_ORIGINAL.get(source_hash)
            if entry is None:
                die("cannot rebuild: backup hash %s is not a supported DSH original" % source_hash)
            patch_source = backup
        expected_hash = entry["patchedAsarSha256"].upper()
        print("Applying native multi-root patch (v1 .. v6) for DSH %s ..." % entry["version"])
        apply_patch_chain(patch_source, asar, expected_hash)
        print("app.asar patched for %s." % entry["version"])
    else:
        versions = ", ".join(e["version"] for e in SUPPORTED)
        die("This DSH app.asar is not a supported original.\n"
            "       sha256=%s\n"
            "       supported: %s\n"
            "       No files were changed. This beta supports DSH %s." % (current, versions, versions))

    if not args.skip_plugin:
        install_plugin(profile, asar, args.exe)

    print("")
    print("Done. Restart DeepSeek Harness to load the multi-root workspace support.")


def do_uninstall(args):
    asar, profile = resolve_paths(args)
    current = sha256(asar)
    if current in ENTRY_BY_PATCHED or current in LEGACY_PATCHED_HASHES:
        backup = asar.with_name(BACKUP_NAME)
        if not backup.is_file():
            die("original backup is missing; cannot restore app.asar. Reinstall DSH.")
        backup_hash = sha256(backup)
        if current in ENTRY_BY_PATCHED:
            expected_original = ENTRY_BY_PATCHED[current]["originalAsarSha256"].upper()
            if backup_hash != expected_original:
                die("backup %s does not match this DSH version; refusing to restore it." % backup)
        elif backup_hash not in ENTRY_BY_ORIGINAL:
            die("original backup has an unexpected hash; cannot restore app.asar.")
        ensure_dsh_closed(args)
        shutil.copy2(backup, asar)
        print("Restored original app.asar (%s)." % ENTRY_BY_ORIGINAL[backup_hash]["version"])
    elif current in ENTRY_BY_ORIGINAL:
        print("app.asar is already original (%s)." % ENTRY_BY_ORIGINAL[current]["version"])
    else:
        print("app.asar has an unknown hash (likely a different DSH version); leaving it untouched.")

    uninstall_plugin(profile)
    print("Restart DeepSeek Harness. The plugin copy in node_modules may remain; it is no longer enabled.")


def main():
    parser = argparse.ArgumentParser(description="Install/uninstall the DSH native multi-root workspace beta")
    parser.add_argument("action", choices=["status", "install", "uninstall"])
    parser.add_argument("--asar")
    parser.add_argument("--exe")
    parser.add_argument("--profile")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--skip-plugin", action="store_true")
    args = parser.parse_args()
    asar, profile = resolve_paths(args)
    if args.action == "status":
        print_status(asar, profile)
    elif args.action == "install":
        do_install(args)
    else:
        do_uninstall(args)


if __name__ == "__main__":
    main()
