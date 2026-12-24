import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crc32, deflateSync } from 'node:zlib';

import { colors } from '../../packages/design-tokens/src/colors.ts';
import { decodePng, judge, linesOfText, themeOf } from './contrast.mjs';

const { dark, light } = colors;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (over, under, by) =>
  '#' +
  rgb(over)
    .map((v, i) => Math.round(v * by + rgb(under)[i] * (1 - by)))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');

/** A 400 × 800 phone at 1 px a dp, painted with boxes of [left, top, width, height, colour]. */
function picture(page, ...boxes) {
  const image = { width: 400, height: 800, pixels: new Uint32Array(400 * 800) };
  const paint = (x0, y0, w, h, colour) => {
    const [r, g, b] = rgb(colour);
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) image.pixels[y * 400 + x] = (r << 16) | (g << 8) | b;
  };
  paint(0, 0, 400, 800, page);
  for (const b of boxes) paint(...b);
  return image;
}

/** A word of five letters: upright strokes with a smoothed edge on either side. */
const word = (x, y, colour, on, tall = 10) =>
  [0, 1, 2, 3, 4].flatMap((i) => [
    [x + i * 7, y, 4, tall, mix(colour, on, 0.5)],
    [x + i * 7 + 1, y, 2, tall, colour],
  ]);

const found = (image, theme) => linesOfText(image).map((l) => judge(l, theme));

test('names the tokens of a line of text, and passes a pair over 4.5:1', () => {
  const [line, ...rest] = found(picture(dark.bg, ...word(20, 100, dark.ink, dark.bg)), 'dark');
  assert.equal(rest.length, 0);
  assert.equal(line.pair, 'ink on bg');
  assert.equal(line.ok, true);
});

test('finds small text under 4.5:1, and passes the same colours on large text', () => {
  const at = (tall) =>
    found(picture(light.bg, ...word(20, 100, light.muted, light.bg, tall)), 'light');
  assert.deepEqual(
    at(10).map((l) => [l.pair, l.ok, l.least]),
    [['muted on bg', false, 4.5]],
  );
  assert.deepEqual(
    at(20).map((l) => [l.ok, l.least]),
    [[true, 3]],
  );
});

test('checks text against the surface it stands on, not the page', () => {
  const card = [20, 200, 360, 100, light['surface.lavender']];
  const lines = found(
    picture(light.bg, card, ...word(40, 240, light.primary, light['surface.lavender'])),
    'light',
  );
  assert.deepEqual(
    lines.map((l) => [l.pair, l.ok]),
    [['primary on surface.lavender', false]],
  );
});

test('two colours on one line are checked each', () => {
  const lines = found(
    picture(light.bg, ...word(20, 100, light.ink, light.bg), ...word(60, 100, '#aaaaaa', light.bg)),
    'light',
  );
  assert.deepEqual(lines.map((l) => l.ok).sort(), [false, true]);
});

test('a disabled button is exempt, faded as a whole (iOS) or label and fill (Android)', () => {
  const fill = mix(dark.primary, dark.bg, 0.38);
  const button = [20, 200, 360, 48, fill];
  for (const under of [dark.bg, fill]) {
    const label = mix(dark.onPrimary, under, 0.38);
    const [line] = found(picture(dark.bg, button, ...word(180, 220, label, fill)), 'dark');
    assert.deepEqual([line.exempt, line.ok], ['disabled', true]);
  }
});

test('leaves out the status bar, a picture, and what is behind an open sheet', () => {
  const grey = '#777777';
  const status = word(20, 10, grey, dark.bg);
  const drawing = [0, 1, 2].map((i) => [20 + i * 45, 300, 40, 40, grey]);
  assert.deepEqual(found(picture(dark.bg, ...status, ...drawing), 'dark'), []);

  // Its corners are round, which is what tells it from a keyboard.
  const sheet = [
    [20, 400, 360, 20, dark['surface.blue']],
    [0, 420, 400, 380, dark['surface.blue']],
  ];
  const lines = found(
    picture(
      dark.bg,
      ...word(20, 100, grey, dark.bg),
      ...sheet,
      ...word(20, 500, dark.ink, dark['surface.blue']),
    ),
    'dark',
  );
  assert.deepEqual(
    lines.map((l) => l.pair),
    ['ink on surface.blue'],
  );
});

test('what is above a keyboard is checked', () => {
  const keyboard = [
    [20, 500, 360, 20, '#1F1F23'],
    [0, 520, 400, 280, '#1F1F23'],
  ];
  const lines = found(picture(dark.bg, ...word(20, 100, '#777777', dark.bg), ...keyboard), 'dark');
  assert.deepEqual(
    lines.map((l) => l.ok),
    [false],
  );
});

test('a shape too faint to be words is pointed out, not failed', () => {
  const [line] = found(picture(dark.bg, ...word(20, 100, dark.tint, dark.bg)), 'dark');
  assert.equal(line.ok, true);
  assert.match(line.exempt, /look at it/);
});

test('reads a PNG with every kind of row filter, with and without alpha', () => {
  const [width, height] = [3, 5];
  for (const size of [3, 4]) {
    const plain = Array.from({ length: height }, (_, y) =>
      Uint8Array.from({ length: width * size }, (_, x) =>
        size === 4 && x % 4 === 3 ? 255 : (y * 71 + x * 37) % 256,
      ),
    );
    const rows = plain.map((row, y) =>
      Buffer.from([
        y, // Filters 0 to 4: none, left, above, average, Paeth.
        ...row.map((v, x) => {
          const a = x >= size ? row[x - size] : 0;
          const b = y ? plain[y - 1][x] : 0;
          const c = y && x >= size ? plain[y - 1][x - size] : 0;
          const [pa, pb, pc] = [a, b, c].map((n) => Math.abs(a + b - c - n));
          const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          return v - [0, a, b, (a + b) >> 1, paeth][y];
        }),
      ]),
    );
    const chunk = (type, body) => {
      const out = Buffer.alloc(body.length + 12);
      out.writeUInt32BE(body.length);
      out.write(type, 4, 'latin1');
      body.copy(out, 8);
      out.writeUInt32BE(crc32(out.subarray(4, -4)), out.length - 4);
      return out;
    };
    const head = Buffer.from([0, 0, 0, width, 0, 0, 0, height, 8, size === 4 ? 6 : 2, 0, 0, 0]);
    const file = Buffer.concat([
      Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
      chunk('IHDR', head),
      chunk('IDAT', deflateSync(Buffer.concat(rows))),
      chunk('IEND', Buffer.alloc(0)),
    ]);
    const expected = plain.flatMap((row) =>
      Array.from(
        { length: width },
        (_, x) => (row[x * size] << 16) | (row[x * size + 1] << 8) | row[x * size + 2],
      ),
    );
    assert.deepEqual([...decodePng(file).pixels], expected);
  }
});

test('the theme comes from the folder or the name', () => {
  assert.equal(themeOf('screens-ios/dark/shot-dark-20-P-Home.png'), 'dark');
  assert.equal(themeOf('shot-dark-20-P-Home.png'), 'dark');
  assert.equal(themeOf('screens-ios/light/shot-light-20-P-Home.png'), 'light');
});
