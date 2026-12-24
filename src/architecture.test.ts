// Rules about how the files depend on each other. See ARCHITECTURE.md.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// Read from disk, not through Vite: importing the files would skew coverage numbers.
const sources = Object.fromEntries(
  readdirSync("src", { recursive: true, encoding: "utf8" })
    .map(name => name.replaceAll("\\", "/"))
    .filter(name => /\.tsx?$/.test(name) && !/\.(test\.tsx?|d\.ts)$/.test(name))
    .map(name => [`./${name}`, readFileSync(`src/${name}`, "utf8")])
);

/** The file a relative import points at, as a key of `files`. */
function resolve(from: string, to: string, files: Record<string, string>) {
  const parts = from.split("/").slice(0, -1);
  for (const part of to.split("/")) {
    if (part === "..") parts.pop();
    else if (part !== ".") parts.push(part);
  }
  const base = parts.join("/");
  return ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]
    .map(end => base + end)
    .find(path => path in files);
}

/** What a file loads when it runs. Type-only and lazy imports are left out. */
function loads(path: string, files: Record<string, string>): string[] {
  const source = ts.createSourceFile(path, files[path], ts.ScriptTarget.Latest);

  return source.statements.flatMap(node => {
    let typeOnly: boolean;
    let from: ts.Expression | undefined;

    if (ts.isImportDeclaration(node)) {
      typeOnly = Boolean(node.importClause?.isTypeOnly);
      from = node.moduleSpecifier;
    } else if (ts.isExportDeclaration(node)) {
      typeOnly = node.isTypeOnly;
      from = node.moduleSpecifier;
    } else {
      return [];
    }

    if (typeOnly || !from || !ts.isStringLiteral(from)) return [];
    if (!from.text.startsWith(".")) return [];
    return resolve(path, from.text, files) ?? [];
  });
}

/** Each import loop found, written as the chain of files. */
function findCycles(files: Record<string, string>): string[] {
  const done = new Set<string>();
  const stack: string[] = [];
  const found: string[] = [];

  function visit(path: string) {
    if (stack.includes(path)) {
      found.push([...stack.slice(stack.indexOf(path)), path].join(" > "));
      return;
    }
    if (done.has(path)) return;
    stack.push(path);
    loads(path, files).forEach(visit);
    stack.pop();
    done.add(path);
  }

  Object.keys(files).forEach(visit);
  return found;
}

describe("architecture", () => {
  it("finds a loop when there is one", () => {
    const loop = {
      "./a.ts": 'import { b } from "./b";',
      "./b.ts": 'export * from "./a";'
    };
    expect(findCycles(loop)).toEqual(["./a.ts > ./b.ts > ./a.ts"]);
    expect(findCycles({ ...loop, "./b.ts": 'import type { A } from "./a";' })).toEqual(
      []
    );
  });

  it("has no import loops in src", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(100);
    expect(findCycles(sources)).toEqual([]);
  });
});

// A change made outside services/data/ledgerChanges.ts can forget to record what it
// removed, and sync then brings the record back.
describe("ledger changes", () => {
  it("are never written by a component", () => {
    const writers = Object.keys(sources).filter(
      path => path.startsWith("./components/") && /\bsetData\b/.test(sources[path])
    );
    expect(writers).toEqual([]);
  });
});

// A screen states what it needs from a cash hook by name, so a change inside the
// hook cannot silently change what the screen depends on.
describe("cash screens", () => {
  it("use the named interfaces of the cash hooks", () => {
    const inferred = Object.keys(sources).filter(
      path =>
        path.startsWith("./components/") &&
        /ReturnType<\s*typeof useCash/.test(sources[path])
    );
    expect(inferred).toEqual([]);
  });
});

// Sign-in and the cloud are reached through hooks and services/cloud/account.ts, so a
// change to them does not mean editing screens.
describe("cloud code", () => {
  const cloudModule =
    /from\s+"(\.\.\/)+services\/([\w-]+\/)*(supabase(Client)?|cloud(Auth|Ledger|Backups|Account|Stored))"/;

  it("is recognised at any folder depth", () => {
    expect(cloudModule.test('from "../services/supabase"')).toBe(true);
    expect(cloudModule.test('from "../../services/cloud/cloudAuth"')).toBe(true);
    expect(cloudModule.test('from "../services/account"')).toBe(false);
  });

  it("is never imported by a component", () => {
    const importers = Object.keys(sources).filter(
      path => path.startsWith("./components/") && cloudModule.test(sources[path])
    );
    expect(importers).toEqual([]);
  });
});

