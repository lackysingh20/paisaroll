import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { report } from '../fixtures/failed-flow.mjs';

/** A Maestro 2.14.0 output folder for one flow, as `--test-output-dir` leaves it. */
function output(flow, { commands, files = {}, log = '' }) {
  const dir = mkdtempSync(join(tmpdir(), 'failed-flow-'));
  const run = join(dir, '2026-12-24_035118', flow);
  for (const sub of ['logs', 'screenshots', 'screen-hierarchy'])
    mkdirSync(join(run, sub), { recursive: true });
  if (commands) writeFileSync(join(run, 'commands.json'), JSON.stringify(commands));
  writeFileSync(join(run, 'logs/maestro.log'), log);
  for (const [name, content] of Object.entries(files)) writeFileSync(join(run, name), content);
  return dir;
}

const step = (n, status, name, message) => ({
  command: {},
  metadata: {
    status,
    sequenceNumber: n,
    ...(message ? { error: { message } } : {}),
    ...(name
      ? {
          artifacts: [
            { type: 'SCREEN_HIERARCHY', path: `screen-hierarchy/${name}.json` },
            { type: 'SCREENSHOT', path: `screenshots/${name}.png` },
          ],
        }
      : {}),
  },
});
const screen = (id, text) =>
  JSON.stringify({
    attributes: { bounds: '[0,0][390,844]' },
    children: [
      { attributes: { 'resource-id': id, text, bounds: '[16,8][374,48]', enabled: 'true' } },
      { attributes: { accessibilityText: 'Spent, seven hundred rupees', bounds: '[0,50][9,59]' } },
    ],
  });

test('prints the failed step, the screen it saw and its picture', () => {
  const dir = output('Earned badge', {
    commands: [
      step(1, 'COMPLETED'),
      step(2, 'FAILED', 'step-003-assertCondition-x', 'Assertion is false: id: x is visible'),
    ],
    files: {
      'screen-hierarchy/step-003-assertCondition-x.json': screen('rewards-balance', '75 coins'),
      'screenshots/step-003-assertCondition-x.png': 'the picture',
    },
  });
  const text = report('earned-badge', dir);
  assert.match(text, /Earned badge: Assertion is false: id: x is visible/);
  assert.match(text, /rewards-balance \| 75 coins \| {2}\| \[16,8\]\[374,48\] \| enabled=true/);
  assert.match(text, /Spent, seven hundred rupees/);
  assert.ok(text.includes(Buffer.from('the picture').toString('base64')));
});

test('leaves out what an optional step looked for in vain', () => {
  const dir = output('J7 monthly read', {
    commands: [
      step(1, 'WARNED', 'step-002-tapOnElement-home-analytics-not-now', 'Element not found'),
      step(2, 'FAILED', 'step-009-assertCondition-y', 'Assertion is false: id: y is visible'),
    ],
    files: {
      'screen-hierarchy/step-002-tapOnElement-home-analytics-not-now.json': screen('home', 'Hi'),
      'screen-hierarchy/step-009-assertCondition-y.json': screen('monthly-read', 'Your month'),
    },
  });
  const text = report('monthly-read', dir);
  assert.doesNotMatch(text, /home-analytics|Element not found|home \| Hi/);
  assert.match(text, /monthly-read \| Your month/);
});

test('a step that failed inside a subflow is printed once, with its own screen', () => {
  const failed = step(4, 'FAILED', 'step-005-tapOnElement-z', 'Element not found: id: z');
  // The caller's `runFlow` is recorded as failed too, with a picture and no hierarchy.
  const caller = step(3, 'FAILED', null, 'Element not found: id: z');
  caller.metadata.artifacts = [{ type: 'SCREENSHOT', path: 'screenshots/step-004-runFlow.png' }];
  const dir = output('J7 late entries', {
    commands: [caller, failed],
    files: {
      'screen-hierarchy/step-005-tapOnElement-z.json': screen('add-sheet', 'Add'),
      'screenshots/step-004-runFlow.png': 'the caller’s',
      'screenshots/step-005-tapOnElement-z.png': 'its own',
    },
  });
  const text = report('late-entries', dir);
  assert.equal(text.match(/Element not found: id: z/g).length, 1);
  assert.match(text, /add-sheet \| Add/);
  assert.ok(text.includes(Buffer.from('its own').toString('base64')));
});

test('with no capture (the driver died), prints the log’s errors and the picture taken after', () => {
  const dir = output('J4 held referral coins', {
    commands: null,
    log: '01:00:00.000 [ INFO] fine\n01:02:00.000 [ERROR] Device server died during deviceInfo\n',
  });
  const after = join(dir, 'after.png');
  writeFileSync(after, 'taken after');
  const text = report('held-coins', dir, after);
  assert.match(text, /J4 held referral coins: no step was recorded as failed/);
  assert.match(text, /Device server died/);
  assert.doesNotMatch(text, /fine/);
  assert.ok(text.includes(Buffer.from('taken after').toString('base64')));
});

test('says so when Maestro left no output at all', () => {
  const dir = mkdtempSync(join(tmpdir(), 'failed-flow-'));
  assert.match(report('set-up', dir), /set-up: Maestro left no output/);
  assert.match(report('set-up', join(dir, 'never-made')), /set-up: Maestro left no output/);
});
