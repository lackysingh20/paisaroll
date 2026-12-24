/**
 * "Needs internet" (screens.md legend, O: an action that needs the server is off, with the reason),
 * at the spots `screen-states.test.tsx` doesn't open: questions asked over a screen, the tabs' empty
 * cards, and a refusal the phone didn't see coming.
 */
import { act, screen, userEvent } from '@testing-library/react-native';
import * as Network from 'expo-network';

import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';

import { endEveryScreen, EVERY_SCREEN, show, startEveryScreen } from './testing/every-screen';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const fetchMock = platformFetch as jest.Mock;
beforeEach(startEveryScreen);
afterEach(endEveryScreen);

const settle = () => act(async () => void jest.advanceTimersByTime(3_000));
const open = (id: string) => show(EVERY_SCREEN.find((s) => s.id === id)!);
async function press(...ids: string[]) {
  for (const id of ids) {
    const [button] = await screen.findAllByTestId(id);
    await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(button!);
    await settle();
  }
}
const noAnswer = () =>
  fetchMock.mockImplementation(async () => {
    throw new TransportError('network');
  });
/** The phone knows it has no connection. */
async function goOffline() {
  noAnswer();
  await act(async () =>
    (Network.addNetworkStateListener as jest.Mock).mock.calls.forEach(([told]) =>
      told({ isConnected: false, isInternetReachable: false }),
    ),
  );
  await settle();
}
const reasons = () => screen.queryAllByText('Needs internet').length;

it('P-Bills, paying a bill: Mark as paid is off, and says why', async () => {
  await open('P-Bills');
  await press('bill-mark-paid', 'mark-paid-one-by-one-no');
  expect(screen.getByTestId('mark-paid-confirm')).toBeEnabled();
  expect(reasons()).toBe(0);
  await goOffline();
  expect(screen.getByTestId('mark-paid-confirm')).toBeDisabled();
  expect(screen.getByTestId('mark-paid-sheet')).toHaveTextContent(/Needs internet/);
});

it('P-Themes, buying one: the sheet’s button is off, and says why', async () => {
  await open('P-Themes');
  await press('rewards-theme-buy-sunset');
  expect(screen.getByTestId('rewards-theme-confirm')).toBeEnabled();
  expect(reasons()).toBe(0);
  await goOffline();
  expect(screen.getByTestId('rewards-theme-confirm')).toBeDisabled();
  expect(screen.getByTestId('rewards-theme-sheet')).toHaveTextContent(/Needs internet/);
});

it('P-Themes, no answer to Buy on a phone that thinks it is online: the same words', async () => {
  await open('P-Themes');
  await press('rewards-theme-buy-sunset');
  noAnswer();
  await press('rewards-theme-confirm');
  expect(screen.getByTestId('rewards-theme-sheet')).toHaveTextContent(/Needs internet/);
});

it.each([
  ['Set a goal', 'spends-set-goal', '/goals', { goals: [] }],
  ['Add a bill', 'upcoming-bills-add', '/bills', { bills: [] }],
])('P-Spends with none yet, %s: off, and its name says why', async (_what, id, path, empty) => {
  const before = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (req: Request) =>
    new URL(req.url).pathname === path ? Response.json(empty) : before(req),
  );
  await show({ ...EVERY_SCREEN.find((s) => s.id === 'P-Spends')!, ready: id });
  await settle();
  expect(screen.getByTestId(id)).toBeEnabled();
  expect(screen.getByTestId(id)).not.toHaveAccessibleName(/Needs internet/);
  await goOffline();
  expect(screen.getByTestId(id)).toBeDisabled();
  expect(screen.getByTestId(id)).toHaveAccessibleName(/, Needs internet$/);
});