// A coverage target is tied to a path. If the file moves and the path is not
// updated, the target is silently skipped.
describe("coverage targets", () => {
  it("each point at a file that exists", () => {
    const config = readFileSync("vite.config.ts", "utf8");
    const targets = [...config.matchAll(/"(src\/[\w/.-]+\.ts)":/g)].map(
      match => match[1]
    );
    expect(targets.length).toBeGreaterThan(10);
    expect(targets.filter(file => !existsSync(file))).toEqual([]);
  });
});

// Each folder in components is one area of the app. An area uses its own files
// and `shared`; anything two areas need moves to `shared`.
const FRAME = ["AppHeader.tsx", "AppScreens.tsx", "BottomNav.tsx", "ScreenFrame.tsx"];

/** What each folder may import besides itself. */
const MAY_IMPORT: Record<string, string[]> = {
  analytics: ["planner", "shared"], // the Analytics tab hosts the Planner
  auth: ["shared"],
  cash: ["shared"],
  categories: ["shared"],
  home: ["shared"],
  pending: ["shared"],
  planner: ["shared"],
  settings: ["shared"],
  shared: []
};

/** The folder of a component file; "frame" for the files at the top. */
function folderOf(path: string) {
  const parts = path.split("/");
  return parts.length > 3 ? parts[2] : "frame";
}

/** Imports that cross folders against the rules. Lazy and type imports count. */
function forbiddenImports(files: Record<string, string>): string[] {
  return Object.keys(files)
    .filter(path => path.startsWith("./components/") && folderOf(path) !== "frame")
    .flatMap(path => {
      const from = folderOf(path);

      return ts
        .preProcessFile(files[path])
        .importedFiles.filter(({ fileName }) => fileName.startsWith("."))
        .map(({ fileName }) => resolve(path, fileName, files))
        .filter(target => target?.startsWith("./components/"))
        .filter(target => {
          const to = folderOf(target!);
          return to !== from && !MAY_IMPORT[from]?.includes(to);
        })
        .map(target => `${path} > ${target}`);
    });
}

describe("component folders", () => {
  it("finds an import that crosses areas, however it is written", () => {
    const files = {
      "./components/cash/a.tsx": 'import b from "../home/b";',
      "./components/cash/lazy.tsx": 'const b = () => import("../home/b");',
      "./components/cash/type.tsx": 'import type { B } from "../home/b";',
      "./components/shared/s.tsx": 'export * from "../home/b";',
      "./components/cash/frame.tsx": 'import f from "../AppHeader";',
      "./components/cash/ok.tsx": 'import s from "../shared/s";',
      "./components/home/b.tsx": "",
      "./components/AppHeader.tsx": 'import b from "./home/b";'
    };

    expect(forbiddenImports(files)).toEqual([
      "./components/cash/a.tsx > ./components/home/b.tsx",
      "./components/cash/lazy.tsx > ./components/home/b.tsx",
      "./components/cash/type.tsx > ./components/home/b.tsx",
      "./components/shared/s.tsx > ./components/home/b.tsx",
      "./components/cash/frame.tsx > ./components/AppHeader.tsx"
    ]);
  });

  it("import only their own files and what the rules allow", () => {
    expect(forbiddenImports(sources)).toEqual([]);
  });

  // A new folder needs a rule, and a new file belongs in a folder.
  it("are all listed, with only the app frame at the top", () => {
    const components = Object.keys(sources).filter(path =>
      path.startsWith("./components/")
    );
    const folders = new Set(components.map(folderOf));
    const top = components.filter(path => folderOf(path) === "frame");

    expect([...folders].filter(name => name !== "frame").sort()).toEqual(
      Object.keys(MAY_IMPORT).sort()
    );
    expect(top.map(path => path.split("/")[2]).sort()).toEqual(FRAME);
  });
});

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
      next => next === goal || (!seen.has(next) && reaches(next, goal, seen.add(next)))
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

// A new file in services or hooks belongs in a folder, named for its area.
describe("services and hooks", () => {
  it("have no loose files", () => {
    const loose = Object.keys(sources).filter(path =>
      /^\.\/(services|hooks)\/[^/]+$/.test(path)
    );
    expect(loose).toEqual([]);
  });
});
