/**
 * The last copy of server data on the phone (screens.md state O; offline-sync.md §1, §3): when it is
 * shown, when it is replaced, and that it never reaches the next person to sign in.
 */
import { act, renderHook } from '@testing-library/react-native';
import createClient from 'openapi-fetch';

import type { paths } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import type { Outbox } from '@/core/outbox';

import { createMemoryOutbox } from '../testing/memory-outbox';
import { useTrackerSummary } from './hooks';
import { forgetMemory, memoryCache, useRemote, type RemoteCache } from './remote';

let mockSession: { status: string; userId: string | null; api: unknown };
jest.mock('@/core/session/SessionProvider', () => ({ useSession: () => mockSession }));
let mockFocus: () => void;
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    mockFocus = effect;
    useEffect(effect, [effect]);
  },
}));

const OFFLINE = new TransportError('network');
const ASHA = { status: 'signedIn', userId: 'asha' };
const RAVI = { status: 'signedIn', userId: 'ravi' };
const NOBODY = { status: 'signedOut', userId: null };

let answers: { give: (value: string) => void; fail: (error: unknown) => void }[];
const load = () =>
  new Promise<string>((give, fail) => {
    answers.push({ give, fail });
  });
const cacheOf = (saved?: string): RemoteCache<string> & { saved?: string } => {
  const cache = {
    saved,
    read: () => cache.saved,
    save: (value: string) => void (cache.saved = value),
  };
  return cache;
};
const lastAnswer = () => answers.at(-1)!;

beforeEach(() => {
  answers = [];
  forgetMemory();
  mockSession = { ...ASHA, api: {} };
});

describe('a kept copy', () => {
  type Props = { cache?: RemoteCache<string> };
  const open = (cache?: RemoteCache<string>) =>
    renderHook(({ cache }: Props) => useRemote('things', load, cache), {
      initialProps: { cache },
    });

  it('shows at once, then what the server says', async () => {
    const cache = cacheOf('old');
    const { result } = await open(cache);
    expect(result.current.state).toEqual({ kind: 'ready', data: 'old', offline: false });
    await act(async () => lastAnswer().give('new'));
    expect(result.current.state).toEqual({ kind: 'ready', data: 'new', offline: false });
    expect(cache.saved).toBe('new');
  });

  it('offline, stays on screen marked as saved', async () => {
    const { result } = await open(cacheOf('old'));
    await act(async () => lastAnswer().fail(OFFLINE));
    expect(result.current.state).toEqual({ kind: 'ready', data: 'old', offline: true });
  });

  it('is asked for again each time the screen comes into view', async () => {
    const { result } = await open(cacheOf('old'));
    await act(async () => lastAnswer().fail(OFFLINE));
    await act(async () => mockFocus());
    expect(answers).toHaveLength(2);
    await act(async () => lastAnswer().give('new'));
    expect(result.current.state).toEqual({ kind: 'ready', data: 'new', offline: false });
  });

  it('shows when the database opens after the request already failed', async () => {
    const { result, rerender } = await open(undefined);
    await act(async () => lastAnswer().fail(OFFLINE));
    expect(result.current.state).toEqual({ kind: 'offline' });
    await rerender({ cache: cacheOf('old') });
    expect(result.current.state).toEqual({ kind: 'ready', data: 'old', offline: true });
  });

  it('shows when the database opens while the request is still waiting', async () => {
    const { result, rerender } = await open(undefined);
    await rerender({ cache: cacheOf('old') });
    expect(result.current.state).toEqual({ kind: 'ready', data: 'old', offline: false });
  });

  it('is replaced by an answer that came before the database opened', async () => {
    const { result, rerender } = await open(undefined);
    await act(async () => lastAnswer().give('new'));
    const cache = cacheOf('old');
    await rerender({ cache });
    expect(result.current.state).toEqual({ kind: 'ready', data: 'new', offline: false });
    expect(cache.saved).toBe('new');
  });
});

describe('signing out, then in as someone else, on a screen that stays mounted', () => {
  type Props = { cache?: RemoteCache<string> };

  it.each<[string, () => RemoteCache<string> | undefined]>([
    ['no copy', () => undefined],
    ['a memory copy', () => memoryCache<string>('things')],
  ])('never shows the last person’s data: %s', async (_, cache) => {
    const { result, rerender } = await renderHook(
      (_props: Props) => useRemote('things', load, cache()),
      { initialProps: {} },
    );
    await act(async () => lastAnswer().give('asha’s'));
    expect(result.current.state).toMatchObject({ data: 'asha’s' });

    mockSession = { ...NOBODY, api: mockSession.api };
    forgetMemory(); // as useForgetUser does
    await rerender({});
    expect(result.current.state).toEqual({ kind: 'signedOut' });

    mockSession = { ...RAVI, api: mockSession.api };
    await rerender({});
    expect(result.current.state).toEqual({ kind: 'loading' });
    await act(async () => lastAnswer().fail(OFFLINE));
    expect(result.current.state).toEqual({ kind: 'offline' });
  });

  it('an answer for the last person that arrives late is dropped', async () => {
    const { result, rerender } = await renderHook(
      (_props: Props) => useRemote('things', load, memoryCache<string>('things')),
      { initialProps: {} },
    );
    const late = lastAnswer();
    mockSession = { ...NOBODY, api: mockSession.api };
    forgetMemory();
    await rerender({});
    mockSession = { ...RAVI, api: mockSession.api };
    await rerender({});
    await act(async () => late.give('asha’s'));
    expect(result.current.state).toEqual({ kind: 'loading' });
    expect(memoryCache('things').read()).toBeUndefined();
  });

  it('the money card doesn’t either', async () => {
    const asha = createMemoryOutbox({ now: Date.now });
    const ravi = createMemoryOutbox({ now: Date.now });
    let online = true;
    mockSession.api = createClient<paths>({
      baseUrl: 'https://api.test',
      fetch: async (): Promise<Response> => {
        if (!online) throw OFFLINE;
        return Response.json({ balancePaise: 111 });
      },
    });
    const { result, rerender } = await renderHook(
      ({ outbox }: { outbox: Outbox | null }) => useTrackerSummary(outbox).state,
      { initialProps: { outbox: asha as Outbox | null } },
    );
    await act(async () => undefined);
    expect(result.current).toMatchObject({ kind: 'ready', summary: { balancePaise: 111 } });

    online = false;
    mockSession = { ...NOBODY, api: mockSession.api };
    await rerender({ outbox: null });
    mockSession = { ...RAVI, api: mockSession.api };
    await rerender({ outbox: null }); // the new person's database is still opening
    expect(result.current).toEqual({ kind: 'loading' });
    await rerender({ outbox: ravi });
    await act(async () => undefined);
    expect(result.current).toEqual({ kind: 'offline' });
  });
});
