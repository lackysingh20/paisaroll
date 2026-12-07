import { listDevices as listDevicesRoute, registerPushToken } from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { listDevices, setPushToken } from './device-service';

export function registerDeviceRoutes(app: Router, deps: AppDeps) {
  app.openapi(listDevicesRoute, async (c) => {
    return c.json({ devices: await listDevices(deps.db, authOf(c).userId) }, 200);
  });

  // The token belongs to the device the caller signed in on; it can't be set for another device.
  app.openapi(registerPushToken, async (c) => {
    await setPushToken(deps.db, authOf(c).deviceRowId, c.req.valid('json').expoPushToken);
    return c.body(null, 204);
  });
}
