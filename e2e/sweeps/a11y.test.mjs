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

test('a live region alone is silent on iOS: the file must announce too', () => {
  const live = '<Text accessibilityLiveRegion="polite">{line}</Text>';
  assert.deepEqual(rules(live), ['ios-silent']);
  assert.deepEqual(rules(`useAnnounce(line);\n${live}`), []);
  assert.deepEqual(rules(`AccessibilityInfo.announceForAccessibility(line);\n${live}`), []);
  assert.deepEqual(rules('<Text accessibilityLiveRegion="none">{left}</Text>'), []);
});

test('a load or save error in plain text is announced by nothing', () => {
  assert.deepEqual(
    rules(
      "<Text variant=\"body\">\n  {t(state.kind === 'offline' ? 'offline' : 'error')}\n</Text>",
    ),
    ['silent-error'],
  );
  assert.deepEqual(
    rules("<StatusText text={t(state.kind === 'offline' ? 'offline' : 'error')} />"),
    [],
  );
  assert.deepEqual(rules("<Text>{t('title')}</Text>\n<Button label={t('error')} />"), []);
});

test('error text needs an icon, not only its colour', () => {
  assert.deepEqual(rules('<Text color="error">{line}</Text>'), ['colour-only']);
  assert.deepEqual(rules('<Icon name="error" size={16} />\n<Text color="error">{x}</Text>'), []);
});

test('text grows with the phone’s setting and isn’t cut', () => {
  assert.deepEqual(rules('<Text allowFontScaling={false}>{x}</Text>'), ['text-scale']);
  assert.deepEqual(rules('<Text maxFontSizeMultiplier={1.3}>{x}</Text>'), ['text-scale']);
  assert.deepEqual(rules('<Text numberOfLines={1}>{x}</Text>'), ['cut-text']);
  assert.deepEqual(rules('<Text numberOfLines={large ? undefined : 1}>{x}</Text>'), []);
});

test('only the icon font and the share picture keep their own text size', () => {
  const src = '<Text maxFontSizeMultiplier={1.3}>{x}</Text>';
  const at = (rel) => check(src, rel).map((f) => f.rule);
  assert.deepEqual(at('apps/mobile/src/features/insights/ShareScreen.tsx'), []);
  assert.deepEqual(at('packages/ui/src/Icon.tsx'), []);
  assert.deepEqual(at('apps/mobile/src/features/insights/GradeScreen.tsx'), ['text-scale']);
});

test('what is hidden is hidden on both platforms', () => {
  const android = 'importantForAccessibility="no-hide-descendants"';
  assert.deepEqual(rules(`<View ${android}><Text>x</Text></View>`), ['hidden-one-platform']);
  assert.deepEqual(rules('<View accessibilityElementsHidden />'), ['hidden-one-platform']);
  assert.deepEqual(rules(`<View accessibilityElementsHidden ${android} />`), []);
  assert.deepEqual(rules(`<Switch accessible={false} ${android} />`), []);
  assert.deepEqual(rules('<Text importantForAccessibility="no">₹</Text>'), ['hidden-one-platform']);
  assert.deepEqual(rules('<Text accessible={false} importantForAccessibility="no">₹</Text>'), []);
});

test('inside one accessible element, iOS already skips the parts', () => {
  const part = '<View importantForAccessibility="no-hide-descendants" />';
  const row = '<Pressable accessibilityRole="button" accessibilityLabel={l}>';
  assert.deepEqual(rules(`${row}<View>${part}</View></Pressable>`), []);
  assert.deepEqual(rules(`<View accessible accessibilityLabel={l}><View />${part}</View>`), []);
  assert.deepEqual(rules(`${row}<View /></Pressable>${part}`), ['hidden-one-platform']);
});

test('a skeleton says that it is loading', () => {
  assert.deepEqual(rules('<SkeletonBlock height={80} />'), ['silent-skeleton']);
  assert.deepEqual(rules('<Loaded skeleton={<SkeletonBlock height={80} />}>{x}</Loaded>'), []);
});

test('the app presses through the kit’s Pressable, which draws the focus ring', () => {
  const src = "import { Pressable, View } from 'react-native';";
  const at = (rel) => check(src, rel).map((f) => f.rule);
  assert.deepEqual(at('apps/mobile/src/features/goals/GoalsScreen.tsx'), ['no-focus-ring']);
  assert.deepEqual(at('packages/ui/src/Card.tsx'), []);
  const kit = "import { Pressable } from '@paisaroll/ui';\nimport { View } from 'react-native';";
  assert.deepEqual(
    check(kit, 'apps/mobile/src/features/goals/GoalsScreen.tsx').map((f) => f.rule),
    [],
  );
});

test('nested: a control inside one that is read as one (4.1.2, 2.1.1)', () => {
  const NAMED = 'accessibilityRole="button" accessibilityLabel="x"';
  const nested = (src) => rules(src).filter((r) => r === 'nested');
  assert.deepEqual(
    nested(`<Card onPress={go}><ProvisionalChip label="P" onPress={add} /></Card>`),
    ['nested'],
  );
  assert.deepEqual(
    nested(`<Pressable ${NAMED}><View><Button label="Add" onPress={add} /></View></Pressable>`),
    ['nested'],
  );
  assert.deepEqual(nested(`<View accessible><IconButton label="Add" /></View>`), ['nested']);
  // Beside it, words only, or not a stop of its own.
  assert.deepEqual(nested(`<Card><Button label="Add" /></Card>`), []);
  assert.deepEqual(nested(`<Card onPress={go}><ProvisionalChip label="P" /></Card>`), []);
  assert.deepEqual(nested(`<Pressable ${NAMED} /><Button label="Add" />`), []);
  assert.deepEqual(
    nested(`<Pressable ${NAMED}><Pressable accessible={false} onPress={go} /></Pressable>`),
    [],
  );
});
