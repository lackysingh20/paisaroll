import { isHapticsEnabled, setHapticsEnabled as setUiHaptics } from '@paisaroll/ui';

import { applyStoredPrefs, hapticsEnabled, setHapticsEnabled } from '.';

describe('preferences (motion-haptics §7.4)', () => {
  it('haptics are on by default', () => {
    expect(hapticsEnabled()).toBe(true);
    applyStoredPrefs();
    expect(isHapticsEnabled()).toBe(true);
  });

  it('turning haptics off applies at once and is kept for the next launch', () => {
    setHapticsEnabled(false);
    expect(isHapticsEnabled()).toBe(false);
    setUiHaptics(true); // a new launch starts with the in-memory default
    applyStoredPrefs();
    expect(isHapticsEnabled()).toBe(false);
    expect(hapticsEnabled()).toBe(false);
  });
});
