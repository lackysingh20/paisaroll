import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import type { AppDeps } from '../../core/deps';
import { createGcsExportStore } from '../../core/storage';
import { createSession } from '../auth/session-service';
import { REQUIRED_AT_SIGNUP, recordConsents } from '../consents/consent-service';
import { consentVersions } from '../config/config-service';
import { activateDevice } from '../devices/device-service';
import { getTrackerRow, setUpTracker } from '../tracker/service';
import { lockUser } from '../tracker/lock';
import { createUser, findUserByPhoneHmac } from '../users/user-service';

/**
 * Synthetic signed-in users for the staging load test (testing.md §2.5; load/README.md). Staging
 * refuses test adapters, so nothing can sign in with a fixed code there; this issues sessions
 * directly instead, from a one-off run with the api's own config, and adds no route. PROPOSED.
 */

/** PROPOSED: enough for 500 requests a second without one user's limits deciding the result. */
export const LOAD_SEED_MAX = 5000;

/** "+915…": Indian mobiles start 6–9 (contracts `Phone`), so no person can have these numbers. */
export function seedPhone(i: number) {
  return `+915${String(i).padStart(9, '0')}`;
}

export interface SeededUser {
  accessToken: string;
  refreshToken: string;
  installId: string;
}

/**
 * Creates (or reuses) `count` set-up users and issues each a new session. Users are found again by
 * their numbers, so runs don't pile up. Consents are recorded as granted by `system`.
 */
export async function seedLoadUsers(deps: AppDeps, count: number): Promise<SeededUser[]> {
  if (deps.config.appEnv === 'prod')
    throw new Error('The load seed is refused when APP_ENV is prod');
  if (!Number.isInteger(count) || count < 1 || count > LOAD_SEED_MAX) {
    throw new Error(`The load seed count must be 1 to ${LOAD_SEED_MAX}`);
  }
  const now = deps.clock.now();
  const versions = await consentVersions(deps.db);
  const out: SeededUser[] = [];
  for (let i = 1; i <= count; i++) {
    const phone = seedPhone(i);
    const phoneHmac = deps.phoneHash(phone);
    const installId = randomUUID();
    const tokens = await deps.db.transaction(async (tx) => {
      let user = await findUserByPhoneHmac(tx, phoneHmac);
      if (!user) {
        user = await createUser(
          tx,
          { phone, phoneHmac, referredBy: null, at: now },
          deps.phoneCipher,
        );
        await recordConsents(
          tx,
          user.id,
          REQUIRED_AT_SIGNUP.map((type) => {
            const documentVersion = versions[type];
            if (!documentVersion) throw new Error(`No live consent version for ${type}`);
            return { type, status: 'granted' as const, documentVersion, locale: 'en' as const };
          }),
          {
            installId,
            appVersion: null,
            ip: null,
            at: now,
            actor: 'system',
            surface: 'app',
            requestId: null,
          },
        );
      }
      await lockUser(tx, user.id);
      if (!(await getTrackerRow(tx, user.id))) {
        // ₹50,000 salary on the 1st, ₹20,000 in the bank: the plan §11 example's salary.
        await setUpTracker(tx, deps, user.id, {
          salaryDay: 1,
          salaryPaise: 5_000_000,
          balancePaise: 2_000_000,
        });
      }
      const deviceRowId = await activateDevice(
        tx,
        user.id,
        { deviceId: installId, platform: 'android', appVersion: '1.0.0' },
        now,
      );
      return createSession(deps, tx, { userId: user.id, deviceRowId, installId, at: now });
    });
    out.push({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken, installId });
  }
  deps.logger.info({ code: 'load_seed_done', count }, 'load seed done');
  return out;
}

/** Writes the tokens to a local file, or to `gs://<bucket>/<name>`. Never to a log. */
export async function writeSeed(target: string, users: SeededUser[]) {
  const body = JSON.stringify(users);
  const gcs = /^gs:\/\/([^/]+)\/(.+)$/.exec(target);
  if (gcs) await createGcsExportStore({ bucket: gcs[1]! }).put(gcs[2]!, body);
  else await writeFile(target, body, { mode: 0o600 });
}
