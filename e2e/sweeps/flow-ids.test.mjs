import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  appIds,
  check,
  envValues,
  expandId,
  fitsTemplate,
  flowIds,
  known,
  repoIds,
} from './flow-ids.mjs';

const ids = appIds([
  '<Card testID="home-first-spend">',
  '<ChipGroup testID="quiz-city" />',
  '<AmountInput testID={`quiz-${field}`} />',
  '<Card testID={`goal-${goal.id}`} />',
  "<Switch testID={`privacy-consent-${type.replace(/_/g, '-')}-switch`} />",
]);

test('exact IDs and component suffixes pass', () => {
  assert.equal(known('home-first-spend', ids), true);
  assert.equal(known('quiz-city-Pune', ids), true);
  assert.equal(known('quiz-salary-box', ids), true);
  assert.equal(known('quiz-emis-chips-zero', ids), true);
  // Chip values can be snake_case ids (category eating_out, goal tile new_phone).
  assert.equal(known('quiz-city-eating_out', ids), true);
});

test('unknown IDs fail', () => {
  // A template plus a chip-style suffix: `goal-${goal.id}` must not admit "goal-suggested-start".
  assert.equal(known('goal-suggested-start', ids), false);
  assert.equal(known('home-frist-spend', ids), false);
  assert.equal(known('reveal-save', ids), false);
  assert.equal(known('quiz-salary-box-extra', ids), false);
});

test('templates match one word per gap, with no hyphens', () => {
  assert.equal(fitsTemplate(['quiz-', ''], 'quiz-salary'), true);
  assert.equal(fitsTemplate(['quiz-', ''], 'quiz-'), false);
  assert.equal(fitsTemplate(['quiz-', ''], 'quiz-salary-box'), false);
  assert.equal(fitsTemplate(['plan-', '-', ''], 'plan-step-3'), true);
  assert.equal(fitsTemplate(['level-step-', ''], 'level-step-12'), true);
  assert.equal(fitsTemplate(['level-step-', ''], 'level-stop-1'), false);
});

test('a template gap filled by a hyphenating replace takes hyphenated values', () => {
  assert.equal(known('privacy-consent-parser-improvement-switch', ids), true);
  assert.equal(known('privacy-consent-marketing-switch', ids), true);
  // Still whole words: no empty, leading, trailing or doubled hyphens, and the suffix must match.
  assert.equal(known('privacy-consent--switch', ids), false);
  assert.equal(known('privacy-consent-parser--improvement-switch', ids), false);
  assert.equal(known('privacy-consent-parser-improvement', ids), false);
  // Other gaps stay one word.
  assert.equal(known('goal-trip-fund', ids), false);
});

test('only a replace that writes hyphens marks a gap', () => {
  const t = appIds([
    "<X testID={`a-${s.replace(/_/g, '-')}-b`} />",
    '<X testID={`c-${s.replace(/_/g, "-")}`} />',
    "<X testID={`d-${s.replace(/:/g, '')}`} />",
  ]).templates;
  assert.deepEqual(t[0], { parts: ['a-', '-b'], hyphens: [true] });
  assert.deepEqual(t[1], { parts: ['c-', ''], hyphens: [true] });
  assert.deepEqual(t[2], { parts: ['d-', ''], hyphens: [false] });
  assert.equal(fitsTemplate(['a-', '-b'], 'a-x-y-b', [true]), true);
  assert.equal(fitsTemplate(['a-', '-b'], 'a-x-y-b'), false);
  assert.equal(fitsTemplate(['a', ''], 'a-x', [true]), false);
  assert.equal(fitsTemplate(['a-', ''], 'a-x-', [true]), false);
});

test('a replace that writes a hyphen from a callback marks a gap too', () => {
  // ReferralScreen: `finishingSetup` → `invite-status-finishing-setup`.
  const camel = appIds([
    '<InfoRow testID={`invite-status-${s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`} />',
  ]);
  assert.deepEqual(camel.templates, [{ parts: ['invite-status-', ''], hyphens: [true] }]);
  assert.equal(known('invite-status-finishing-setup', camel), true);
  assert.equal(known('invite-status-joined', camel), true);
  assert.equal(known('invite-status-', camel), false);
  assert.equal(known('invite-state-joined', camel), false);
});

