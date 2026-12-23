/**
 * CLAUDE.md §6 rule 8 and apps/mobile/CLAUDE.md: never request SMS, contacts or photo-library
 * access. app.json blocks them, so a library's manifest can't merge them in (conflict-log 107,
 * orchestrator P5). Lane S's android-manifest sweep checks the built manifest.
 */
import app from '../../app.json';

describe('app.json keeps SMS, contacts and photo-library access out (product rule 8)', () => {
  it('blocks them on Android', () => {
    const blocked: string[] = app.expo.android.blockedPermissions;
    for (const p of [
      'android.permission.READ_SMS',
      'android.permission.RECEIVE_SMS',
      'android.permission.READ_CONTACTS',
      'android.permission.READ_MEDIA_IMAGES',
    ])
      expect(blocked).toContain(p);
  });

  it('asks for none of them on Android or iOS', () => {
    const android = (app.expo.android as { permissions?: string[] }).permissions ?? [];
    expect(android.filter((p) => /SMS|CONTACTS|MEDIA_IMAGES|EXTERNAL_STORAGE/.test(p))).toEqual([]);
    const plist = (app.expo.ios as { infoPlist?: Record<string, unknown> }).infoPlist ?? {};
    for (const key of ['NSContactsUsageDescription', 'NSPhotoLibraryUsageDescription'])
      expect(plist[key]).toBeUndefined();
  });
});
