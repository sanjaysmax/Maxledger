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
