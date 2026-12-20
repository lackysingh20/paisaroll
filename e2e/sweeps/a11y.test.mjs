/** Proves the accessibility sweep. `node --test 'e2e/sweeps/*.test.mjs'`. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { check, feature, sweptFiles } from './a11y.mjs';

const rules = (src) => check(src).map((f) => f.rule);

test('a touchable needs a role and a label', () => {
  assert.deepEqual(rules('<Pressable onPress={go}><Text>Hi</Text></Pressable>'), [
    'no-role',
    'no-label',
  ]);
  assert.deepEqual(rules('<TouchableOpacity accessibilityRole="button" onPress={go} />'), [
    'no-label',
  ]);
  assert.deepEqual(rules('<TouchableHighlight accessibilityLabel={t("x")} onPress={go} />'), [
    'no-role',
  ]);
  assert.deepEqual(
    rules('<Pressable accessibilityRole="button" accessibilityLabel={label} onPress={go} />'),
    [],
  );
  assert.deepEqual(rules('<Pressable role="button" aria-label="Close" onPress={go} />'), []);
});

test('a touchable hidden from assistive tech, or with spread props, is not checked', () => {
  assert.deepEqual(rules('<Pressable onPress={close} accessible={false} />'), []);
  assert.deepEqual(rules('<Pressable {...rest} />'), []);
});

test('a shared Button needs its label; its role and size come from the component', () => {
  assert.deepEqual(rules('<Button label={t("go")} onPress={go} />'), []);
  assert.deepEqual(rules('<IconButton icon="xmark" onPress={go} />'), ['no-label']);
  assert.deepEqual(rules('<ButtonRow>x</ButtonRow>'), []);
});

test('a hard-coded size under 48 fails, after hitSlop', () => {
  const sheet = (body) =>
    `<Pressable accessibilityRole="button" accessibilityLabel="x" ${body} />\n` +
    'const styles = StyleSheet.create({ small: { height: 40, width: 40 }, big: { minHeight: 48, height: 32 }, row: { padding: 8 } });';
  assert.deepEqual(rules(sheet('style={styles.small}')), ['size-height', 'size-width']);
  assert.deepEqual(rules(sheet('style={[styles.small]} hitSlop={4}')), []);
  assert.deepEqual(rules(sheet('style={styles.small} hitSlop={{ top: 4, bottom: 4 }}')), [
    'size-width',
  ]);
  assert.deepEqual(rules(sheet('style={styles.big}')), []);
  assert.deepEqual(rules(sheet('style={styles.row}')), []);
  assert.deepEqual(rules(sheet('style={({ pressed }) => [styles.small, { opacity: 1 }]}')), [
    'size-height',
    'size-width',
  ]);
  assert.deepEqual(rules(sheet('style={{ height: 44 }}')), ['size-height']);
  assert.deepEqual(rules(sheet('style={{ height: touchTarget }}')), []);
});

test('reports the line of the touchable and ignores comments', () => {
  const found = check('// <Pressable onPress={a} />\nconst x = 1;\n<Pressable onPress={b} />');
  assert.deepEqual(
    found.map((f) => f.line),
    [3, 3],
  );
});

test('groups files by feature', () => {
  assert.equal(feature('apps/mobile/src/features/bills/ui/SwitchRow.tsx'), 'bills');
  assert.equal(feature('apps/mobile/src/core/nav/Tabs.tsx'), 'core');
  assert.equal(feature('apps/mobile/src/app/(tabs)/home.tsx'), 'app');
});

test('reads packages/ui/src as well as the app, without tests', () => {
  const files = sweptFiles();
  assert.ok(files.includes('packages/ui/src/Checkbox.tsx'));
  assert.ok(files.includes('packages/ui/src/Chip.tsx'));
  assert.ok(files.includes('apps/mobile/src/app/_layout.tsx'));
  assert.ok(!files.some((f) => /\.test\.tsx$|\/testing\//.test(f)));
});

test('groups the shared UI kit as ui', () => {
  assert.equal(feature('packages/ui/src/Chip.tsx'), 'ui');
});
