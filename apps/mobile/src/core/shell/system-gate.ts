/**
 * P-SystemGate's rules (PRD §12.1): an installed version below this platform's
 * `minSupportedAppVersion` must update; `flags.maintenanceMode` pauses the app. Both come from
 * GET /config, so the gate also works from the cached config at launch.
 */
import type { components } from '@/core/api';

type AppConfig = components['schemas']['AppConfig'];
export type Platform = 'android' | 'ios';
export type GateKind = 'update' | 'paused';

const parts = (v: string): number[] | null =>
  /^\d+(\.\d+)*$/.test(v) ? v.split('.').map(Number) : null;

/** True when `installed` is an older version than `minimum`. Unreadable versions never block. */
export function isOlder(installed: string, minimum: string): boolean {
  const a = parts(installed);
  const b = parts(minimum);
  if (!a || !b) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}

/** Which gate, if any, blocks the app. An update comes first: retrying can't fix an old version. */
export function systemGate(
  config: AppConfig | null,
  platform: Platform,
  installed: string,
): GateKind | null {
  if (!config) return null;
  if (isOlder(installed, config.minSupportedAppVersion[platform])) return 'update';
  // PROPOSED key: PRD §14.2 names it `maintenance_mode`; flags are camelCase in the contract.
  if (config.flags.maintenanceMode === true) return 'paused';
  return null;
}

/**
 * The store page to update from. Android: the Play listing by package name. iOS: the App Store
 * id isn't known until the app is listed, so the config names the page (`values["store.iosUrl"]`,
 * PROPOSED key); without it there is no link.
 */
export function storeUrl(config: AppConfig | null, platform: Platform): string | null {
  if (platform === 'android') return 'market://details?id=com.paisaroll.app';
  const url = config?.values['store.iosUrl'];
  return typeof url === 'string' && url ? url : null;
}
