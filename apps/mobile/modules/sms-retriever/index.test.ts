import { extractOtp, listenForOtp } from '.';

describe('extractOtp', () => {
  it('finds the code in our SMS format, including the iOS domain-bound line', () => {
    expect(extractOtp('482913 is your PaisaRoll code. Valid for 5 minutes.\nAbC123xYz9k')).toBe(
      '482913',
    );
    expect(extractOtp('Your PaisaRoll code is 007431\n\n@paisaroll.com #007431')).toBe('007431');
  });

  it('ignores longer or shorter digit runs', () => {
    expect(extractOtp('Call 18001234567 for help')).toBeNull();
    expect(extractOtp('Code 12345')).toBeNull();
  });
});

describe('listenForOtp', () => {
  it('does nothing where the native module is absent (iOS, tests)', () => {
    const cleanup = listenForOtp(jest.fn());
    expect(() => cleanup()).not.toThrow();
  });
});
