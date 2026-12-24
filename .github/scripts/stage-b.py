#!/usr/bin/env python3
"""Stage B, run once: move files so no two folders in src/services import each
other, repoint every import, and add the rule that keeps it that way."""
import os
import re
import subprocess

S = "src/services/"
MOVES = {
    # typed amounts and dates are used by everything, so they sit at the bottom
    "data/validation": "money",
    "data/validation.test": "money",
    # building files is the job of exports
    "cash/cashFileExports": "exports",
    "cash/cashDocuments": "exports",
    "cash/cashDocuments.test": "exports",
    "cash/eventReport": "exports",
    "cash/eventReport.test": "exports",
    "pending/pendingReport": "exports",
    "pending/pendingReceipt": "exports",
    # phone reminders need pending, planner and the sign-in, so they sit on top
    "pending/paymentReminders": "reminders",
    "pending/paymentReminders.cancel.test": "reminders",
    # saving and backing up use the cloud; the cloud uses data
    "data/storage": "saving",
    "data/storage.test": "saving",
    "data/storage.cloud.test": "saving",
    "data/storage.fallback.test": "saving",
    "data/storage.save.test": "saving",
    "data/backup": "saving",
    "data/backup.test": "saving",
    "data/backupReminder": "saving",
    "data/rescue": "saving",
}

RULE = r'''
// A folder in services may use another, but never in a circle: then neither can be
// read, tested or changed on its own. Lazy and type imports count.
function folderLoops(files: Record<string, string>): string[] {
  const uses: Record<string, Record<string, string>> = {};
  const folder = (path: string) => /^\.\/services\/([^/]+)\//.exec(path)?.[1];

  for (const path of Object.keys(files)) {
    const from = folder(path);
    if (!from) continue;
    for (const { fileName } of ts.preProcessFile(files[path]).importedFiles) {
      if (!fileName.startsWith(".")) continue;
      const target = resolve(path, fileName, files);
      const to = target && folder(target);
      if (to && to !== from) (uses[from] ??= {})[to] = `${path} > ${target}`;
    }
  }

  const reaches = (from: string, goal: string, seen: Set<string>): boolean =>
    Object.keys(uses[from] ?? {}).some(
      next =>
        next === goal ||
        (!seen.has(next) && reaches(next, goal, seen.add(next)))
    );

  return Object.entries(uses).flatMap(([from, targets]) =>
    Object.entries(targets)
      .filter(([to]) => reaches(to, from, new Set([to])))
      .map(([, example]) => example)
  );
}

describe("service folders", () => {
  it("finds a circle through three folders", () => {
    const files = {
      "./services/a/a.ts": 'import "../b/b";',
      "./services/b/b.ts": 'import type { C } from "../c/c";',
      "./services/c/c.ts": 'const a = () => import("../a/a");'
    };
    expect(folderLoops(files)).toHaveLength(3);
    expect(folderLoops({ ...files, "./services/c/c.ts": "" })).toEqual([]);
  });

  it("never import each other in a circle", () => {
    expect(folderLoops(sources)).toEqual([]);
  });
});
'''


def walk(top):
    for folder, _, names in os.walk(top):
        for name in names:
            yield os.path.join(folder, name).replace(os.sep, "/")


def read(path):
    with open(path, encoding="utf-8") as handle:
        return handle.read()


def write(path, text):
    with open(path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(text)


def main():
    moved = {}
    for old, folder in MOVES.items():
        ext = ".tsx" if os.path.exists(S + old + ".tsx") else ".ts"
        source = S + old + ext
        target = S + folder + "/" + old.split("/")[1] + ext
        if not os.path.exists(source) or os.path.exists(target):
            raise SystemExit(f"Stopped, nothing changed: check {source} and {target}")
        moved[source] = target

    before = {path: read(path) for path in walk("src") if re.search(r"\.tsx?$", path)}
    changed = []

    for path, text in before.items():
        new_path = moved.get(path, path)

        def repoint(match):
            spec = match.group(1)
            base = os.path.normpath(os.path.join(os.path.dirname(path), spec))
            base = base.replace(os.sep, "/")
            for end in (".ts", ".tsx"):
                found = base + end
                if found in before:
                    if path not in moved and found not in moved:
                        break
                    rel = os.path.relpath(
                        moved.get(found, found)[: -len(end)], os.path.dirname(new_path)
                    ).replace(os.sep, "/")
                    return f'"{rel if rel.startswith(".") else "./" + rel}"'
            return match.group(0)

        result = re.sub(r'"(\.{1,2}/[^"\n]*)"', repoint, text)
        if new_path != path:
            os.makedirs(os.path.dirname(new_path), exist_ok=True)
            os.remove(path)
        if new_path != path or result != text:
            write(new_path, result)
            changed.append(new_path)

    write("vite.config.ts", read("vite.config.ts").replace(
        S + "data/storage.ts", S + "saving/storage.ts"))

    test = "src/architecture.test.ts"
    write(test, read(test) + RULE)

    doc = "ARCHITECTURE.md"
    text = read(doc).replace(
        "- `services/data`: saving, merging, backup, restore and record checks.",
        "- `services/saving`: saving on the phone and cloud, backup files and reminders.\n"
        "- `services/data`: the ledger's shape, merging, restore and record checks.\n"
        "- `services/reminders`: phone notifications for payments and planner entries.",
    ).replace(
        "## Folders in components",
        "Folders may use each other in one direction only, never in a circle\n"
        "(`src/architecture.test.ts`).\n\n## Folders in components",
    )
    text = text.replace("pending payments and their reminders.", "pending payments.")
    text = text.replace("totals and formatting.", "totals, date checks and formatting.")
    write(doc, text)

    subprocess.run(
        ["npx", "prettier", "--write", *changed, test, doc, "vite.config.ts"], check=True
    )
    print(f"Moved {len(moved)} files, updated {len(changed)} source files.")


if __name__ == "__main__":
    main()
