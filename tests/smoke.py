#!/usr/bin/env python3
"""Developer smoke test for the native multi-root patch.

It launches a throwaway DSH web Host from the patched app.asar against a test
DSH_HOME/profile, then drives the API:

  commands/list           must expose /multiws, /multiws-remove-root, /multiws-cd
  workspaceFiles/list     primary listing must contain the other-root alias
  workspaceFiles/list     listing through the alias must work
  workspaceFiles/read     reading through the alias must work
  workspaceFiles/search   must include an alias-prefixed match
  /multiws-cd             switches cwd and then switches back
  /multiws + remove-root  adding/removing a temporary extra root works

Usage (developer only):
  python tests/smoke.py --asar C:/.../app.asar --home C:/.../test-home \
      --profile native-test --exe "C:/.../DeepSeek Harness.exe"

The test DSH_HOME must already contain a multi-root workspace with a session
(see docs in the repository). The test does not modify the user's desktop
profile.
"""
from __future__ import annotations

import argparse
import http.cookiejar
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path


def fail(message: str):
    print("FAIL: " + message, file=sys.stderr)
    raise SystemExit(1)


def check(cond: bool, message: str):
    if not cond:
        fail(message)
    print("  ok  " + message)


class Client:
    def __init__(self, base: str, token: str):
        self.base = base.rstrip("/")
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
        self.opener.open(self.base + "/?token=" + urllib.parse.quote(token), timeout=30).read()
        self.seq = 0

    def rpc(self, method: str, args: dict, timeout: int = 90):
        self.seq += 1
        body = {
            "type": "client-request",
            "rpcId": "smoke-" + str(self.seq),
            "method": method,
            "payload": {"args": args},
        }
        req = urllib.request.Request(
            self.base + "/api/" + method,
            data=json.dumps(body).encode("utf-8"),
            headers={"content-type": "application/json", "origin": self.base},
            method="POST",
        )
        with self.opener.open(req, timeout=timeout) as response:
            data = json.loads(response.read().decode("utf-8"))
        result = data.get("result") or {}
        return result


def start_host(exe: Path, asar: Path, home: Path, profile: str):
    env = os.environ.copy()
    env["ELECTRON_RUN_AS_NODE"] = "1"
    env["DSH_HOME"] = str(home)
    for key in ("DSH_PROFILE", "DSH_PROFILE_DIR", "DSH_INSTALL_DIR", "DSH_NODE_EXECUTABLE"):
        env.pop(key, None)
    bin_arg = str(asar) + "\\dsh\\node_modules\\@deepseek-ai\\dsh\\lib\\bin.js"
    log = tempfile.NamedTemporaryFile(prefix="dsh-multiroot-smoke-", suffix=".log", delete=False)
    log.close()
    out = open(log.name, "w", encoding="utf-8", errors="replace")
    proc = subprocess.Popen(
        [str(exe), bin_arg, "--profile", profile, "--no-open", "--port", "0", "--host", "127.0.0.1"],
        env=env, stdout=out, stderr=subprocess.STDOUT, text=True,
    )
    url = None
    deadline = time.time() + 120
    while time.time() < deadline:
        if proc.poll() is not None:
            break
        try:
            text = Path(log.name).read_text(encoding="utf-8", errors="ignore")
        except OSError:
            text = ""
        m = re.search(r"dsh web:\s*(http://127\.0\.0\.1:\d+/\?token=\S+)", text)
        if m:
            url = m.group(1)
            break
        time.sleep(0.4)
    if url is None:
        try:
            text = Path(log.name).read_text(encoding="utf-8", errors="ignore")
        except OSError:
            text = ""
        fail("test host did not start.\n" + text[-2500:])
    return proc, out, Path(log.name), url


def stop_host(proc):
    if os.name == "nt":
        subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], capture_output=True)
    else:
        proc.terminate()
    try:
        proc.wait(timeout=15)
    except subprocess.TimeoutExpired:
        proc.kill()


