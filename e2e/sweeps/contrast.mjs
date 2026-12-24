/**
 * Text against what is behind it, on real screenshots (docs/design/accessibility.md §9): at least
 * 4.5:1, or 3:1 for large text. Made for the nightlies' `screens-android` and `screens-ios` artifacts,
 * which hold every screen in light and dark. The token pairs have their own tests
 * (packages/design-tokens/src/pairs.ts); this finds a pair on a screen that nobody declared.
 *
 * How it reads a picture: a large area of one colour is a surface, and small shapes on it are ink.
 * Three or more shapes in a row are a line of text. A line's colour is the one most of its strokes
 * have, so smoothed edges don't count. Not checked: the phone's own status bar, what is dimmed behind
 * an open sheet, and disabled controls (opacity 0.38, brand-and-tokens.md §5.3), which are exempt.
 *
 * Usage: node e2e/sweeps/contrast.mjs [--all] <unzipped artifact or PNG> ...
 *   --all lists every pair found, not only the ones under the line.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { inflateSync } from 'node:zlib';

import { colors } from '../../packages/design-tokens/src/colors.ts';
import { contrastRatio, minimumRatio } from '../../packages/design-tokens/src/contrast.ts';
import { declaredPairs } from '../../packages/design-tokens/src/pairs.ts';

/** Phones are 360 to 430 dp wide, so this gives a dp in pixels closely enough for shapes. */
const PHONE_DP = 400;
const SURFACE_DP2 = 700;
const STATUS_BAR = 0.05;
/** Fainter than this is a track or an edge, such as the money rings' empty arcs: words can't be. */
const FAINT = 1.4;
/** WCAG's large text is 24 px; its capitals and digits are 0.7 of that. */
const LARGE_CAPS_DP = 17;
/** The largest amount's ₹; anything taller is a drawing. */
const TALLEST_DP = 34;
const DISABLED = 0.38;

/** An 8-bit RGB or RGBA PNG, as 0xRRGGBB a pixel. */
export function decodePng(file) {
  let at = 8;
  const data = [];
  let head;
  while (at < file.length) {
    const length = file.readUInt32BE(at);
    const type = file.toString('latin1', at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR')
      head = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), kind: body.subarray(8) };
    if (type === 'IDAT') data.push(body);
    at += length + 12;
  }
  const { width, height, kind } = head;
  const size = { 2: 3, 6: 4 }[kind[1]];
  if (kind[0] !== 8 || !size || kind[4] !== 0) throw new Error('not an 8-bit RGB or RGBA PNG');
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * size;
  const pixels = new Uint32Array(width * height);
  let above = new Uint8Array(stride);
  let row = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const from = y * (stride + 1);
    const filter = raw[from];
    for (let x = 0; x < stride; x++) {
      const a = x >= size ? row[x - size] : 0;
      const b = above[x];
      let guess = 0;
      if (filter === 1) guess = a;
      else if (filter === 2) guess = b;
      else if (filter === 3) guess = (a + b) >> 1;
      else if (filter === 4) {
        const c = x >= size ? above[x - size] : 0;
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        guess = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      row[x] = raw[from + 1 + x] + guess;
    }
    for (let x = 0; x < width; x++)
      pixels[y * width + x] = (row[x * size] << 16) | (row[x * size + 1] << 8) | row[x * size + 2];
    [above, row] = [row, above];
  }
  return { width, height, pixels };
}

/** Numbers each patch of touching pixels that `same` puts together; 0 is "not in one". */
function patches({ width, height }, isIn, same, diagonal) {
  const label = new Uint32Array(width * height);
  const parent = [0];
  const root = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i++) {
      if (!isIn(i)) continue;
      const near = [x > 0 ? i - 1 : -1, y > 0 ? i - width : -1];
      if (diagonal && y > 0)
        near.push(x > 0 ? i - width - 1 : -1, x < width - 1 ? i - width + 1 : -1);
      for (const n of near) {
        if (n < 0 || !label[n] || !same(i, n)) continue;
        const r = root(label[n]);
        if (!label[i]) label[i] = r;
        else parent[root(label[i])] = r;
      }
      if (!label[i]) label[i] = parent.push(parent.length) - 1;
    }
  const boxes = new Map();
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i++) {
      if (!label[i]) continue;
      const r = (label[i] = root(label[i]));
      const b = boxes.get(r);
      if (!b) boxes.set(r, { id: r, left: x, right: x, top: y, bottom: y, area: 1, first: i });
      else {
        b.area++;
        if (x < b.left) b.left = x;
        if (x > b.right) b.right = x;
        b.bottom = y;
      }
    }
  return { label, boxes };
}

