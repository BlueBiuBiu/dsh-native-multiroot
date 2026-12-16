"""Apply native multi-root v1 data-model patches to a copy of app.asar."""
import sys
from asar_tools import read_asar_header, build_asar, walk_files

ORIG = "app.asar.orig"


def replace_exact(text, old, new, label):
    count = text.count(old)
    if count != 1:
        raise RuntimeError(f"{label}: expected exactly 1 occurrence, got {count}")
    return text.replace(old, new, 1)


def patch_workspace(text):
    # 1) entity: roots getter after path getter
    old = "\tget path() {\n\t\treturn this.record.path;\n\t}\n"
    new = old + "\tget roots() {\n\t\treturn [this.record.path, ...(Array.isArray(this.record.roots) ? this.record.roots : [])];\n\t}\n"
    text = replace_exact(text, old, new, "workspace roots getter")

    # 2) entity: addRoot/removeRoot after setTitle
    old = """\tasync setTitle(title) {
\t\tawait this.mutate((record) => ({
\t\t\t...record,
\t\t\ttitle
\t\t}));
\t}
"""
    new = old + """\tasync addRoot(rootPath) {
\t\tconst canonical = await realpathNormalize(rootPath);
\t\tif (!(await stat(canonical)).isDirectory()) throw new Error(`cannot add workspace root '${canonical}': path is not a directory`);
\t\tif (canonical === this.record.path) return;
\t\tif ((this.record.roots ?? []).includes(canonical)) return;
\t\tawait this.mutate((record) => ({
\t\t\t...record,
\t\t\troots: [...(record.roots ?? []), canonical]
\t\t}));
\t}
\tasync removeRoot(rootPath) {
\t\tconst canonical = await realpathNormalize(rootPath).catch(() => rootPath);
\t\tif (canonical === this.record.path || rootPath === this.record.path) throw new Error(`cannot remove the primary workspace root '${this.record.path}'`);
\t\tconst current = this.record.roots ?? [];
\t\tconst next = current.filter((r) => r !== canonical && r !== rootPath);
\t\tif (next.length === current.length) return;
\t\tawait this.mutate((record) => ({
\t\t\t...record,
\t\t\troots: next
\t\t}));
\t}
"""
    text = replace_exact(text, old, new, "workspace addRoot/removeRoot")

    # 3) record schema: roots with default [] (old records parse unchanged)
    old = "const workspaceRecord = z$1.object({\n\tpath: z$1.string(),\n\ttitle: z$1.string(),"
    new = "const workspaceRecord = z$1.object({\n\tpath: z$1.string(),\n\troots: z$1.array(z$1.string()).default([]),\n\ttitle: z$1.string(),"
    text = replace_exact(text, old, new, "workspaceRecord schema")

    # 4) new records carry roots: []
    old = "\t\tconst record = {\n\t\t\tpath: canonical,\n\t\t\ttitle: workspaceName,\n\t\t\tsessionIds: [],"
    new = "\t\tconst record = {\n\t\t\tpath: canonical,\n\t\t\troots: [],\n\t\t\ttitle: workspaceName,\n\t\t\tsessionIds: [],"
    text = replace_exact(text, old, new, "createCanonical record")

    # 5) registry resolveByPath matches any root + addRoot/removeRoot remote-independent methods
    old = """\tasync resolveByPath(path) {
\t\tconst canonical = await realpathNormalize(path);
\t\tfor (const entity of this.entities.values()) if (entity.path === canonical) return entity;
\t}
"""
    new = """\tasync resolveByPath(path) {
\t\tconst canonical = await realpathNormalize(path);
\t\tfor (const entity of this.entities.values()) if (entity.path === canonical || entity.roots.includes(canonical)) return entity;
\t}
\tasync addRoot(id, rootPath) {
\t\treturn await this.enqueueOperation(async () => {
\t\t\tconst entity = this.entities.get(id);
\t\t\tif (entity === void 0) throw new Error(`workspace '${id}' was not found`);
\t\t\tawait entity.addRoot(rootPath);
\t\t\treturn entity;
\t\t});
\t}
\tasync removeRoot(id, rootPath) {
\t\treturn await this.enqueueOperation(async () => {
\t\t\tconst entity = this.entities.get(id);
\t\t\tif (entity === void 0) throw new Error(`workspace '${id}' was not found`);
\t\t\tawait entity.removeRoot(rootPath);
\t\t\treturn entity;
\t\t});
\t}
"""
    text = replace_exact(text, old, new, "resolveByPath + addRoot/removeRoot")
    return text


def patch_controller(text):
    old = """\treturn {
\t\tworkspaceId: workspace.id,
\t\tpath: workspace.path,
\t\ttitle: workspace.title,
"""
    new = """\treturn {
\t\tworkspaceId: workspace.id,
\t\tpath: workspace.path,
\t\troots: [...workspace.roots],
\t\ttitle: workspace.title,
"""
    text = replace_exact(text, old, new, "workspaceView roots")

    old = """\treturn {
\t\tworkspaceId: brandString(workspaceId),
\t\tpath: record.path,
\t\ttitle: record.title,
"""
    new = """\treturn {
\t\tworkspaceId: brandString(workspaceId),
\t\tpath: record.path,
\t\troots: [record.path, ...(record.roots ?? [])],
\t\ttitle: record.title,
"""
    text = replace_exact(text, old, new, "changedWorkspaceView roots")
    return text


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "app.patched.asar"
    ws = "dsh/node_modules/@deepseek-ai/dsh-workspace/lib/index.js"
    ctl = "dsh/node_modules/@deepseek-ai/dsh-api-workspace-controller/lib/index.js"
    from asar_tools import read_file
    ws_text = read_file(ORIG, ws).decode("utf-8")
    ctl_text = read_file(ORIG, ctl).decode("utf-8")
    ws_new = patch_workspace(ws_text)
    ctl_new = patch_controller(ctl_text)
    build_asar(ORIG, out, {
        ws: ws_new.encode("utf-8"),
        ctl: ctl_new.encode("utf-8"),
    })
    print("patched ->", out)


if __name__ == "__main__":
    main()
