/**
 * Every relative link in the docs must point at a file that exists, and every #anchor at a heading
 * of that file, so a renamed doc or section fails here rather than on the reader. Reads README.md,
 * CLAUDE.md and every Markdown file under docs/: inline links, images, reference definitions and
 * HTML `href`/`src`. Web links aren't opened, and code (fences, spans) and comments aren't read.
 * Anchors follow GitHub's rule for headings; one on a file that isn't Markdown isn't checked.
 *
 * Run: node e2e/sweeps/doc-links.mjs
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

import { ROOT } from './user-text.mjs';

/** The same text with every matched character but line breaks as a space, so lines still count. */
const blank = (s) => s.replace(/[^\n]/g, ' ');

function withoutFences(text) {
  let fence = null;
  return text
    .split('\n')
    .map((line) => {
      const mark = /^\s*(?:>\s*|[-*+]\s+|\d+[.)]\s+)*(`{3,}|~{3,})(.*)$/.exec(line);
      if (fence) {
        const closes = mark && mark[1].startsWith(fence) && !mark[2].trim();
        if (closes) fence = null;
        return '';
      }
      if (!mark || (mark[1][0] === '`' && mark[2].includes('`'))) return line;
      fence = mark[1];
      return '';
    })
    .join('\n');
}

const withoutCode = (text) =>
  withoutFences(text)
    .replace(/(?<!`)(`+)(?!`)((?:(?!\n\s*\n)[\s\S])*?[^`])\1(?!`)/g, blank)
    .replace(/<!--[\s\S]*?-->/g, blank);

/** Every link target in a Markdown text, as `{ line, target }`, in order. */
export function links(text) {
  const body = withoutCode(text);
  const found = [];
  const patterns = [
    // ](target), ](target "title"), ](<target>); a target may hold one level of brackets.
    /\]\(\s*(?:<([^>\n]*)>|((?:[^\s()]|\([^\s()]*\))+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g,
    /^ {0,3}\[[^\]\n]+\]:\s*(?:<([^>\n]*)>|(\S+))/gm,
    /<(?:a|img)\b[^>]*?\b(?:href|src)="([^"]*)"/g,
  ];
  for (const re of patterns) {
    for (const m of body.matchAll(re)) {
      const target = m[1] ?? m[2];
      const at = m.index + m[0].indexOf(target);
      found.push({ at, line: body.slice(0, at).split('\n').length, target });
    }
  }
  return found.sort((a, b) => a.at - b.at).map(({ line, target }) => ({ line, target }));
}

/** A heading's anchor on GitHub, before the `-1` a repeated one gets. */
function slug(heading) {
  return heading
    .split(/(`+[^`]+`+)/)
    .map((part) =>
      part.startsWith('`')
        ? part
        : part
            .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
            .replace(/<[^>]+>/g, '')
            .replace(/(?<![\p{L}\p{N}_])_([^_]+)_(?![\p{L}\p{N}_])/gu, '$1'),
    )
    .join('')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
    .replace(/ /g, '-');
}

/** Every anchor a Markdown text offers: its headings, and any `id` or `name` set by hand. */
export function anchors(text) {
  const out = new Set();
  const lines = withoutFences(text).split('\n');
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/<a\s+(?:id|name)="([^"]+)"/g)) out.add(m[1]);
    const atx = /^ {0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/.exec(line);
    const setext = /^ {0,3}(?:=+|-+)\s*$/.test(lines[i + 1] ?? '') && /^ {0,3}[^\s|>#-]/.test(line);
    if (!atx && !setext) return;
    const base = slug(atx ? atx[1] : line);
    let name = base;
    for (let n = 1; out.has(name); n++) name = `${base}-${n}`;
    out.add(name);
  });
  return out;
}

const decode = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** What is wrong with the links in `files` (paths from the repo root), as `file:line: link: why`. */
export function problems(files, { read, exists }) {
  const out = [];
  const known = new Map();
  const anchorsOf = (file) => {
    if (!known.has(file)) known.set(file, anchors(read(file)));
    return known.get(file);
  };
  for (const file of files) {
    for (const { line, target } of links(read(file))) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) continue;
      const [path, hash] = target.split('#').map(decode);
      const to = !path
        ? file
        : path.startsWith('/')
          ? posix.normalize(path.slice(1))
          : posix.join(posix.dirname(file), path);
      const fail = (why) => out.push(`${file}:${line}: ${target}: ${why}`);
      if (to === '..' || to.startsWith('../')) fail('outside the repo');
      else if (!exists(to.replace(/\/$/, ''))) fail('no such file');
      else if (hash && to.endsWith('.md') && !anchorsOf(to).has(hash)) fail('no such heading');
    }
  }
  return out;
}

function main() {
  const files = [
    'README.md',
    'CLAUDE.md',
    ...readdirSync(join(ROOT, 'docs'), { recursive: true })
      .filter((f) => f.endsWith('.md'))
      .map((f) => `docs/${f}`)
      .sort(),
  ];
  const found = problems(files, {
    read: (p) => readFileSync(join(ROOT, p), 'utf8'),
    exists: (p) => existsSync(join(ROOT, p)),
  });
  for (const p of found) console.log(p);
  console.log(`doc-links: ${files.length} files, ${found.length} broken links`);
  if (found.length) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
