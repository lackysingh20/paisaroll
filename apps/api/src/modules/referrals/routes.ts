import { getReferrals } from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { istToday } from '../tracker/dates';
import { referralsOf } from './service';

export function registerReferralRoutes(app: Router, deps: AppDeps) {
  app.openapi(getReferrals, async (c) => {
    return c.json(await referralsOf(deps.db, authOf(c).userId, istToday(deps.clock)), 200);
  });
}
