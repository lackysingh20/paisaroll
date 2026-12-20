import { createMMKV } from 'react-native-mmkv';

// The shared MMKV stand-in in jest.setup.ts (WS7 request 7): values are kept per id across
// createMMKV calls, as on a phone after a restart, and every getter the app uses works.
describe('the MMKV test stand-in', () => {
  it('keeps values per id across createMMKV calls', () => {
    createMMKV({ id: 'a' }).set('k', 'one');
    createMMKV({ id: 'b' }).set('k', 'two');
    expect(createMMKV({ id: 'a' }).getString('k')).toBe('one');
    expect(createMMKV({ id: 'b' }).getString('k')).toBe('two');
  });

  it('reads booleans, and a getter of the wrong type reads undefined', () => {
    createMMKV({ id: 'a' }).set('seen', true);
    expect(createMMKV({ id: 'a' }).getBoolean('seen')).toBe(true);
    expect(createMMKV({ id: 'a' }).getString('seen')).toBeUndefined();
  });

  it('removes one key or clears one id', () => {
    const a = createMMKV({ id: 'a' });
    a.set('x', '1');
    a.set('y', '2');
    createMMKV({ id: 'b' }).set('x', '3');
    a.remove('x');
    expect(a.getString('x')).toBeUndefined();
    a.clearAll();
    expect(a.getString('y')).toBeUndefined();
    expect(createMMKV({ id: 'b' }).getString('x')).toBe('3');
  });

  it('starts every test on an empty phone (only the install flag is set)', () => {
    expect(createMMKV({ id: 'a' }).getString('k')).toBeUndefined();
    expect(createMMKV({ id: 'paisaroll.install' }).getString('installed')).toBe('1');
  });
});
