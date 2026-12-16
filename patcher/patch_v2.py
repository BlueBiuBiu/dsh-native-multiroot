"""v2: sandbox-policy includes workspace extra roots; Windows ACL grants them to processes."""
import os
import sys
from asar_tools import read_file, build_asar

IN = "app.patched.asar"
OUT = "app.patched2.asar"

SP = "dsh/node_modules/@deepseek-ai/dsh-sandbox-policy/lib/index.js"
SL = "dsh/node_modules/@deepseek-ai/dsh-sandbox-local/lib/index.js"


def rep(text, old, new, label):
    c = text.count(old)
    if c != 1:
        raise RuntimeError(f"{label}: expected 1 got {c}")
    return text.replace(old, new, 1)


def patch_policy(t):
    old = """\tresolve(request = {}) {
\t\tconst { session } = request;
\t\tconst registrations = session === void 0 ? void 0 : this.writableRootRegistrations.get(session);
\t\tconst additionalWritableRoots = registrations === void 0 ? this.additionalWritableRoots : resolveAdditionalWritableRoots([...this.additionalWritableRoots ?? [], ...registrations.values()]);
\t\treturn {
\t\t\tmode: request.mode ?? (session === void 0 ? void 0 : this.overrideOf(session)) ?? this.defaultMode,
\t\t\tworkspaceRoot: this.sessionWorkspaceRoot(session),
\t\t\t...additionalWritableRoots === void 0 ? {} : { additionalWritableRoots },
\t\t\t...session === void 0 ? {} : { sessionId: session.id }
\t\t};
\t}
"""
    new = """\tresolve(request = {}) {
\t\tconst { session } = request;
\t\tconst registrations = session === void 0 ? void 0 : this.writableRootRegistrations.get(session);
\t\tlet additionalWritableRoots = registrations === void 0 ? this.additionalWritableRoots : resolveAdditionalWritableRoots([...this.additionalWritableRoots ?? [], ...registrations.values()]);
\t\tconst workspaceRoot = this.sessionWorkspaceRoot(session);
\t\tif (session !== void 0) {
\t\t\tconst registry = this.ctx.get("workspaceRegistry");
\t\t\tconst norm = (p) => String(p).replace(/\\\\/g, "/").replace(/\\/+$/, "").toLowerCase();
\t\t\tconst workspace = registry === void 0 ? void 0 : registry.list().find((w) => (Array.isArray(w.roots) ? w.roots : [w.path]).some((r) => norm(r) === norm(workspaceRoot)));
\t\t\tif (workspace !== void 0) {
\t\t\t\tconst roots = Array.isArray(workspace.roots) ? workspace.roots : [workspace.path];
\t\t\t\tconst extras = roots.filter((r) => norm(r) !== norm(workspaceRoot));
\t\t\t\tif (extras.length > 0) additionalWritableRoots = resolveAdditionalWritableRoots([...(additionalWritableRoots ?? []), ...extras]);
\t\t\t}
\t\t}
\t\treturn {
\t\t\tmode: request.mode ?? (session === void 0 ? void 0 : this.overrideOf(session)) ?? this.defaultMode,
\t\t\tworkspaceRoot,
\t\t\t...additionalWritableRoots === void 0 ? {} : { additionalWritableRoots },
\t\t\t...session === void 0 ? {} : { sessionId: session.id }
\t\t};
\t}
"""
    return rep(t, old, new, "sandbox-policy resolve")


def patch_local(t):
    old = "\t\tconst temp = this.materializeAclGrant(sessionId, policy.workspaceRoot);"
    new = "\t\tconst temp = this.materializeAclGrant(sessionId, policy.workspaceRoot, policy.additionalWritableRoots);"
    t = rep(t, old, new, "call materializeAclGrant")

    old = "\tmaterializeAclGrant(sessionId, workspaceRoot) {"
    new = "\tmaterializeAclGrant(sessionId, workspaceRoot, additionalRoots) {"
    t = rep(t, old, new, "materializeAclGrant signature")

    old = """\t\t\tthis.workspaceGrants.set(workspaceRoot, grant);
\t\t}
\t\tconst key = JSON.stringify([String(sessionId), workspaceRoot]);"""
    new = """\t\t\tthis.workspaceGrants.set(workspaceRoot, grant);
\t\t}
\t\tif (Array.isArray(additionalRoots)) {
\t\t\tconst extraGrant = this.workspaceGrants.get(workspaceRoot);
\t\t\tfor (const extraRoot of additionalRoots) {
\t\t\t\tif (typeof extraRoot !== "string" || extraRoot === workspaceRoot) continue;
\t\t\t\ttry {
\t\t\t\t\textraGrant.add(extraRoot, true);
\t\t\t\t} catch (error) {
\t\t\t\t\tthrow aclPreparationFailure("workspace extra root grant", error);
\t\t\t\t}
\t\t\t}
\t\t}
\t\tconst key = JSON.stringify([String(sessionId), workspaceRoot]);"""
    t = rep(t, old, new, "extra root ACL grant")
    return t


def main():
    sp_text = read_file(IN, SP).decode("utf-8")
    sl_text = read_file(IN, SL).decode("utf-8")
    sp_new = patch_policy(sp_text)
    sl_new = patch_local(sl_text)
    build_asar(IN, OUT, {SP: sp_new.encode("utf-8"), SL: sl_new.encode("utf-8")})
    print("patched ->", OUT)


if __name__ == "__main__":
    main()
