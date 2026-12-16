"""v4: workspaceFiles multi-root — scope.roots, list/changes accept extra roots, search covers all roots."""
import re
import sys

from asar_tools import read_file, build_asar

IN = "app.patched3.asar"
OUT = "app.patched4.asar"
REL = "dsh/node_modules/@deepseek-ai/dsh-api-workspace-files/lib/index.js"


def main():
    text = read_file(IN, REL).decode("utf-8")

    # --- helper: roots for a workspace root ---------------------------------
    helper = '''/** All root folders of the native multi-root workspace owning `workspaceRoot`. */
function workspaceRootsOf(ctx, workspaceRoot) {
	try {
		const registry = ctx.get("workspaceRegistry");
		const workspaces = typeof registry?.list === "function" ? registry.list() : [];
		const norm = (p) => String(p).replace(/\\\\/g, "/").replace(/\\/+$/, "").toLowerCase();
		const want = norm(workspaceRoot);
		for (const w of workspaces) {
			const roots = Array.isArray(w.roots) ? w.roots : void 0;
			if (roots === void 0 || roots.length === 0) continue;
			if (!roots.some((r) => norm(r) === want)) continue;
			return [workspaceRoot, ...roots.filter((r) => norm(r) !== want)];
		}
	} catch {}
	return [workspaceRoot];
}
async function workspaceFileScopeOf(ctx, sessionId, signal) {
	const live = ctx.get("sessions")?.get(sessionId);'''
    old = 'async function workspaceFileScopeOf(ctx, sessionId, signal) {\n\tconst live = ctx.get("sessions")?.get(sessionId);'
    assert text.count(old) == 1
    text = text.replace(old, helper, 1)

    old = '''\tif (live !== void 0) return {
\t\tsessionId,
\t\tworkspaceRoot: ctx.sandboxPolicy.resolve({ session: live }).workspaceRoot
\t};'''
    new = '''\tif (live !== void 0) {
\t\tconst workspaceRoot = ctx.sandboxPolicy.resolve({ session: live }).workspaceRoot;
\t\treturn {
\t\t\tsessionId,
\t\t\tworkspaceRoot,
\t\t\troots: workspaceRootsOf(ctx, workspaceRoot)
\t\t};
\t}'''
    assert text.count(old) == 1
    text = text.replace(old, new, 1)

    old = '''\treturn {
\t\tsessionId,
\t\tworkspaceRoot: ctx.get("sessionProjections")?.getProjectionsFromCache(stored.header, ["workingDirectory"])?.values.workingDirectory ?? stored.header.cwd ?? ctx.sandboxPolicy.workspaceRoot
\t};
}'''
    new = '''\tconst workspaceRoot = ctx.get("sessionProjections")?.getProjectionsFromCache(stored.header, ["workingDirectory"])?.values.workingDirectory ?? stored.header.cwd ?? ctx.sandboxPolicy.workspaceRoot;
\treturn {
\t\tsessionId,
\t\tworkspaceRoot,
\t\troots: workspaceRootsOf(ctx, workspaceRoot)
\t};
}'''
    assert text.count(old) == 1
    text = text.replace(old, new, 1)

    # --- helpers: alias extra roots as virtual child directories of the primary
    helper2 = r'''/** Alias directories that surface the workspace's additional roots under its primary root. */
async function multiRootAliases(ctx, workspaceFileScope, signal) {
	const roots = Array.isArray(workspaceFileScope.roots) ? workspaceFileScope.roots : [];
	if (roots.length <= 1) return [];
	const canonical = (p) => String(p).replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
	const primary = canonical(workspaceFileScope.workspaceRoot);
	const extras = roots.filter((r) => canonical(r) !== primary);
	if (extras.length === 0) return [];
	const used = new Set();
	try {
		const primaryTarget = await ctx.fs.resolve(workspaceFileScope.workspaceRoot, { signal });
		for (const child of await ctx.fs.listDir(primaryTarget, signal)) used.add(child.name.toLowerCase());
	} catch {}
	const aliases = [];
	for (const root of extras) {
		const clean = String(root).replace(/[\\/]+$/, "");
		const base = clean.slice(Math.max(clean.lastIndexOf("/"), clean.lastIndexOf("\\")) + 1) || "root";
		let alias = base;
		let n = 2;
		while (used.has(alias.toLowerCase())) alias = `${base} (${n++})`;
		used.add(alias.toLowerCase());
		aliases.push({ alias, root });
	}
	return aliases;
}
/** Translate a virtual root-alias path (e.g. <primary>/backend/x) to the real path under its extra root. */
async function physicalWorkspacePath(ctx, workspaceFileScope, path, signal) {
	const roots = Array.isArray(workspaceFileScope.roots) ? workspaceFileScope.roots : [];
	if (roots.length <= 1) return { path, root: workspaceFileScope.workspaceRoot };
	const aliases = await multiRootAliases(ctx, workspaceFileScope, signal);
	const clean = (p) => String(p).replace(/\\/g, "/").replace(/\/+$/, "");
	const input = clean(path);
	const primary = clean(workspaceFileScope.workspaceRoot);
	const primaryLower = primary.toLowerCase();
	let relative = null;
	if (input.toLowerCase().startsWith(primaryLower + "/")) relative = input.slice(primary.length + 1);
	else if (!input.startsWith("/") && !/^[A-Za-z]:/.test(input)) relative = input;
	if (relative === null) return { path, root: workspaceFileScope.workspaceRoot };
	for (const entry of aliases) {
		if (relative === entry.alias || relative.startsWith(entry.alias + "/")) {
			const rest = relative === entry.alias ? "" : relative.slice(entry.alias.length + 1);
			return { path: rest.length > 0 ? clean(entry.root) + "/" + rest : entry.root, root: entry.root };
		}
	}
	return { path, root: workspaceFileScope.workspaceRoot };
}
'''
    marker = 'async function workspaceFileScopeOf(ctx, sessionId, signal) {'
    assert text.count(marker) == 1
    text = text.replace(marker, helper2 + marker, 1)

    # --- list: accept paths inside any root ---------------------------------
    old = '\t\t\tconst { target, workspacePath } = await this.confine(root, workspaceRoot, path, signal);'
    new = '''\t\t\tconst candidateRoots = Array.isArray(workspaceFileScope.roots) && workspaceFileScope.roots.length > 0 ? workspaceFileScope.roots : [workspaceRoot];
\t\t\tlet confined;
\t\t\tlet confineFailure;
\t\t\tfor (const candidateRoot of candidateRoots) {
\t\t\t\ttry {
\t\t\t\t\tconst resolvedCandidateRoot = await this.ctx.fs.resolve(candidateRoot, { signal });
\t\t\t\t\tconfined = await this.confine(resolvedCandidateRoot, candidateRoot, path, signal);
\t\t\t\t\tbreak;
\t\t\t\t} catch (error) {
\t\t\t\t\tconfineFailure = error;
\t\t\t\t}
\t\t\t}
\t\t\tif (confined === void 0) throw confineFailure;
\t\t\tconst { target, workspacePath } = confined;'''
    assert text.count(old) == 1
    text = text.replace(old, new, 1)

    # map a virtual alias path at the start of list()
    old = '\t\tasync list(workspaceFileScope, path, signal) {'
    new = old + '\n\t\t\tpath = (await physicalWorkspacePath(this.ctx, workspaceFileScope, path, signal)).path;'
    assert text.count(old) == 1
    text = text.replace(old, new, 1)

    # append virtual alias directories to the primary root listing
    old = '''\t\t\tconst children = await this.ctx.fs.listDir(target, signal);
\t\t\treturn {
\t\t\t\tpath: workspacePath,
\t\t\t\tentries: children.slice(0, this.config.maxEntries).map(directoryEntry),
\t\t\t\ttruncated: children.length > this.config.maxEntries
\t\t\t};'''
    new = '''\t\t\tconst children = await this.ctx.fs.listDir(target, signal);
\t\t\tlet entries = children;
\t\t\tif (workspacePath === "" && this.ctx.fs.processPath(target).toLowerCase() === this.ctx.fs.processPath(root).toLowerCase()) {
\t\t\t\tconst aliases = await multiRootAliases(this.ctx, workspaceFileScope, signal);
\t\t\t\tif (aliases.length > 0) entries = [...aliases.map((a) => ({ name: a.alias, type: "directory" })), ...children];
\t\t\t}
\t\t\treturn {
\t\t\t\tpath: workspacePath,
\t\t\t\tentries: entries.slice(0, this.config.maxEntries).map(directoryEntry),
\t\t\t\ttruncated: entries.length > this.config.maxEntries
\t\t\t};'''
    assert text.count(old) == 1
    text = text.replace(old, new, 1)

    # map alias path in locateFile() so read/stat/readBytes resolve to the extra root
    old = '\t\tasync locateFile(workspaceFileScope, path, signal) {\n\t\t\tconst { workspaceRoot, entry } = await this.inspect(workspaceFileScope, path, signal);'
    new = '\t\tasync locateFile(workspaceFileScope, path, signal) {\n\t\t\tpath = (await physicalWorkspacePath(this.ctx, workspaceFileScope, path, signal)).path;\n\t\t\tconst { workspaceRoot, entry } = await this.inspect(workspaceFileScope, path, signal);'
    assert text.count(old) == 1
    text = text.replace(old, new, 1)

    # --- search: iterate all roots ------------------------------------------
    pat = re.compile(r"\t\tasync search\(workspaceFileScope, request, signal\) \{.*?\n\t\t\}", re.S)
    m = pat.search(text)
    assert m is not None
    new_search = '''\t\tasync search(workspaceFileScope, request, signal) {
\t\t\tconst query = request.query.trim();
\t\t\tif (query.length === 0) throw new RemoteError("gateway/bad-request", "query must not be blank", {});
\t\t\tsignal.throwIfAborted();
\t\t\tconst { workspaceRoot } = workspaceFileScope;
\t\t\tconst roots = Array.isArray(workspaceFileScope.roots) && workspaceFileScope.roots.length > 0 ? workspaceFileScope.roots : [workspaceRoot];
\t\t\tconst primaryRoot = await this.ctx.fs.resolve(workspaceRoot, { signal });
\t\t\tconst primaryInfo = await this.ctx.fs.stat(primaryRoot, signal);
\t\t\tif (primaryInfo === void 0) throw new RemoteError("workspace-file/not-found", `no entry at "${workspaceRoot}"`, { path: workspaceRoot });
\t\t\tif (primaryInfo.type !== "directory") throw new RemoteError("workspace-file/not-directory", `"${workspaceRoot}" is a ${primaryInfo.type}`, {
\t\t\t\tpath: workspaceRoot,
\t\t\t\tkind: primaryInfo.type
\t\t\t});
\t\t\tconst subprocess = this.ctx.get("subprocess");
\t\t\tif (subprocess === void 0) throw new RemoteError("workspace-file/search-failed", "Workspace file search requires a subprocess provider", {});
\t\t\tconst primaryCwd = this.ctx.fs.processPath(primaryRoot);
\t\t\tconst matches = [];
\t\t\tlet truncated = false;
\t\t\tlet incomplete = false;
\t\t\tfor (const candidate of roots) {
\t\t\t\tsignal.throwIfAborted();
\t\t\t\tconst isPrimary = candidate === workspaceRoot;
\t\t\t\tconst root = isPrimary ? primaryRoot : await this.ctx.fs.resolve(candidate, { signal });
\t\t\t\tconst info = isPrimary ? primaryInfo : await this.ctx.fs.stat(root, signal);
\t\t\t\tif (info === void 0 || info.type !== "directory") continue;
\t\t\t\tconst cwd = this.ctx.fs.processPath(root);
\t\t\t\tconst result = await searchWorkspace(subprocess, {
\t\t\t\t\tcwd,
\t\t\t\t\tquery,
\t\t\t\t\texcludedPaths: request.excludedPaths,
\t\t\t\t\tincludeHidden: request.includeHidden,
\t\t\t\t\trespectGitignore: request.respectGitignore,
\t\t\t\t\t...this.config.search
\t\t\t\t}, signal);
\t\t\t\tconst prefix = isPrimary ? "" : (primaryCwd.startsWith("/") ? posix : win32).relative(primaryCwd, cwd).replace(/\\\\/g, "/");
\t\t\t\tfor (const match of result.matches) matches.push({
\t\t\t\t\tpath: prefix.length > 0 ? prefix + "/" + match.path : match.path,
\t\t\t\t\ttype: match.type
\t\t\t\t});
\t\t\t\ttruncated = truncated || result.truncated;
\t\t\t\tincomplete = incomplete || result.incomplete;
\t\t\t}
\t\t\tmatches.sort((a, b) => a.path.split("/").length - b.path.split("/").length || (a.path < b.path ? -1 : 1));
\t\t\tconst limit = this.config.search.maxResults;
\t\t\tif (matches.length > limit) truncated = true;
\t\t\treturn {
\t\t\t\tmatches: matches.slice(0, limit),
\t\t\t\ttruncated,
\t\t\t\tincomplete
\t\t\t};
\t\t}'''
    search_lines = []
    for line in new_search.split("\n"):
        if "const prefix = isPrimary" in line:
            search_lines.append('\t\t\t\tconst relativeCandidate = (primaryCwd.startsWith("/") ? posix : win32).relative(primaryCwd, cwd);')
            search_lines.append('\t\t\t\tconst aliasFor = await multiRootAliases(this.ctx, workspaceFileScope, signal);')
            search_lines.append('\t\t\t\tconst aliasMatch = aliasFor.find((a) => a.root === candidate);')
            search_lines.append('\t\t\t\tconst prefix = isPrimary ? "" : aliasMatch === void 0 ? relativeCandidate.split("\\\\").join("/") : aliasMatch.alias;')
        else:
            search_lines.append(line)
    new_search = "\n".join(search_lines)
    text = text[:m.start()] + new_search + text[m.end():]

    # --- changes: map virtual aliases, then follow the right root ------------
    pat = re.compile(r"\t\tchanges\(workspaceFileScope, path, signal\) \{.*?\n\t\t\}", re.S)
    m = pat.search(text)
    assert m is not None
    new_changes = '''\t\tchanges(workspaceFileScope, path, signal) {
\t\t\tconst self = this;
\t\t\treturn (async function* () {
\t\t\t\tconst mapped = await physicalWorkspacePath(self.ctx, workspaceFileScope, path, signal);
\t\t\t\tyield* self.feed.follow(mapped.root, mapped.path, signal);
\t\t\t})();
\t\t}'''
    text = text[:m.start()] + new_changes + text[m.end():]

    build_asar(IN, OUT, {REL: text.encode("utf-8")})
    print("patched ->", OUT)


if __name__ == "__main__":
    main()
