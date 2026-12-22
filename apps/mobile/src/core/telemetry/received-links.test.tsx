/** The test builds' record of each link the app received (WS-7.md, 2026-12-22: the dropped link). */
import { act, renderHook } from '@testing-library/react-native';
import * as Linking from 'expo-linking';

import { useReceivedLinkLog } from './received-links';

jest.mock('expo-linking', () => ({ getLinkingURL: jest.fn(), addEventListener: jest.fn() }));

let receive: (url: string) => Promise<void>;
let warn: jest.SpyInstance;
const env = process.env.EXPO_PUBLIC_APP_ENV;

beforeEach(() => {
  const listeners = new Set<(e: { url: string }) => void>();
  (Linking.addEventListener as jest.Mock).mockImplementation((_type, listener) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) };
  });
  (Linking.getLinkingURL as jest.Mock).mockReturnValue(null);
  receive = (url) => act(async () => listeners.forEach((l) => l({ url })));
  warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  warn.mockRestore();
  if (env === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
  else process.env.EXPO_PUBLIC_APP_ENV = env;
});

describe('in the nightly build (EXPO_PUBLIC_APP_ENV=local)', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_APP_ENV = 'local';
  });

  it('logs one line per link, the path without its query', async () => {
    await renderHook(() => useReceivedLinkLog());
    expect(warn).not.toHaveBeenCalled();
    await receive('paisaroll://plan');
    await receive('paisaroll://spends?view=insights');
    await receive('https://paisaroll.com/r/ABCD2345?x=1#y');
    await receive('paisaroll://');
    expect(warn.mock.calls).toEqual([
      ['link received: /plan'],
      ['link received: /spends'],
      ['link received: /r/ABCD2345'],
      ['link received: /'],
    ]);
  });

  it('logs the link that launched the app, once', async () => {
    (Linking.getLinkingURL as jest.Mock).mockReturnValue('paisaroll://bills/1?a=b');
    const { rerender } = await renderHook(() => useReceivedLinkLog());
    await rerender(undefined);
    expect(warn.mock.calls).toEqual([['link received: /bills/1']]);
  });
});

it.each([undefined, 'staging', 'prod'])('logs nothing when the build is %s', async (value) => {
  if (value === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
  else process.env.EXPO_PUBLIC_APP_ENV = value;
  (Linking.getLinkingURL as jest.Mock).mockReturnValue('paisaroll://plan');
  await renderHook(() => useReceivedLinkLog());
  await receive('paisaroll://plan');
  expect(warn).not.toHaveBeenCalled();
});
