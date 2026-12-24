/**
 * docs/product/screens.md, legend, Er: "inline message + retry". Every screen opened while the server
 * is failing says so and offers Try again, and Try again brings the screen back (day six, lane A;
 * docs/qa/conformance/screens-trace.md, gap G).
 */
import { act, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';

import { signOut } from './home/testing/signed-in-home';
import { endEveryScreen, everyScreen, startEveryScreen } from './testing/every-screen';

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

const fetchMock = platformFetch as jest.Mock;
beforeEach(startEveryScreen);
afterEach(endEveryScreen);

const settle = () => act(async () => void jest.advanceTimersByTime(3_000));
const SAYS = /went wrong|^We couldn't load/;
const said = () => screen.queryAllByText(SAYS).length;
const again = () => screen.queryAllByRole('button', { name: 'Try again' });

/**
 * Complete without the server's answer: they open from what is on the phone, or have nothing to read.
 * A screen that starts to need the server fails here until it says so.
 */
const NEEDS_NOTHING = [
  'P-Intro',
  'P-Welcome',
  'P-Phone',
  'P-OTP',
  'P-Consent',
  'P-Name',
  'P-Quiz1',
  'P-Quiz2',
  'P-Quiz3',
  'P-Quiz4',
  'P-Quiz5',
  'P-Reveal',
  'P-HowCalc',
  'P-AddSheet',
  'P-Entry, spend',
  'P-Entry, income',
  'P-Entry, its dates',
  'P-VoiceText, empty',
  'P-VoiceText, read',
  'P-Balance',
  'P-EntryList',
  'P-StmtUpload',
  'P-StmtPattern',
  'P-BillEdit, new',
  'P-GoalEdit, new',
  'P-Share, identity',
  'P-StreakSheet', // the rules; the member's own days and freezes are left out
  'P-PhoneChange',
  'P-Export',
  'P-Delete',
  'P-Help',
  'P-FAQ',
  'P-Legal',
  'P-Licences',
  'P-EMI',
];
/** Shows its "find your money type" words: screens.md lists no Er for it (a question, day six). */
const ASKED = ['P-Share, money type'];

let works: (req: Request) => Promise<Response>;
async function openFailing(s: (typeof everyScreen)[number][1]) {
  if (s.draft) await saveDraft({ answers: PARITY, step: 5, finished: true });
  if (s.signedOut) await signOut();
  await s.before?.();
  works = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (req: Request) =>
    new URL(req.url).pathname === '/config' || req.method !== 'GET'
      ? works(req)
      : Response.json({ error: { code: 'internal_error', message: '' } }, { status: 500 }),
  );
  await renderRouter('./src/app', { initialUrl: s.open as string });
  await settle();
  await settle();
}
const press = async (el: ReturnType<typeof again>[number]) => {
  await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(el);
  await settle();
};

const reads = everyScreen.filter(([n]) => !NEEDS_NOTHING.includes(n) && !ASKED.includes(n));

it.each(everyScreen.filter(([n]) => NEEDS_NOTHING.includes(n)))(
  '%s opens without the server',
  async (_, s) => {
    await openFailing(s);
    expect(screen.getByTestId(s.ready)).toBeOnTheScreen();
    expect(said()).toBe(0);
  },
);

it.each(reads)('%s says it could not load, and Try again loads it', async (_, s) => {
  await openFailing(s);
  expect(said()).toBeGreaterThan(0);
  expect(again().length).toBeGreaterThan(0);
  fetchMock.mockImplementation(works);
  await press(again()[0]!);
  expect(said()).toBe(0);
  expect(again()).toHaveLength(0);
});

it('P-Bucket, Year: says it could not load, and Try again loads it', async () => {
  await openFailing(everyScreen.find(([n]) => n === 'P-Bucket')![1]);
  await press(screen.getByRole('tab', { name: 'Year' }));
  expect(said()).toBe(1);
  expect(again()).toHaveLength(1);
  fetchMock.mockImplementation(works);
  await press(again()[0]!);
  expect(said()).toBe(0);
  expect(screen.getByTestId('bucket-card')).toBeOnTheScreen();
});

describe('P-Bucket, when only the category map cannot load', () => {
  const bucket = everyScreen.find(([n]) => n === 'P-Bucket')![1];
  const EMPTY = 'No spends in this bucket yet.';
  const failMap = (answer: () => Promise<Response>) => {
    works = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (req: Request) =>
      new URL(req.url).pathname === '/categories/map' ? answer() : works(req),
    );
  };
  const open = async () => {
    await renderRouter('./src/app', { initialUrl: '/insights/bucket/daily_needs' });
    await settle();
  };
  const error = async () =>
    Response.json({ error: { code: 'internal_error', message: '' } }, { status: 500 });

  it.each<[string, () => Promise<Response>, RegExp]>([
    ['a server error', error, SAYS],
    ['offline', () => Promise.reject(new TransportError('network')), /^You’re offline\. Connect/],
  ])(
    '%s: "What’s inside" says so instead of being empty, and Try again fills it',
    async (_, answer, words) => {
      failMap(answer);
      await open();
      expect(screen.getByTestId('bucket-card')).toBeOnTheScreen();
      expect(screen.queryByText(EMPTY)).toBeNull();
      expect(screen.getAllByText(words)).toHaveLength(1);
      fetchMock.mockImplementation(works);
      await press(again()[0]!);
      expect(screen.queryByText(words)).toBeNull();
      expect(again()).toHaveLength(0);
      expect(screen.getByTestId('bucket-category-food')).toBeOnTheScreen();
    },
  );

  it('Week: its total comes from the same list, so it is not ₹0 but the message, once', async () => {
    failMap(error);
    await open();
    await press(screen.getByRole('tab', { name: 'Week' }));
    expect(screen.queryByTestId('bucket-card')).toBeNull();
    expect(screen.queryByText(EMPTY)).toBeNull();
    expect(said()).toBe(1);
    fetchMock.mockImplementation(works);
    await press(again()[0]!);
    expect(screen.getByTestId('bucket-card')).toBeOnTheScreen();
  });

  it('shows the skeleton, not an empty list, while the map loads', async () => {
    let answer!: (r: Response) => void;
    failMap(() => new Promise((resolve) => (answer = resolve)));
    await open();
    expect(screen.queryByText(EMPTY)).toBeNull();
    expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
    await act(async () => answer(await error()));
    expect(said()).toBe(1);
  });

  it('says it once when nothing could load', async () => {
    await openFailing(bucket);
    expect(said()).toBe(1);
    expect(again()).toHaveLength(1);
    expect(screen.queryByText(EMPTY)).toBeNull();
  });
});
