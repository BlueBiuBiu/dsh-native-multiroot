#!/usr/bin/env python3
"""Installer for DSH Workspace Project Groups (pure plugin, no app.asar changes).

Usage:
  python installer/install.py install
  python installer/install.py status
  python installer/install.py uninstall

Options:
  --home PATH         DSH_HOME (default: $DSH_HOME or ~/.dsh)
  --profile-dir PATH  desktop profile directory (default: <home>/profiles/desktop)

DSH's CLI refuses `--profile desktop` because the Electron application owns it,
so this installer does what a local plugin install needs directly:
  * copy the plugin package to <DSH_HOME>/plugins/dsh-native-multiroot
  * add the dependency and bundle to the desktop profile's package.json
  * make profile/node_modules/@local/dsh-multi-workspace point at the copy
No DSH installation files and no app.asar are touched.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PACKAGE = HERE.parent
BUNDLE = "@local/dsh-multi-workspace"
INSTALL_DIR_NAME = "dsh-native-multiroot"
FILES = ("package.json", "index.js", "client.js", "cordis.patch.yml", "icon.svg")
DIRS = ("locale", "docs")


def die(message: str):
    print("ERROR: " + message, file=sys.stderr)
    raise SystemExit(1)


def default_home() -> Path:
    env = os.environ.get("DSH_HOME")
    if env and env.strip():
        return Path(env)
    return Path.home() / ".dsh"


def default_profile(home: Path) -> Path:
    return home / "profiles" / "desktop"


def read_manifest(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def stable_dir(home: Path) -> Path:
    return home / "plugins" / INSTALL_DIR_NAME


def replace_dir_link(link: Path, target: Path):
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


def copy_plugin(dest: Path):
    if not (PACKAGE / "package.json").is_file():
        die("plugin package files not found at %s" % PACKAGE)
    dest.mkdir(parents=True, exist_ok=True)
    for name in FILES:
        src = PACKAGE / name
        if src.is_file():
            shutil.copy2(src, dest / name)
    for name in DIRS:
        src = PACKAGE / name
        if src.is_dir():
            shutil.copytree(src, dest / name, dirs_exist_ok=True)
    return dest


def cmd_install(home: Path, profile: Path):
    pkg = profile / "package.json"
    if not pkg.is_file():
        die("DSH profile not found at %s (is DSH Desktop installed and started once?)" % profile)
    try:
        manifest = read_manifest(pkg)
    except Exception as exc:
        die("cannot read profile package.json: %s" % exc)

    dest = copy_plugin(stable_dir(home))
    print("Copied plugin files to", dest)

    deps = manifest.setdefault("dependencies", {})
    deps[BUNDLE] = "link:" + str(dest).replace("\\", "/")
    prof = manifest.setdefault("dsh", {}).setdefault("profile", {})
    bundles = prof.setdefault("bundles", [])
    if BUNDLE not in bundles:
        bundles.append(BUNDLE)
    pkg.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Updated profile", pkg)
    print("  bundles includes", BUNDLE)

    link = profile / "node_modules"
    for part in BUNDLE.split("/"):
        link = link / part
    replace_dir_link(link, dest)
    print("Linked", link, "->", dest)
    print("")
    print("Done. Restart DeepSeek Harness. No app.asar changes were made.")


def cmd_uninstall(home: Path, profile: Path):
    pkg = profile / "package.json"
    if not pkg.is_file():
        die("DSH profile not found at %s" % profile)
    try:
        manifest = read_manifest(pkg)
    except Exception as exc:
        die("cannot read profile package.json: %s" % exc)
    prof = manifest.get("dsh", {}).get("profile", {})
    bundles = prof.get("bundles") or []
    if BUNDLE in bundles:
        prof["bundles"] = [b for b in bundles if b != BUNDLE]
        pkg.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("Removed", BUNDLE, "from profile bundles.")
    else:
        print("Plugin bundle was not enabled in this profile.")
    print("Restart DeepSeek Harness. The copied plugin files and project groups data are kept.")


def cmd_status(home: Path, profile: Path):
    dest = stable_dir(home)
    p = dest / "package.json"
    if p.is_file():
        m = read_manifest(p)
        print("plugin    : %s %s" % (m.get("name"), m.get("version")))
        print("location  : %s" % dest)
    else:
        print("plugin    : not installed at %s" % dest)
    pkg = profile / "package.json"
    if pkg.is_file():
        manifest = read_manifest(pkg)
        bundles = ((manifest.get("dsh") or {}).get("profile") or {}).get("bundles") or []
        print("profile   : %s" % profile)
        print("  bundle  : %s" % ("enabled" if BUNDLE in bundles else "not enabled"))
        print("  dependency: %s" % ((manifest.get("dependencies") or {}).get(BUNDLE, "<none>")))
    else:
        print("profile   : %s (package.json missing)" % profile)
    store = home / "storages" / "multiroot-projects.json"
    print("projects  : %s" % ("present" if store.is_file() else "none yet"))


def main():
    ap = argparse.ArgumentParser(description="Install/remove DSH Workspace Project Groups (pure plugin)")
    ap.add_argument("action", choices=["install", "status", "uninstall"])
    ap.add_argument("--home", help="DSH_HOME (default: $DSH_HOME or ~/.dsh)")
    ap.add_argument("--profile-dir", help="desktop profile directory")
    args = ap.parse_args()
    home = Path(args.home).expanduser().resolve() if args.home else default_home()
    profile = Path(args.profile_dir).expanduser().resolve() if args.profile_dir else default_profile(home)
    if args.action == "install":
        cmd_install(home, profile)
    elif args.action == "uninstall":
        cmd_uninstall(home, profile)
    else:
        cmd_status(home, profile)


if __name__ == "__main__":
    main()
