/** The app's only way to write to the phone's log (security.md §7 "Release builds"). */
import { logWarning } from './log';

const env = process.env.EXPO_PUBLIC_APP_ENV;
const setEnv = (value: string | undefined) => {
  if (value === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
  else process.env.EXPO_PUBLIC_APP_ENV = value;
};
const flags = globalThis as unknown as { __DEV__: boolean };

let warn: jest.SpyInstance;
beforeEach(() => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  warn.mockRestore();
  flags.__DEV__ = true;
  setEnv(env);
});

const PERSONAL = ['asha@example.com', '+919876543210', '₹1,20,000', 'code 482913'];

it.each([undefined, 'staging', 'prod'])(
  'writes nothing in a release build (EXPO_PUBLIC_APP_ENV %s)',
  (value) => {
    flags.__DEV__ = false;
    setEnv(value);
    logWarning('sync_failed', 'TypeError', ...PERSONAL);
    expect(warn).not.toHaveBeenCalled();
  },
);

it('masks personal data in a development build', () => {
  setEnv(undefined);
  logWarning('sync_failed', 'TypeError', ...PERSONAL);
  expect(warn.mock.calls).toEqual([
    ['sync_failed', 'TypeError', '[email]', '+[number]', '₹[amount]', 'code [number]'],
  ]);
});

it('writes the text as it is in the nightly build, which only has made-up accounts', () => {
  flags.__DEV__ = false;
  setEnv('local');
  logWarning('link received: /r/ABCD2345');
  expect(warn.mock.calls).toEqual([['link received: /r/ABCD2345']]);
});
