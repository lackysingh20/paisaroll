#!/usr/bin/env node
/**
 * Components sweep: the props, variants and defaults of every component packages/ui exports, against
 * the "As built" table in docs/design/components.md §0.7 (day five, lane A). Read from the source's
 * types, so a prop added, renamed or given another default fails until the table says so.
 * Run with `node e2e/sweeps/components-doc.mjs`; `--write` rewrites the Props column.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROOT } from './user-text.mjs';

const ts = createRequire(import.meta.url)('typescript');
const DOC = 'docs/design/components.md';
const UI = 'packages/ui/src';

const parse = (src) =>
  ts.createSourceFile('c.tsx', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const text = (node) =>
  node
    .getText()
    .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    .replace(/\s+/g, ' ')
    .replace(/< /g, '<')
    .replace(/ >/g, '>')
    .trim();

/** The components index.ts exports: `[{ name, file }]`. */
export function exportedComponents(index) {
  return parse(index)
    .statements.filter((s) => ts.isExportDeclaration(s) && s.exportClause)
    .flatMap((s) =>
      s.exportClause.elements
        .filter((e) => !e.isTypeOnly && /^[A-Z][a-z]\w*$/.test(e.name.text))
        .map((e) => ({ name: e.name.text, file: s.moduleSpecifier.text.replace('./', '') })),
    );
}

/** A component's props in words: `label`, `variant?` (`a` · `b`; default `a`), + ViewProps. */
export function propsOf(src, name) {
  const file = parse(src);
  const types = new Map();
  let component;
  for (const s of file.statements) {
    if (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)) types.set(s.name.text, s);
    if (ts.isFunctionDeclaration(s) && s.name?.text === name && s.body) component = s;
  }
  if (!component) return null;
  const param = component.parameters[0];
  if (!param) return 'none';

  const defaults = new Map();
  if (ts.isObjectBindingPattern(param.name))
    for (const e of param.name.elements)
      if (e.initializer) defaults.set((e.propertyName ?? e.name).getText(), text(e.initializer));

  const members = [];
  const plus = [];
  const read = (type) => {
    if (ts.isIntersectionTypeNode(type)) type.types.forEach(read);
    else if (ts.isTypeLiteralNode(type)) members.push(...type.members);
    else {
      const own = types.get((type.typeName ?? type.expression)?.getText());
      if (own && ts.isInterfaceDeclaration(own)) {
        members.push(...own.members);
        own.heritageClauses?.forEach((h) => h.types.forEach(read));
      } else if (own) read(own.type);
      else plus.push(text(type));
    }
  };
  read(param.type);

  /** The words a prop takes: `'a' | 'b'`, or a type of this file that is one. */
  const words = (type) => {
    const at = type && ts.isTypeReferenceNode(type) ? types.get(type.typeName.getText()) : null;
    const real = at && ts.isTypeAliasDeclaration(at) ? at.type : type;
    return real &&
      ts.isUnionTypeNode(real) &&
      real.types.every(
        (t) => ts.isLiteralTypeNode(t) && t.literal.kind !== ts.SyntaxKind.NullKeyword,
      )
      ? real.types.map((t) => `\`${text(t).replace(/'/g, '')}\``).join(' · ')
      : null;
  };
  const own = members.map((m) => {
    const prop = m.name.getText();
    const notes = [
      words(m.type),
      defaults.has(prop) && `default \`${defaults.get(prop).replace(/'/g, '')}\``,
    ].filter(Boolean);
    return `\`${prop}${m.questionToken ? '?' : ''}\`${notes.length ? ` (${notes.join('; ')})` : ''}`;
  });
  const inherited = [...defaults]
    .filter(([prop]) => !members.some((m) => m.name.getText() === prop))
    .map(([prop, value]) => `\`${prop}?\` (default \`${value.replace(/'/g, '')}\`)`);
  return [...own, ...inherited, ...plus.map((t) => `+ \`${t}\``)].join(', ').replace(/\|/g, '\\|');
}

const ROW = /^\| `(\w+)` \| (.*?) \| (.*) \|$/;
/** The table under "### 0.7": component → its props cell. */
export function table(doc) {
  const section = /^### 0\.7 [\s\S]*?(?=^#{2,3} |^---$)/m.exec(doc)?.[0] ?? '';
  return new Map(
    section
      .split('\n')
      .map((line) => ROW.exec(line))
      .filter(Boolean)
      .map(([, name, , props]) => [name, props]),
  );
}

export function compare(built, documented) {
  const out = [];
  for (const [name, props] of built) {
    if (!documented.has(name)) out.push(`${name}: not in the table. Its props: ${props}`);
    else if (documented.get(name) !== props)
      out.push(`${name}: the table says ${documented.get(name)}\n  the code has ${props}`);
  }
  for (const name of documented.keys())
    if (!built.has(name)) out.push(`${name}: in the table, but packages/ui doesn't export it`);
  return out;
}

function main() {
  const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
  const built = new Map();
  for (const { name, file } of exportedComponents(read(`${UI}/index.ts`))) {
    let src;
    try {
      src = read(`${UI}/${file}.tsx`);
    } catch {
      continue; // A hook or a table in a .ts file.
    }
    const props = propsOf(src, name);
    if (props !== null) built.set(name, props);
  }
  let doc = read(DOC);
  if (process.argv.includes('--write')) {
    doc = doc
      .split('\n')
      .map((line) => {
        const row = ROW.exec(line);
        return row && built.has(row[1])
          ? `| \`${row[1]}\` | ${row[2]} | ${built.get(row[1])} |`
          : line;
      })
      .join('\n');
    writeFileSync(join(ROOT, DOC), doc);
  }
  const findings = compare(built, table(doc));
  for (const f of findings) process.stdout.write(`${f}\n`);
  process.stdout.write(`\ncomponents-doc: ${built.size} components, ${findings.length} findings\n`);
  process.exit(findings.length ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