test('a pattern ID passes when it fits a template with a record id and matches no exact ID', () => {
  // Rows keyed by a server or outbox id (uuid) or a cycle start (date) can only be picked by pattern.
  assert.equal(known('goal-[0-9a-f]{8}-[0-9a-f-]+', ids), true);
  // Matches no template: an unknown prefix.
  assert.equal(known('gaol-[0-9a-f]{8}-[0-9a-f-]+', ids), false);
  // Also matches an exact ID, so Maestro could tap the wrong element.
  assert.equal(known('home-.+', ids), false);
  // Not a valid pattern.
  assert.equal(known('goal-[0-9a-f', ids), false);
});

test("a template that is the component's own testID plus a suffix takes any exact ID", () => {
  const own = appIds([
    '<OtpForm testID="export-otp" />',
    '<TextField testID={`${props.testID}-send-code`} />',
    '<View testID={`${testID}-back`} />',
    '<Card testID="faq-screen" />',
  ]);
  assert.equal(known('export-otp-send-code', own), true);
  assert.equal(known('faq-screen-back', own), true);
  assert.equal(known('export-oops-send-code', own), false);
  assert.equal(known('-send-code', own), false);
});

const defined = appIds([
  [
    'export function Seg({ testID }: P) {',
    '  return (',
    '    <View>',
    '      {options.map((o) => (',
    '        <Pressable key={o.value} testID={testID ? `${testID}-${o.value}` : undefined} />',
    '      ))}',
    '    </View>',
    '  );',
    '}',
    'export function Amount(props: P) {',
    '  return (',
    '    <View>',
    '      <TextInput testID={`${props.testID}-box`} />',
    '      <Slider testID={`${props.testID}-slider`} />',
    '    </View>',
    '  );',
    '}',
    'export function Wrap({ testID }: P) {',
    '  return <Seg<string> options={o} testID={testID} />;',
    '}',
    'export function Panel({ testID }: P) {',
    '  return <View testID={testID} />;',
    '}',
  ].join('\n'),
  [
    'function Screen() {',
    '  return (',
    '    <View>',
    '      <Seg testID="spends-segment" />',
    '      <Amount testID="emi-amount" />',
    '      <Wrap testID="goal-tile" />',
    '      <Panel testID="home-card" />',
    '      <Amount testID={`quiz-${field}`} />',
    '    </View>',
    '  );',
    '}',
  ].join('\n'),
]);

test('an ID given to a defined component passes only in the forms it renders', () => {
  // Seg renders `<id>-<value>` only: the bare ID is never on screen.
  assert.equal(known('spends-segment', defined), false);
  assert.equal(known('spends-segment-activity', defined), true);
  // Amount renders `<id>-box` and `<id>-slider` only, not the loose `-chips-<value>`.
  assert.equal(known('emi-amount', defined), false);
  assert.equal(known('emi-amount-box', defined), true);
  assert.equal(known('emi-amount-slider', defined), true);
  assert.equal(known('emi-amount-chips-zero', defined), false);
  // A template ID on a defined component takes the same suffixes.
  assert.equal(known('quiz-salary', defined), false);
  assert.equal(known('quiz-salary-box', defined), true);
});

test('a component that forwards its testID renders the forms of the one it forwards to', () => {
  assert.equal(known('goal-tile', defined), false);
  assert.equal(known('goal-tile-trip', defined), true);
});

test('a component that renders its testID as given passes the bare ID, and no loose suffix', () => {
  assert.equal(known('home-card', defined), true);
  assert.equal(known('home-card-extra', defined), false);
});

