/*
 * npm run check:auth
 *
 * Proves every entry point checks the session itself: each route handler and each
 * server action must start with `await requireUserId()` (AGENTS.md, Rules). The proxy
 * is only an optimistic gate, so this is the check that matters. `await requireWorkspace()`
 * (plan 09) counts too: it runs the same session check and adds the open workspace.
 *
 * Entry points it finds:
 *   - exported GET, POST, PUT, PATCH, DELETE, HEAD and OPTIONS in any route.ts
 *   - every export of a file that starts with "use server"
 *   - any function whose body starts with "use server" (inline actions)
 *
 * Usage: node scripts/check-auth.mjs [folder ...]   (defaults to app, components, lib)
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";
import ts from "typescript";

const roots = process.argv.length > 2 ? process.argv.slice(2) : ["app", "components", "lib"];
const httpMethods = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

function* sourceFiles(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sourceFiles(path);
    else if (/\.(ts|tsx|mts|js|jsx|mjs)$/.test(name)) yield path;
  }
}

function isUseServer(statement) {
  return ts.isExpressionStatement(statement) && ts.isStringLiteral(statement.expression) && statement.expression.text === "use server";
}

function isDirective(statement) {
  return ts.isExpressionStatement(statement) && ts.isStringLiteral(statement.expression);
}

function isExported(node) {
  return (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
}

/** The session checks an entry point may start with (lib/auth.ts). */
const sessionChecks = new Set(["requireUserId", "requireWorkspace"]);

/** True when the function's first statement (after directives) is `await requireUserId()` or `await requireWorkspace()`, alone or assigned. */
function startsWithRequireUserId(fn) {
  if (!fn.body || !ts.isBlock(fn.body)) return false;
  const first = fn.body.statements.find((s) => !isDirective(s));
  if (!first) return false;

  let expression;
  if (ts.isVariableStatement(first) && first.declarationList.declarations.length === 1) {
    expression = first.declarationList.declarations[0].initializer;
  } else if (ts.isExpressionStatement(first)) {
    expression = first.expression;
  }
  return (
    !!expression &&
    ts.isAwaitExpression(expression) &&
    ts.isCallExpression(expression.expression) &&
    ts.isIdentifier(expression.expression.expression) &&
    sessionChecks.has(expression.expression.expression.text)
  );
}

function isFunction(node) {
  return !!node && (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node));
}

/** Exported functions of a module, by name: `export function x`, `export default function`, `export const x = () => {}`. */
function exportedFunctions(source) {
  const found = [];
  const unverifiable = [];
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && isExported(statement)) {
      found.push({ name: statement.name?.text ?? "default", fn: statement });
    } else if (ts.isVariableStatement(statement) && isExported(statement)) {
      for (const d of statement.declarationList.declarations) {
        const name = ts.isIdentifier(d.name) ? d.name.text : "?";
        if (isFunction(d.initializer)) found.push({ name, fn: d.initializer });
        else unverifiable.push(name);
      }
    } else if (ts.isExportDeclaration(statement) || ts.isExportAssignment(statement)) {
      // `export { x as GET }` or `export default x`: the body lives elsewhere, so it can't be checked here.
      unverifiable.push(statement.getText(source).slice(0, 60));
    }
  }
  return { found, unverifiable };
}

const checked = [];
const failures = [];

for (const root of roots) {
  for (const path of sourceFiles(root)) {
    const file = relative(process.cwd(), path);
    const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
    const { found, unverifiable } = exportedFunctions(source);
    const firstCode = source.statements.findIndex((s) => !isDirective(s));
    const prologue = firstCode === -1 ? source.statements : source.statements.slice(0, firstCode);
    const fileIsActions = prologue.some(isUseServer);
    const isRoute = /^route\.(ts|js|mts|mjs)$/.test(basename(path));

    const entries = [];
    if (isRoute) {
      for (const e of found) if (httpMethods.has(e.name)) entries.push({ ...e, kind: "route handler" });
      for (const u of unverifiable) if (httpMethods.has(u) || u.startsWith("export")) failures.push(`${file}: ${u} — export the handler as a function so it can be checked`);
    }
    if (fileIsActions) {
      for (const e of found) entries.push({ ...e, kind: "server action" });
      for (const u of unverifiable) failures.push(`${file}: ${u} — export each server action as a function so it can be checked`);
    }

    // Inline actions: any function whose own body starts with "use server".
    const seen = new Set(entries.map((e) => e.fn));
    ts.forEachChild(source, function visit(node) {
      if (isFunction(node) && node.body && ts.isBlock(node.body) && node.body.statements.some(isUseServer) && !seen.has(node)) {
        const name = node.name?.text ?? (ts.isVariableDeclaration(node.parent) ? node.parent.name.getText(source) : "inline action");
        entries.push({ name, fn: node, kind: "server action" });
      }
      ts.forEachChild(node, visit);
    });

    for (const e of entries) {
      const line = source.getLineAndCharacterOfPosition(e.fn.getStart(source)).line + 1;
      const where = `${file}:${line} ${e.kind} ${e.name}`;
      checked.push(where);
      if (!startsWithRequireUserId(e.fn)) failures.push(`${where} — first statement must be \`await requireWorkspace()\` or \`await requireUserId()\``);
    }
  }
}

for (const where of checked) console.log(`  checked  ${where}`);
const handlers = checked.filter((c) => c.includes("route handler")).length;
const actions = checked.length - handlers;
console.log(`\n${checked.length} entry points: ${handlers} route handlers, ${actions} server actions.`);

if (failures.length) {
  console.error(`\n✗ ${failures.length} problem(s):`);
  for (const f of failures) console.error(`  ${f}`);
  process.exit(1);
}
console.log("✓ Every entry point starts with await requireWorkspace() or await requireUserId().");