const ALL_COLOURS = new Set(Object.values(colors).flatMap((theme) => Object.values(theme)));

const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
const most = (map) => [...map].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
/** A thin stroke has more smoothed pixels than full ones, so only those far from the background count. */
const strokeColour = (own, bg) => {
  const far = (c) => Math.max(...parts(hex(c)).map((v, i) => Math.abs(v - parts(bg)[i])));
  const least = Math.max(...[...own.keys()].map(far)) * 0.75;
  return hex(most(new Map([...own].filter(([c]) => far(c) >= least))));
};
const hex = (c) => `#${c.toString(16).padStart(6, '0').toUpperCase()}`;
const parts = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const near = (a, b, by) => parts(a).every((v, i) => Math.abs(v - parts(b)[i]) <= by);
const fade = (over, under) =>
  hex(
    parts(over)
      .map((v, i) => Math.round(v * DISABLED + parts(under)[i] * (1 - DISABLED)))
      .reduce((n, v) => (n << 8) | v, 0),
  );

/** Every line of text on a picture: its box, colour, background, and whether it is large. */
export function linesOfText(image) {
  const { width, height, pixels } = image;
  const dp = width / PHONE_DP;
  const flat = patches(
    image,
    () => true,
    (a, b) => pixels[a] === pixels[b],
  );
  const isSurface = (id) => flat.boxes.get(id).area >= SURFACE_DP2 * dp * dp;
  const surface = new Uint8Array(width * height);
  const big = new Set([...flat.boxes.keys()].filter(isSurface));
  for (let i = 0; i < surface.length; i++) surface[i] = big.has(flat.label[i]) ? 1 : 0;
  const ink = patches(
    image,
    (i) => !surface[i],
    () => true,
    true,
  );

  // An open sheet is the one surface as wide as the phone that starts part-way down with round
  // corners, in one of the app's own colours (a keyboard isn't), over a page of another colour. What is behind it is dimmed and out of reach, so it isn't checked.
  const wide = [...big]
    .map((id) => flat.boxes.get(id))
    .filter((b) => b.right - b.left > 0.95 * width);
  const sheet = wide.find(
    (b) =>
      b.top > STATUS_BAR * height &&
      b.bottom - b.top > 0.15 * height &&
      b.bottom > 0.95 * height &&
      flat.label[(b.top + 2) * width + 1] !== b.id &&
      ALL_COLOURS.has(hex(pixels[b.first])) &&
      wide.some((p) => p.top < b.top && pixels[p.first] !== pixels[b.first]) &&
      !wide.some((p) => p.top < b.top && pixels[p.first] === pixels[b.first]),
  );
  const from = Math.max(STATUS_BAR * height, sheet?.top ?? 0);

  const shapes = [];
  for (const b of ink.boxes.values()) {
    const w = b.right - b.left + 1;
    const h = b.bottom - b.top + 1;
    if (h < 4 * dp || h > TALLEST_DP * dp || w > 60 * dp || (b.top + b.bottom) / 2 < from) continue;
    const own = new Map();
    const behind = new Map();
    for (let y = b.top; y <= b.bottom; y++)
      for (let x = b.left; x <= b.right; x++) {
        const i = y * width + x;
        if (ink.label[i] !== b.id) continue;
        count(own, pixels[i]);
        for (const n of [x && i - 1, x < width - 1 && i + 1, y && i - width, i + width])
          if (n && surface[n]) count(behind, flat.label[n]);
      }
    if (!behind.size) continue;
    const on = most(behind);
    const bg = hex(pixels[flat.boxes.get(on).first]);
    shapes.push({ ...b, h, on, bg, fg: strokeColour(own, bg) });
  }

  shapes.sort((a, b) => a.left - b.left);
  const lines = [];
  for (const s of shapes) {
    const line = lines.find(
      (l) =>
        l.on === s.on &&
        near(l.fg, s.fg, 24) &&
        s.left - l.right < Math.max(l.h, s.h) &&
        Math.min(l.bottom, s.bottom) - Math.max(l.top, s.top) > 0.5 * Math.min(l.h, s.h),
    );
    if (!line) {
      lines.push({ ...s, shapes: [s] });
      continue;
    }
    line.shapes.push(s);
    line.right = Math.max(line.right, s.right);
    line.top = Math.min(line.top, s.top);
    line.bottom = Math.max(line.bottom, s.bottom);
    line.h = line.bottom - line.top + 1;
  }
  return lines
    .filter((l) => l.shapes.length >= 3)
    .map(({ shapes: s, left, right, top, bottom, bg }) => {
      const votes = new Map();
      for (const { fg } of s) count(votes, fg);
      return {
        box: { left, top, right, bottom },
        fg: most(votes),
        bg,
        // The second tallest, so one bracket or accent can't make small text large.
        large: s.map((x) => x.h).sort((a, b) => b - a)[1] >= LARGE_CAPS_DP * dp,
      };
    });
}

