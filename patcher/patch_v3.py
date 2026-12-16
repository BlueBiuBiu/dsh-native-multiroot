"""v3: add optional roots to typert WorkspaceView zod schemas (client + host)."""
import sys
from asar_tools import read_file, build_asar

IN = "app.patched2.asar"
OUT = "app.patched3.asar"
BASE = "dsh/node_modules/@deepseek-ai/dsh-api-workspace-controller/lib/"
FILES = [BASE + "typert.remote-client.js", BASE + "typert.host.js"]

SESS = "'sessionIds': z.array(z.string()).readonly().describe('Sessions accounted to this Workspace in manual order.'),"
NEW = "'roots': z.array(z.string()).readonly().optional(),\n  " + SESS


def main():
    replacements = {}
    for rel in FILES:
        text = read_file(IN, rel).decode("utf-8")
        c = text.count(SESS)
        if c != 7:
            raise RuntimeError(f"{rel}: expected 7 sessionIds schema lines, got {c}")
        text = text.replace(SESS, NEW)
        replacements[rel] = text.encode("utf-8")
        print(rel, "patched", c, "schemas")
    build_asar(IN, OUT, replacements)
    print("patched ->", OUT)


if __name__ == "__main__":
    main()
