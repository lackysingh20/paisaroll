/**
 * What one keystroke and one sync draw again on Home, a new spend and All entries
 * (docs/qa/load-and-performance.md). The phone's store reads rows from its database, so each change
 * hands the screens new copies of every entry: the outbox here does the same.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import type { LocalEntry, Outbox } from '@/core/outbox';

import { apiAssessmentFor } from './bridge/testing/api-assessment';
import { homeRoutes, NOW, serve, signIn, signOut } from './home/testing/signed-in-home';
import { PARITY } from './quiz/model/fixtures';
import { createMemoryOutbox, resetEntriesOutboxForTests } from './spends/testing/memory-outbox';

const mockDrawn: Record<string, number> = {};
jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('@paisaroll/ui', () => {
  const ui = jest.requireActual<typeof import('@paisaroll/ui')>('@paisaroll/ui');
  const counted = <P,>(name: string, draw: (props: P) => React.ReactNode) =>
    function Counted(props: P) {
      mockDrawn[name] = (mockDrawn[name] ?? 0) + 1;
      return draw(props);
    };
  return {
    ...ui,
    AmountInput: counted('AmountInput', ui.AmountInput),
    ChipGroup: counted('ChipGroup', ui.ChipGroup),
    EntryRow: counted('EntryRow', ui.EntryRow),
    MoneyRings: counted('MoneyRings', ui.MoneyRings),
    Screen: counted('Screen', ui.Screen),
  };
});

let outbox: Outbox;
let synced: Set<string>;
let notify: () => void;
const save = (note: string, back = 0) =>
  outbox.createEntry({
    type: 'expense',
    amountPaise: 10_000,
    category: 'food',
    note,
    entryDate: new Date(NOW - back * 86_400_000).toISOString().slice(0, 10),
    source: 'manual',
  });
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(1_000)));
/** What `change` draws again. */
async function drawnBy(change: () => void) {
  Object.keys(mockDrawn).forEach((k) => delete mockDrawn[k]);
  await act(async () => change());
  await settle();
  return { ...mockDrawn };
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  const memory = createMemoryOutbox({ now: () => Date.now() });
  const listeners = new Set<() => void>();
  synced = new Set();
  const copy = (e: LocalEntry): LocalEntry => ({
    ...e,
    syncState: synced.has(e.id) ? 'synced' : e.syncState,
  });
  outbox = {
    ...memory,
    listEntries: (range) => memory.listEntries(range).map(copy),
    subscribe: (listener) => {
      listeners.add(listener);
      const stop = memory.subscribe(listener);
      return () => {
        listeners.delete(listener);
        stop();
      };
    },
  };
  notify = () => listeners.forEach((listener) => listener());
  resetEntriesOutboxForTests(outbox);
  for (let i = 0; i < 300; i++) synced.add(save(`n${i}`, i % 9).id);
  await signIn();
});
afterEach(async () => {
  jest.useRealTimers();
  await signOut();
});

it('Home: a keystroke in the add bar draws only the bar; a sync doesn’t draw the rings', async () => {
  const assessment = { status: 200, body: apiAssessmentFor(PARITY) };
  serve(homeRoutes({ 'GET /assessment': assessment }));
  await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByTestId('home-bridge-scene');
  await settle();
  expect(
    await drawnBy(() => fireEvent.changeText(screen.getByTestId('add-bar-input'), 'L')),
  ).toEqual({});
  expect((await drawnBy(notify)).MoneyRings).toBeUndefined();
});

it('A new spend: an amount keystroke doesn’t draw the category chips, nor a note one the amount', async () => {
  serve(homeRoutes());
  await renderRouter('./src/app', { initialUrl: '/entry/new?type=expense' });
  await screen.findByTestId('entry-amount');
  await settle();
  const amount = await drawnBy(() => fireEvent.changeText(screen.getByTestId('entry-amount'), '1'));
  expect(amount).toEqual({ Screen: 1, AmountInput: 1 });
  const note = await drawnBy(() => fireEvent.changeText(screen.getByTestId('entry-note'), 'x'));
  expect(note).toEqual({ Screen: 1 });
});

it('All entries: a sync draws only the row it changed', async () => {
  serve(homeRoutes());
  await renderRouter('./src/app', { initialUrl: '/entries' });
  await screen.findByTestId('entry-list-title');
  await settle();
  const [chai] = await act(async () => [save('Chai')]);
  await settle();
  expect(screen.getByTestId('waiting-to-sync')).toBeOnTheScreen();
  const drawn = await drawnBy(() => {
    synced.add(chai!.id);
    notify();
  });
  expect(drawn.EntryRow).toBe(1);
  expect(screen.queryByTestId('waiting-to-sync')).toBeNull();
  // A pull that brought nothing.
  expect((await drawnBy(notify)).EntryRow).toBeUndefined();
});