/** A line with its ratio, the lowest one allowed, and the tokens its colours are. */
export function judge(line, theme) {
  const tokens = Object.entries(colors[theme]);
  const name = (c) => tokens.find(([, v]) => near(v, c, 3))?.[0] ?? c;
  const isText = ([n]) => declaredPairs.some((p) => p.fg === n && p.size !== 'nonText');
  // A disabled control is faded over the surface it stands on: iOS fades it as a whole, Android its
  // label again over its faded fill.
  const disabled = tokens.some(
    ([, under]) =>
      (near(under, line.bg, 3) || tokens.some(([, v]) => near(fade(v, under), line.bg, 3))) &&
      tokens
        .filter(isText)
        .some(([, v]) => [under, line.bg].some((b) => near(fade(v, b), line.fg, 6))),
  );
  const ratio = contrastRatio(line.fg, line.bg);
  const least = minimumRatio[line.large ? 'large' : 'normal'];
  return {
    ...line,
    pair: `${name(line.fg)} on ${name(line.bg)}`,
    ratio,
    least,
    exempt: disabled ? 'disabled' : ratio < FAINT ? 'too faint for words: look at it' : '',
    ok: disabled || ratio < FAINT || ratio >= least,
  };
}

/** The screenshots are filed and named by theme: `dark/shot-dark-20-P-Home.png`. */
export const themeOf = (path) => (/(^|[/\\-])dark[/\\-]/.test(path) ? 'dark' : 'light');

export const checkPng = (path) => {
  const image = decodePng(readFileSync(path));
  return linesOfText(image).map((l) => judge(l, themeOf(path)));
};

const pngs = (path) =>
  statSync(path).isDirectory()
    ? readdirSync(path, { recursive: true })
        .filter((f) => f.endsWith('.png'))
        .map((f) => join(path, f))
        .sort()
    : [path];

function run(files) {
  const queue = [...files];
  const found = new Map();
  const workers = Array.from({ length: Math.min(availableParallelism(), files.length) }, () => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: 'contrast' });
    return new Promise((resolve, reject) => {
      const next = () => (queue.length ? w.postMessage(queue.shift()) : resolve(w.terminate()));
      w.on('message', ({ path, lines }) => {
        found.set(path, lines);
        next();
      });
      w.on('error', reject);
      next();
    });
  });
  return Promise.all(workers).then(() => files.map((f) => [f, found.get(f)]));
}

if (!isMainThread && workerData === 'contrast') {
  parentPort.on('message', (path) => parentPort.postMessage({ path, lines: checkPng(path) }));
} else if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const files = args.filter((a) => a !== '--all').flatMap(pngs);
  if (!files.length) {
    console.error('Usage: node e2e/sweeps/contrast.mjs [--all] <unzipped artifact or PNG> ...');
    process.exit(2);
  }
  let checked = 0;
  let low = 0;
  for (const [file, lines] of await run(files)) {
    checked += lines.length;
    if (!lines.length) {
      low++;
      console.log(`${relative('.', file)}: no text found, so nothing was checked`);
    }
    for (const l of lines) {
      if (!l.ok) low++;
      const look = l.exempt && l.exempt !== 'disabled';
      if (l.ok && !look && !args.includes('--all')) continue;
      const { left, top, right, bottom } = l.box;
      console.log(
        `${relative('.', file)} ${left},${top}-${right},${bottom}: ${l.pair} ${l.ratio.toFixed(2)}:1` +
          (l.exempt ? ` (${l.exempt})` : l.ok ? '' : `, needs ${l.least}:1`),
      );
    }
  }
  console.log(`contrast: ${files.length} screenshots, ${checked} lines of text, ${low} to fix`);
  process.exitCode = low ? 1 : 0;
}
