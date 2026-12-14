import { getConfig } from '@paisaroll/contracts';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { CONFIG_POLICY } from '../../core/policy';
import type { Router } from '../../core/router';
import { liveConfig } from './config-service';

type ConfigRow = NonNullable<Awaited<ReturnType<typeof liveConfig>>>;

/** The contract's AppConfig. A flag missing from the row is off. */
export function toAppConfig(row: ConfigRow) {
  return {
    configVersion: row.version,
    flags: {
      ...row.flags,
      plusEnabled: row.flags.plusEnabled === true,
      partnerProductsEnabled: row.flags.partnerProductsEnabled === true,
    },
    minSupportedAppVersion: { android: row.minAndroidVersion, ios: row.minIosVersion },
    values: row.values,
  };
}

export function registerConfigRoutes(app: Router, deps: AppDeps) {
  // Public, before sign-in (ADR 0011). The highest app_config version is live.
  app.openapi(getConfig, async (c) => {
    const row = await liveConfig(deps.db);
    if (!row) throw errors.configUnavailable();
    c.header('Cache-Control', `public, max-age=${CONFIG_POLICY.cacheSeconds}`);
    return c.json(toAppConfig(row), 200);
  });
}
