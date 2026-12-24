/**
 * Every control on every screen has the role, name, value and state that accessibility.md §3 to §5
 * asks for, and every amount is read as rupees in words (day seven, lane A). The table is
 * `testing/control-table.ts`; the rules below hold for every line of it.
 */
import { auditA11y } from '@/core/testing/a11y-audit';
import { CONTROL_ROLES, controls } from '@/core/testing/controls';

import { CONTROL_TABLE } from './testing/control-table';
import { endEveryScreen, everyScreen, show, startEveryScreen } from './testing/every-screen';

// The app has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): { readFileSync(path: string, encoding: 'utf8'): string };
declare const __dirname: string;
const { readFileSync } = require('node:fs');

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: async () => ({ granted: true, canAskAgain: true }),
}));

/** Its rows are the packages in the build, so only their shape is checked. */
const LICENCES = 'P-Licences';
/** The share card is a picture of fixed size, so its words don't grow (accessibility.md §7). */
const PICTURE = /^cut: /;

describe('on the screen', () => {
  beforeEach(startEveryScreen);
  afterEach(endEveryScreen);

  it.each(everyScreen)('%s', async (name, s) => {
    await show(s);
    const heard = controls();
    if (name === LICENCES) {
      expect(heard[0]).toBe('button: Back');
      expect(heard.slice(1).filter((c) => !/^button: .+, .+$/.test(c))).toEqual([]);
    } else expect(heard).toEqual(CONTROL_TABLE[name]);
    const found = auditA11y();
    expect(name === 'P-Share, money type' ? found.filter((f) => !PICTURE.test(f)) : found).toEqual(
      [],
    );
  });
});

describe('the table', () => {
  const lines = Object.entries(CONTROL_TABLE).flatMap(([name, all]) =>
    all.map((line) => ({ name, line, role: line.slice(0, line.indexOf(': ')) })),
  );
  const broken = (rule: (l: (typeof lines)[number]) => boolean) =>
    lines.filter((l) => !rule(l)).map(({ name, line }) => `${name} · ${line}`);

  it('has every screen, and no other', () => {
    expect([...Object.keys(CONTROL_TABLE), LICENCES].sort()).toEqual(
      everyScreen.map(([name]) => name).sort(),
    );
  });

  it('uses only roles the doc lists (§3.1), and a box of text', () => {
    const doc = readFileSync(`${__dirname}/../../../../docs/design/accessibility.md`, 'utf8');
    const listed = /`accessibilityRole` \(([^)]+)\)/.exec(doc)![1]!.split(', ');
    for (const role of CONTROL_ROLES)
      expect(listed.some((r) => r === role || r.startsWith(`${role} for `))).toBe(true);
    expect(broken(({ role }) => role === 'field' || CONTROL_ROLES.some((r) => r === role))).toEqual(
      [],
    );
  });

  it('names every control', () => {
    expect(broken(({ line }) => !line.includes('NO LABEL'))).toEqual([]);
  });

  it('never names the role or the gesture (§3.2 rule 2)', () => {
    expect(
      broken(({ line }) => {
        const name = line.slice(line.indexOf(': ') + 2);
        return !/\b(?:button|checkbox|radio|switch|tab|link|double tap|tap to|swipe)\b/i.test(name);
      }),
    ).toEqual([]);
  });
  // "Home & bills slider": reading-order.test.tsx expects the word today, so it waits for the owner.
  it.todo('a slider’s name leaves out "slider" (§3.2 rule 2)');

  it('reads amounts as rupees in words, never digits (§4)', () => {
    // A box holds what was typed; its name says the amount in words beside it.
    const said = (line: string) => line.replace(/^(field: .*?) = [\d,.]+/, '$1');
    expect(broken(({ line }) => !/₹|\bRs\b|\d[\d,.]* (?:rupees?|paise)/.test(said(line)))).toEqual(
      [],
    );
    for (const { line } of lines.filter((l) => /^field: .* = \d[\d,]{3,}/.test(l.line)))
      expect(line).toMatch(/rupees = /);
  });

  it('says how much a slider holds in words', () => {
    expect(
      broken(
        ({ role, line }) =>
          role !== 'adjustable' || !/ = [\d,]+(?: |$)/.test(line) || / percent/.test(line),
      ),
    ).toEqual([]);
  });

  it('never says a score, a rank or a level number (§3.2 rule 5)', () => {
    expect(
      broken(
        ({ line }) => !/\b(?:level|rank|score|ring) \d|\b\d+ (?:of|out of|\/) 20\b/i.test(line),
      ),
    ).toEqual([]);
  });
});
