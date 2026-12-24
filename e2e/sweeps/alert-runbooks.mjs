/**
 * Every alert in Terraform must link to the runbook section that says what to do, that section must
 * name the alert, and a runbook may not name an alert nobody built unless it says so.
 *
 * Alert side: each `google_monitoring_alert_policy` (and the billing budget, which can't carry a
 * link) in infra/terraform. Its `documentation` names `docs/….md#section`, itself or through a
 * `runbook` value set beside it or in envs/.
 * Runbook side: a line under a heading in docs/engineering/runbooks or docs/infra/runbooks:
 *   **Alert:** `Uptime failing: api health`     the alert's name as it arrives in the email
 *   **Alert wanted:** what and why              one the runbook expects that doesn't exist yet
 * Limits: it reads the Terraform as text, so a link built at run time is reported as missing, and it
 * can't see an alert made by hand in the console.
 *
 * Run: node e2e/sweeps/alert-runbooks.mjs
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { anchors } from './doc-links.mjs';
import { ROOT } from './user-text.mjs';

const TERRAFORM = 'infra/terraform';
const RUNBOOKS = ['docs/engineering/runbooks', 'docs/infra/runbooks'];
const LINK = /docs\/[\w./-]+\.md(?:#[\w-]+)?/g;

/** Top-level blocks of one kind: `{ name, body }`. A block ends at the first `}` in column 0. */
function blocks(source, kind) {
  const head = new RegExp(`^resource "${kind}" "(\\w+)" \\{\\n([\\s\\S]*?)^\\}`, 'gm');
  return [...source.matchAll(head)].map((m) => ({ name: m[1], body: m[2] }));
}

/** `runbook = "…"` values, wherever they are set. */
const runbookValues = (source) =>
  [...source.matchAll(/\brunbook\s*=\s*"([^"$]*)"/g)].map((m) => m[1]);

/**
 * The alerts in a set of Terraform files (`{ path: source }`): `{ id, title, links }`. `title`
 * matches the alert's display name, whatever fills its `${…}`. A policy whose text uses `runbook`
 * gets every `runbook` value in the files that could reach it: its own, or a variable's from envs/.
 */
export function alerts(files) {
  const out = [];
  for (const [path, source] of Object.entries(files)) {
    for (const { name, body } of blocks(source, 'google_monitoring_alert_policy')) {
      const display = /\bdisplay_name\s*=\s*"([^"]*)"/.exec(body)?.[1] ?? name;
      const content = /\bdocumentation\s*\{[\s\S]*?\bcontent\s*=\s*"([^"]*)"/.exec(body)?.[1] ?? '';
      const links = [...content.matchAll(LINK)].map((m) => m[0]);
      if (/\.runbook\b/.test(content)) {
        const own = runbookValues(body);
        const variable = /\bfor_each\s*=\s*var\.(\w+)/.exec(body)?.[1];
        const passed = Object.values(files).flatMap((s) =>
          variable
            ? runbookValues(
                new RegExp(`\\b${variable}\\s*=\\s*\\{[\\s\\S]*?\\n  \\}`).exec(s)?.[0] ?? '',
              )
            : [],
        );
        links.push(...own, ...passed);
      }
      out.push({ id: `${path}: ${name}`, title: display, links: [...new Set(links)] });
    }
    for (const { name } of blocks(source, 'google_billing_budget')) {
      out.push({ id: `${path}: ${name}`, title: 'Budget', links: null });
    }
  }
  return out;
}

const titlePattern = (title) =>
  new RegExp(
    `^${title
      .split(/\$\{[^}]*\}/)
      .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('.+')}$`,
  );

/** The alerts a runbook names: `{ alert, anchor, line }`, `anchor` being the heading above it. */
export function named(markdown) {
  const out = [];
  let anchor = null;
  markdown.split('\n').forEach((text, i) => {
    if (/^#{1,6} /.test(text)) anchor = [...anchors(text)][0];
    if (!/^(?:- )?\*\*Alerts?:\*\*/.test(text)) return;
    for (const m of text.matchAll(/`([^`]+)`/g)) out.push({ alert: m[1], anchor, line: i + 1 });
  });
  return out;
}

/** `files` is the Terraform, `docs` the runbooks, both `{ path: text }`. */
export function problems(files, docs) {
  const all = alerts(files);
  const names = Object.entries(docs).flatMap(([path, text]) =>
    named(text).map((n) => ({ ...n, path, link: `${path}#${n.anchor}` })),
  );
  const out = [];
  for (const { id, title, links } of all) {
    const pattern = titlePattern(title);
    const mine = names.filter((n) => pattern.test(n.alert));
    if (links === null) {
      if (mine.length === 0)
        out.push(`${id}: no runbook section names it ("**Alert:** \`${title}\`")`);
      continue;
    }
    if (links.length === 0) out.push(`${id}: links to no runbook`);
    for (const link of links) {
      const [path, anchor] = link.split('#');
      if (docs[path] === undefined) out.push(`${id}: ${path} is not a runbook`);
      else if (!anchor) out.push(`${id}: ${path} without a #section`);
      else if (!anchors(docs[path]).has(anchor)) out.push(`${id}: ${link}: no such section`);
      else if (!mine.some((n) => n.link === link)) {
        out.push(`${id}: ${link} doesn't name it ("**Alert:** \`${title}\`")`);
      }
    }
    for (const n of mine) {
      if (!links.includes(n.link))
        out.push(`${n.path}:${n.line}: names "${n.alert}", which links elsewhere`);
    }
  }
  for (const n of names) {
    if (!all.some((a) => titlePattern(a.title).test(n.alert))) {
      out.push(
        `${n.path}:${n.line}: no alert is called "${n.alert}"; say "**Alert wanted:**" if it isn't built`,
      );
    }
  }
  return out;
}

function read(dir, keep) {
  if (!existsSync(join(ROOT, dir))) return {};
  return Object.fromEntries(
    readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && keep.test(e.name) && !e.parentPath.includes('.terraform'))
      .map((e) => join(e.parentPath, e.name))
      .map((file) => [relative(ROOT, file), readFileSync(file, 'utf8')]),
  );
}

/** What the repo itself gets wrong, for main() and the self-test. */
export function repoProblems() {
  const files = read(TERRAFORM, /\.tf$/);
  const docs = Object.assign({}, ...RUNBOOKS.map((dir) => read(dir, /\.md$/)));
  return { count: alerts(files).length, found: problems(files, docs) };
}

if (import.meta.filename === process.argv[1]) {
  const { count, found } = repoProblems();
  for (const p of found) console.log(p);
  console.log(`alert-runbooks: ${count} alerts, ${found.length} problems`);
  process.exit(found.length ? 1 : 0);
}