test("the app's own components: the IDs the screenshot pass tripped on", () => {
  const app = repoIds();
  assert.equal(known('spends-segment', app), false);
  assert.equal(known('spends-segment-activity', app), true);
  assert.equal(known('emi-amount', app), false);
  assert.equal(known('emi-amount-box', app), true);
  // goal-tile (ChipGroup) is rendered only as goal-tile-<value>, but `goal-${goal.id}` elsewhere
  // could show "goal-tile", so only the suffixed form is checked here.
  assert.equal(known('goal-tile-trip', app), true);
  assert.equal(known('category-eating_out', app), true);
  assert.equal(known('you-log-out-sheet', app), true);
});

test('an ID in an object prop passes as written, with no loose suffix', () => {
  const objects = appIds([
    `function GoalCard() {
  return (
    <GoalProgress
      addMoney={{ onPress, offline, testID: 'spends-goal-add' }}
      other={{ testID: \`goal-add-\${goal.id}\` }}
    />
  );
}`,
    'interface Props { addMoney?: { testID: string } }',
  ]);
  assert.equal(known('spends-goal-add', objects), true);
  assert.equal(known('goal-add-[0-9a-f]{8}-[0-9a-f-]+', objects), true);
  assert.equal(known('spends-goal-add-box', objects), false);
  assert.equal(known('string', objects), false);
});

test('an ID picked by a condition passes in each of its values, and the compared words do not', () => {
  const ids = appIds([
    "<Svg testID={earned ? 'badge-icon' : 'badge-lock'} />",
    "<View testID={base ? (kind === 'plain' ? 'rings-empty' : 'rings-built') : undefined} />",
  ]);
  for (const id of ['badge-icon', 'badge-lock', 'rings-empty', 'rings-built'])
    assert.equal(known(id, ids), true, id);
  assert.equal(known('plain', ids), false);
});

test('an ID read from a table in the same file passes for each row, and only those', () => {
  const ids = appIds([
    "const BANNERS: Record<Kind, string> = {\n  deleted: 'banner-deleted',\n  out: 'banner-out',\n};\n" +
      "const NAMES = { a: 'not-an-id' };\n" +
      'function Banner({ kind }) {\n  return <View testID={BANNERS[kind]} />;\n}\n',
  ]);
  assert.equal(known('banner-deleted', ids), true);
  assert.equal(known('banner-out', ids), true);
  assert.equal(known('not-an-id', ids), false);
});

test("a component's default testID passes where none is given", () => {
  const ids = appIds([
    "export function Coin({ size, testID = 'coin-glyph' }) {\n  return <View testID={testID} />;\n}\n",
  ]);
  assert.equal(known('coin-glyph', ids), true);
});

test('reads id lines from a flow', () => {
  assert.deepEqual(flowIds("- tapOn:\n    id: reveal-save\n- assertVisible:\n    id: 'plan'\n"), [
    { id: 'reveal-save', line: 2 },
    { id: 'plan', line: 4 },
  ]);
});

test('collects env values that flows pass', () => {
  const vars = envValues([
    "env:\n  TEST_PHONE: '9000000001'\n",
    '- runFlow:\n    file: q.yaml\n    env:\n      FAMILY_HEALTH: na\n',
    '    env:\n      FAMILY_HEALTH: unknown # J3\n',
  ]);
  assert.deepEqual([...vars.get('FAMILY_HEALTH')], ['na', 'unknown']);
  assert.deepEqual([...vars.get('TEST_PHONE')], ['9000000001']);
});

test('an id with ${NAME} expands to every value passed for NAME', () => {
  const vars = new Map([['F', new Set(['na', 'unknown'])]]);
  assert.deepEqual(expandId('quiz-familyHealth-${F}', vars), {
    ids: ['quiz-familyHealth-na', 'quiz-familyHealth-unknown'],
    unset: [],
  });
  assert.deepEqual(expandId('plain', vars), { ids: ['plain'], unset: [] });
  assert.deepEqual(expandId('x-${NOPE}', vars), { ids: [], unset: ['NOPE'] });
});

test('every flow in the repo uses known IDs', () => {
  const { flows, findings } = check();
  assert.ok(flows > 0);
  assert.deepEqual(findings, []);
});
