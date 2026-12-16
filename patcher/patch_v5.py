"""v5: make multi-root alias names disambiguate by parent folder when basenames collide."""
import sys

from asar_tools import read_file, build_asar

IN = "app.patched4.asar"
OUT = "app.patched5.asar"
REL = "dsh/node_modules/@deepseek-ai/dsh-api-workspace-files/lib/index.js"

START = "\tconst aliases = [];\n\tfor (const root of extras) {\n"
END = "\treturn aliases;\n}\n/** Translate a virtual root-alias path"


def main():
    text = read_file(IN, REL).decode("utf-8")
    assert text.count(START) == 1
    i = text.index(START)
    j = text.index(END, i)
    new_block = '''\tconst baseOf = (p) => String(p).replace(/[\\\\/]+$/, "").split(/[\\\\/]/).pop() || "root";
\tconst counts = new Map();
\tfor (const r of roots) {
\t\tconst k = baseOf(r).toLowerCase();
\t\tcounts.set(k, (counts.get(k) ?? 0) + 1);
\t}
\tused.add(baseOf(workspaceFileScope.workspaceRoot).toLowerCase());
\tconst aliases = [];
\tfor (const root of extras) {
\t\tconst clean = String(root).replace(/[\\\\/]+$/, "");
\t\tconst parts = clean.split(/[\\\\/]/);
\t\tconst base = parts[parts.length - 1] || "root";
\t\tconst parentName = parts.length >= 2 ? parts[parts.length - 2] : "";
\t\tlet alias = base;
\t\tif ((counts.get(base.toLowerCase()) ?? 0) > 1 && parentName) alias = `${base} (${parentName})`;
\t\tif (used.has(alias.toLowerCase()) && parentName) alias = `${base} (${parentName})`;
\t\tlet n = 2;
\t\tconst prefixed = alias;
\t\twhile (used.has(alias.toLowerCase())) alias = `${prefixed} ${n++}`;
\t\tused.add(alias.toLowerCase());
\t\taliases.push({ alias, root });
\t}
'''
    text = text[:i] + new_block + text[j:]
    build_asar(IN, OUT, {REL: text.encode("utf-8")})
    print("patched ->", OUT)


if __name__ == "__main__":
    main()
