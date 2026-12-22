// Credits for the art and animation files the app ships (conflict-log 97). The list is
// assets/art/credits.json; the Licences screen shows it, and docs/design/asset-credits.md is made
// from it.
//   node scripts/art-credits.mjs --write  write the doc (run by `credits:generate`)
//   node scripts/art-credits.mjs --check  fail if a file has no credit, a credit has no file, or
//                                         the doc is out of date (run by `test`)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const art = join(app, 'assets/art');
const doc = join(app, '../../docs/design/asset-credits.md');

const FIELDS = ['file', 'title', 'author', 'sourceUrl', 'licence', 'licenceUrl', 'changes'];

export function problems(dir, credits) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) =>
      join(f.parentPath, f.name)
        .slice(dir.length + 1)
        .split(sep)
        .join('/'),
    )
    .filter((f) => f !== 'credits.json')
    // A picture's 2x and 3x files share the entry of its 1x file.
    .filter((f, _, all) => !/@[23]x\./.test(f) || !all.includes(f.replace(/@[23]x\./, '.')))
    .sort();
  const named = new Set(credits.map((c) => c.file));
  return [
    ...files.filter((f) => !named.has(f)).map((f) => `${f} has no entry in credits.json`),
    ...credits.flatMap((c) =>
      files.includes(c.file)
        ? FIELDS.filter((k) => !c[k]).map((k) => `${c.file}: ${k} is missing`)
        : [`credits.json names ${c.file}, which is not there`],
    ),
  ];
}

export function toMarkdown(credits) {
  const rows = credits.map(
    (c) =>
      `| \`${c.file}\` | [${c.title}](${c.sourceUrl}) | ${c.author} | [${c.licence}](${c.licenceUrl}) | ${c.changes} |`,
  );
  return `# Art and animation credits

Generated from \`apps/mobile/assets/art/credits.json\` by \`pnpm --filter @paisaroll/mobile credits:generate\`. Do not edit. The app shows the same list under You → Licences.

| File in \`assets/art/\` | Title and source | Author | Licence | What we changed |
|---|---|---|---|---|
${rows.join('\n')}
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const credits = JSON.parse(readFileSync(join(art, 'credits.json'), 'utf8'));
  const found = problems(art, credits);
  if (process.argv.includes('--write')) writeFileSync(doc, toMarkdown(credits));
  else if (!existsSync(doc) || readFileSync(doc, 'utf8') !== toMarkdown(credits))
    found.push(
      'docs/design/asset-credits.md is out of date. Run pnpm --filter @paisaroll/mobile credits:generate',
    );
  for (const problem of found) console.error(`art-credits: ${problem}`);
  if (found.length > 0) process.exit(1);
  console.log(`Art credits match assets/art (${credits.length} files)`);
}