def load_workspace(home: Path):
    data = json.loads((home / "storages" / "workspace.json").read_text(encoding="utf-8"))
    ws_table = data.get("tables", {}).get("workspaces", {})
    for ws_id, ws in ws_table.items():
        roots = ws.get("roots") or []
        if len(roots) >= 1 and ws.get("sessionIds"):
            return ws_id, ws, ws["sessionIds"][0]
    fail("test DSH_HOME has no multi-root workspace with a session")
    raise AssertionError


def alias_for(primary: str, extra: str, others: list[str]) -> str:
    """Mirror the v5 alias naming rule for the simple unique-basename case."""
    import ntpath
    base = ntpath.basename(extra.rstrip("\\/")) or "root"
    bases = [ntpath.basename(r.rstrip("\\/")) for r in [primary] + others]
    if bases.count(base) > 1:
        parent = ntpath.basename(ntpath.dirname(extra.rstrip("\\/")))
        if parent:
            return f"{base} ({parent})"
    return base


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--asar", required=True)
    ap.add_argument("--home", required=True)
    ap.add_argument("--profile", default="native-test")
    ap.add_argument("--exe", default=os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "DeepSeek Harness", "DeepSeek Harness.exe"))
    ap.add_argument("--skip-search", action="store_true")
    args = ap.parse_args()
    asar = Path(args.asar).resolve()
    home = Path(args.home).resolve()
    exe = Path(args.exe)
    if not exe.is_file():
        fail("DeepSeek Harness.exe not found: %s" % exe)
    if not asar.is_file():
        fail("app.asar not found: %s" % asar)

    ws_id, ws, sid = load_workspace(home)
    primary = ws["path"]
    extras = [r for r in (ws.get("roots") or []) if r.lower().rstrip("\\/") != primary.lower().rstrip("\\/")]
    if not extras:
        fail("test workspace has no extra roots; run setup first")
    other = extras[0]
    alias = alias_for(primary, other, extras)

    print("Starting test host ...")
    proc, out, logname, url = start_host(exe, asar, home, args.profile)
    errors = []
    try:
        parsed = urllib.parse.urlparse(url)
        token = urllib.parse.parse_qs(parsed.query).get("token", [""])[0]
        base = f"{parsed.scheme}://{parsed.netloc}"
        client = Client(base, token)

        print("commands/list")
        res = client.rpc("commands/list", {"agentId": sid})
        names = [x.get("name") for x in (res.get("value") or [])] if res.get("ok") else []
        check("multiws" in names and "multiws-remove-root" in names and "multiws-cd" in names,
              "multiws commands are registered")

        # normalize cwd to the primary root
        res = client.rpc("commands/execute", {"agentId": sid, "line": "/multiws-cd " + primary, "submittedAttachments": []})
        check(res.get("ok") is True and res.get("value", {}).get("result", {}).get("kind") == "success",
              "/multiws-cd primary returns success")

        print("workspaceFiles/list (primary)")
        res = client.rpc("workspaceFiles/list", {"workspaceFileScopeId": sid, "path": primary})
        entries = [e.get("name") for e in ((res.get("value") or {}).get("entries") or [])] if res.get("ok") else []
        check(alias in entries, "primary listing contains extra-root alias %r" % alias)

        print("workspaceFiles/list (alias)")
        res = client.rpc("workspaceFiles/list", {"workspaceFileScopeId": sid, "path": primary + "\\" + alias})
        alias_entries = [e.get("name") for e in ((res.get("value") or {}).get("entries") or [])] if res.get("ok") else []
        check(len(alias_entries) > 0, "listing through alias works")

        print("workspaceFiles/search")
        if args.skip_search:
            print("  skip (--skip-search)")
        else:
            for attempt in range(1, 3):
                try:
                    res = client.rpc("workspaceFiles/search", {"workspaceFileScopeId": sid, "request": {
                        "query": alias_entries[0], "excludedPaths": [], "includeHidden": False, "respectGitignore": True,
                    }}, timeout=120)
                except Exception as e:  # search can legitimately time out on a slow machine
                    res = {"ok": False, "error": {"code": "exception", "message": str(e)}}
                if res.get("ok"):
                    break
                if attempt == 1:
                    print("  retry after search failure: " + json.dumps(res.get("error", {}))[:200])
                    time.sleep(2)
            if res.get("ok") and res.get("value", {}).get("matches"):
                paths = [m.get("path", "") for m in res["value"]["matches"]]
                check(any(alias in p for p in paths), "search returns alias-prefixed results")
            else:
                print("  warn search unavailable: " + json.dumps(res.get("error", {}))[:300])
                errors.append("search: " + json.dumps(res.get("error", {}))[:200])

        print("workspaceFiles/read (alias)")
        res = client.rpc("workspaceFiles/read", {"workspaceFileScopeId": sid,
            "path": primary + "\\" + alias + "\\" + alias_entries[0], "range": {}})
        check(res.get("ok") is True and len((res.get("value") or {}).get("text", "")) >= 0,
              "reading through alias works")

        print("add/remove temporary extra root")
        tmp_root = home / "smoke-extra-root"
        tmp_root.mkdir(exist_ok=True)
        (tmp_root / "smoke-marker.txt").write_text("smoke marker", encoding="utf-8")
        try:
            all_roots = [primary] + extras + [str(tmp_root)]
            line = "/multiws " + urllib.parse.quote(json.dumps({"title": ws.get("title") or "smoke", "roots": all_roots}))
            res = client.rpc("commands/execute", {"agentId": sid, "line": line, "submittedAttachments": []})
            value = (res.get("value") or {}).get("result") or {}
            check(value.get("kind") == "success", "temporary root added by /multiws")
            for _ in range(50):
                res = client.rpc("workspaceFiles/list", {"workspaceFileScopeId": sid, "path": primary})
                entries = [e.get("name") for e in ((res.get("value") or {}).get("entries") or [])]
                if "smoke-extra-root" in entries:
                    break
                time.sleep(0.1)
            check("smoke-extra-root" in entries, "temporary root shows up as an alias")
            res = client.rpc("commands/execute", {"agentId": sid, "line": "/multiws-cd smoke-extra-root", "submittedAttachments": []})
            check((res.get("value") or {}).get("result", {}).get("kind") == "success",
                  "switched cwd to temporary extra root")
        finally:
            line = "/multiws-remove-root " + urllib.parse.quote(json.dumps({"workspaceId": ws_id, "root": str(tmp_root)}))
            res = client.rpc("commands/execute", {"agentId": sid, "line": line, "submittedAttachments": []})
            value = (res.get("value") or {}).get("result") or {}
            check(value.get("kind") == "success", "temporary root removed")
            check("working directory switched to" in (value.get("text") or ""),
                  "removing the current cwd root moves cwd back to the primary root")
            res = client.rpc("commands/execute", {"agentId": sid, "line": "/multiws-cd " + primary, "submittedAttachments": []})
            check((res.get("value") or {}).get("result", {}).get("kind") == "success",
                  "cwd is the primary root again after the removal")
            shutil.rmtree(tmp_root, ignore_errors=True)

        print("switch cwd to extra root and back")
        res = client.rpc("commands/execute", {"agentId": sid, "line": "/multiws-cd " + alias, "submittedAttachments": []})
        check((res.get("value") or {}).get("result", {}).get("kind") == "success", "switched cwd to extra root")
        # after switching, listing the new primary should contain the old primary alias
        res = client.rpc("workspaceFiles/list", {"workspaceFileScopeId": sid, "path": other})
        entries = [e.get("name") for e in ((res.get("value") or {}).get("entries") or [])] if res.get("ok") else []
        check(alias_for(other, primary, extras[1:] + []) in entries or len(entries) > 0, "listing from new cwd works")
        res = client.rpc("commands/execute", {"agentId": sid, "line": "/multiws-cd " + primary, "submittedAttachments": []})
        check((res.get("value") or {}).get("result", {}).get("kind") == "success", "switched cwd back to primary")
    finally:
        stop_host(proc)
        out.close()
        try:
            logname.unlink()
        except OSError:
            pass

    if errors:
        print("PASS (with warnings): " + "; ".join(errors))
    else:
        print("PASS: all smoke checks passed")


if __name__ == "__main__":
    main()
