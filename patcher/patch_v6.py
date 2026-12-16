"""v6: search all workspace roots in parallel (Promise.all) instead of a sequential loop."""
import sys
sys.path.insert(0, r"C:\deepseek\dsh-plugins\_dsh-native-patch")
from asar_tools import read_file, build_asar

IN = r"C:\deepseek\dsh-plugins\_dsh-native-patch\app.patched5.asar"
OUT = r"C:\deepseek\dsh-plugins\_dsh-native-patch\app.patched6.asar"
REL = "dsh/node_modules/@deepseek-ai/dsh-api-workspace-files/lib/index.js"

START = "\t\t\tconst matches = [];\n\t\t\tlet truncated = false;\n\t\t\tlet incomplete = false;\n"
END = "\t\t\tmatches.sort((a, b) => a.path.split(\"/\").length"


def main():
    text = read_file(IN, REL).decode("utf-8")
    assert text.count(START) == 1
    i = text.index(START)
    j = text.index(END, i)
    new_block = '''\t\t\tconst aliases = await multiRootAliases(this.ctx, workspaceFileScope, signal);
\t\t\tconst parts = await Promise.all(roots.map(async (candidate) => {
\t\t\t\tsignal.throwIfAborted();
\t\t\t\tconst isPrimary = candidate === workspaceRoot;
\t\t\t\tconst root = isPrimary ? primaryRoot : await this.ctx.fs.resolve(candidate, { signal });
\t\t\t\tconst info = isPrimary ? primaryInfo : await this.ctx.fs.stat(root, signal);
\t\t\t\tif (info === void 0 || info.type !== "directory") return { matches: [], truncated: false, incomplete: false };
\t\t\t\tconst cwd = this.ctx.fs.processPath(root);
\t\t\t\tconst result = await searchWorkspace(subprocess, {
\t\t\t\t\tcwd,
\t\t\t\t\tquery,
\t\t\t\t\texcludedPaths: request.excludedPaths,
\t\t\t\t\tincludeHidden: request.includeHidden,
\t\t\t\t\trespectGitignore: request.respectGitignore,
\t\t\t\t\t...this.config.search
\t\t\t\t}, signal);
\t\t\t\tconst relativeCandidate = (primaryCwd.startsWith("/") ? posix : win32).relative(primaryCwd, cwd);
\t\t\t\tconst aliasMatch = aliases.find((a) => a.root === candidate);
\t\t\t\tconst prefix = isPrimary ? "" : aliasMatch === void 0 ? relativeCandidate.split("\\\\").join("/") : aliasMatch.alias;
\t\t\t\treturn {
\t\t\t\t\tmatches: result.matches.map((match) => ({
\t\t\t\t\t\tpath: prefix.length > 0 ? prefix + "/" + match.path : match.path,
\t\t\t\t\t\ttype: match.type
\t\t\t\t\t})),
\t\t\t\t\ttruncated: result.truncated,
\t\t\t\t\tincomplete: result.incomplete
\t\t\t\t};
\t\t\t}));
\t\t\tconst matches = [];
\t\t\tlet truncated = false;
\t\t\tlet incomplete = false;
\t\t\tfor (const part of parts) {
\t\t\t\tfor (const match of part.matches) matches.push(match);
\t\t\t\ttruncated = truncated || part.truncated;
\t\t\t\tincomplete = incomplete || part.incomplete;
\t\t\t}
'''
    text = text[:i] + new_block + text[j:]
    build_asar(IN, OUT, {REL: text.encode("utf-8")})
    print("patched ->", OUT)


if __name__ == "__main__":
    main()
