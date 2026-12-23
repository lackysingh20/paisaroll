// Owner decision E28 (conflict-log 107): the events generator emits exact value types, so
// `pnpm typecheck` catches a value events.md doesn't list (drift audit, analytics rows 8 and 9).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseCatalogue } from './events-catalogue.mjs';

const doc = (rows) =>
  `## 4. Event catalogue\n\n| Event | Src | When | Properties |\n|---|---|---|---|\n${rows.join('\n')}\n\n## 5. KPIs\n`;

test('a property whose brackets list only codes gets exactly those values', () => {
  const [[name, props]] = parseCatalogue(
    doc([
      '| `freeze_purchase_failed` | c | Purchase blocked | `reason` (`max_held`, `insufficient_coins`, `offline`) |',
    ]),
  );
  assert.equal(name, 'freeze_purchase_failed');
  assert.deepEqual(props, [
    { name: 'reason', values: ['max_held', 'insufficient_coins', 'offline'] },
  ]);
});

test('"list:" makes an array of those values', () => {
  const [[, props]] = parseCatalogue(
    doc([
      '| `quiz_step_completed` | c | Step done | `step` (1–5), `input_methods` (list: `slider`, `box`, `chip`) |',
    ]),
  );
  assert.deepEqual(props, [
    { name: 'step' },
    { name: 'input_methods', values: ['slider', 'box', 'chip'], list: true },
  ]);
});

test('notes, ranges and mixed text leave the value open', () => {
  const [[, props]] = parseCatalogue(
    doc([
      '| `screen_viewed` | c | Shown | `screen_id`, `entry` (previous screen_id or `push`/`deep_link`), `notification_id` (if push) |',
    ]),
  );
  assert.deepEqual(props, [{ name: 'screen_id' }, { name: 'entry' }, { name: 'notification_id' }]);
});

test('server rows are left out', () => {
  assert.deepEqual(
    parseCatalogue(doc(['| `goal_deposit_added` | s | Deposit | `amount_band` |'])),
    [],
  );
});
