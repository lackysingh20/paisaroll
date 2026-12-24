/**
 * The longest name a member can type fits everywhere it is shown, at the largest text a phone offers
 * (day six, lane A; docs/design/accessibility.md §7). Goal and bill names 30 characters, a person's
 * name 50 (packages/contracts), an entry's note 40 (offline-sync.md). Categories are a fixed list
 * (categories.md), so none is typed.
 */
import { act, screen, userEvent } from '@testing-library/react-native';
import { getDocumentAsync } from 'expo-document-picker';
import { Dimensions } from 'react-native';

import { platformFetch } from '@/core/api/platform-fetch';
import { cutText, enlarge, LARGEST } from '@/core/testing/largest-text';
import { layOut } from '@/core/testing/narrow';

import { createMemoryOutbox, resetEntriesOutboxForTests } from './spends/testing/memory-outbox';
import { endEveryScreen, everyScreen, show, startEveryScreen } from './testing/every-screen';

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
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));

const NAMES = [
  ['words', (n: number) => 'My parents’ wedding anniversary in Thiruvananthapuram'.slice(0, n)],
  ['one word of the widest letter', (n: number) => 'W'.repeat(n)],
] as const;
const LONGEST: [RegExp, number][] = [
  [/^\/me$/, 50],
  [/^\/(goals|bills|tracker|checkins|insights|statements)/, 30],
];

/** `body`, with every `name` in it as long as it can be. */
function rename(body: unknown, to: string): unknown {
  if (Array.isArray(body)) return body.map((b) => rename(b, to));
  if (body === null || typeof body !== 'object') return body;
  return Object.fromEntries(
    Object.entries(body).map(([k, v]) => [
      k,
      k === 'name' && typeof v === 'string' ? to : rename(v, to),
    ]),
  );
}

const fetchMock = platformFetch as jest.Mock;
const settle = () => act(async () => void jest.advanceTimersByTime(1_000));
const press = async (...targets: string[]) => {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  for (const target of targets) {
    const found = /^[a-z0-9-]+$/.test(target)
      ? await screen.findAllByTestId(target)
      : await screen.findAllByRole('button', { name: target });
    await user.press(found[0]!);
    await settle();
  }
};
const type = async (id: string, text: string) => {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  await user.clear(await screen.findByTestId(id));
  await user.type(screen.getByTestId(id), text);
  await settle();
};

/** Not cut: the same known few as largest-text.test.tsx. */
const NOT_CUT = [
  /^scale: .* in share-card$/,
  /^wide: entry-.*-actions$/,
  /^wide: SMTWTFS.* in loaded-content$/,
];
/** What is cut or runs over, and any words given less room than one of their letters. */
function findings(): string[] {
  const { sizes } = layOut();
  const { fontScale } = Dimensions.get('window');
  const crushed = [...sizes]
    .filter(([n, s]) => n.type === 'Text' && s.h > 0 && s.w < 12 * fontScale && NAMED(n))
    .map(([n]) => `crushed: ${String(n.props.testID ?? n.children.join(''))}`);
  return [...cutText(), ...crushed].filter((f) => !NOT_CUT.some((known) => known.test(f)));
}
let typed: string[] = [];
const NAMED = (n: NonNullable<typeof screen.root>) =>
  typed.some((t) =>
    n.children
      .filter((c) => typeof c === 'string')
      .join('')
      .includes(t),
  );
const shown = () => typed.some((t) => JSON.stringify(screen.toJSON()).includes(t));

/** Where a name is on the screen, and must be seen there: what opens after the screen itself. */
const OPENED: [string, string, () => Promise<unknown>][] = [
  ['P-Bills, Mark paid', 'P-Bills', () => press('bill-mark-paid')],
  ['P-GoalDetail, Delete', 'P-GoalDetail', () => press('Delete')],
  ['P-BillEdit, Delete', 'P-BillEdit, edit', () => press('Delete')],
  ['P-AddSheet, the goals', 'P-AddSheet', () => press('add-goal')],
  [
    'P-GoalEdit, a name of your own',
    'P-GoalEdit, new',
    async () => {
      await press('goal-tile-other');
      await type('goal-name', typed[1]!);
    },
  ],
  ['P-BillEdit, new', 'P-BillEdit, new', () => type('bill-name', typed[1]!)],
  [
    'P-StmtUpload, the file',
    'P-StmtUpload',
    async () => {
      (getDocumentAsync as jest.Mock).mockResolvedValue({
        canceled: false,
        assets: [
          { uri: 'file:///s.pdf', name: `${typed[0]}.pdf`, size: 9, mimeType: 'application/pdf' },
        ],
      });
      await press('statement-choose');
    },
  ],
];

/** The screens that show a name as it opens; one added here or lost from here fails. */
const SHOW_ONE = [
  'P-Spends',
  'P-Bills',
  'P-BillEdit, edit',
  'P-Goals',
  'P-GoalDetail',
  'P-GoalDetail, emergency',
];

describe.each(LARGEST)('at %s', (_, fontScale) => {
  describe.each(NAMES)('with %s', (_kind, of) => {
    let putBack: () => void;
    beforeEach(async () => {
      putBack = enlarge(fontScale);
      await startEveryScreen();
      typed = [of(50), of(30), of(40)];
      const outbox = createMemoryOutbox({ now: () => Date.now() });
      const on = { entryDate: '2026-12-10', source: 'manual' } as const;
      const note = of(40);
      outbox.createEntry({
        type: 'expense',
        amountPaise: 25_000,
        category: 'food',
        note,
        ...on,
      });
      outbox.createEntry({ type: 'income', amountPaise: 50_000, incomeKind: 'gift', note, ...on });
      resetEntriesOutboxForTests(outbox);
      const before = fetchMock.getMockImplementation()!;
      fetchMock.mockImplementation(async (req: Request) => {
        const res = (await before(req)) as Response;
        const longest = LONGEST.find(([path]) => path.test(new URL(req.url).pathname));
        if (!longest || res.status !== 200) return res;
        return Response.json(rename(await res.json(), of(longest[1])));
      });
    });
    afterEach(async () => {
      await endEveryScreen();
      putBack();
    });

    it.each(everyScreen)('%s', async (name, s) => {
      await show(s);
      expect(findings()).toEqual([]);
      if (SHOW_ONE.includes(name)) expect(shown()).toBe(true);
    });
    it.each(OPENED)('%s', async (_name, on, opener) => {
      await show(everyScreen.find(([n]) => n === on)![1]);
      await opener();
      expect(shown()).toBe(true);
      expect(findings()).toEqual([]);
    });
  });
});
