import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { phoneHref, readPhoneFrom } from '@/core/auth/phone-from';
import { resetLaunchForTests } from '@/features/home/launch';
import { clearIntroSeenForTests, markIntroSeen } from '@/features/intro/model/introSeen';
import { resetDraftStoreForTests } from '@/features/quiz/model/draft-store';

const APP = './src/app';

// WS7 request 4: P-Phone is reached to log in, on the skip path, or to save a plan (screens.md P-Phone).
describe('/phone says how it was reached', () => {
  it('reads only the known values', () => {
    expect(readPhoneFrom('login')).toBe('login');
    expect(readPhoneFrom('skip')).toBe('skip');
    expect(readPhoneFrom('save')).toBe('save');
    expect(readPhoneFrom(undefined)).toBeUndefined();
    expect(readPhoneFrom('other')).toBeUndefined();
    expect(readPhoneFrom(['login', 'skip'])).toBeUndefined();
    expect(phoneHref('skip')).toEqual({ pathname: '/phone', params: { from: 'skip' } });
  });

  describe('from P-Welcome', () => {
    beforeEach(() => {
      resetLaunchForTests();
      resetDraftStoreForTests();
      clearIntroSeenForTests();
      markIntroSeen();
    });

    it.each([
      ['welcome-login', 'login'],
      ['welcome-later', 'skip'],
    ])('%s opens /phone?from=%s', async (button, from) => {
      await renderRouter(APP, { initialUrl: '/' });
      await waitFor(() => expect(screen).toHavePathname('/welcome'));
      await userEvent.setup().press(screen.getByTestId(button));
      await waitFor(() => expect(screen).toHavePathname('/phone'));
      expect(screen).toHaveSearchParams({ from });
    });
  });
});
