// One-off job "rekey-phones" (ADR 0201): after the phone encryption key changes, re-encrypts every
// number still under PHONE_ENCRYPTION_KEY_PREVIOUS. Safe to run again.
// Exit 0: every number is under the new key. Exit 1: bad settings, or some value no key opens.
// Never prints a number.
import { createDb } from '@paisaroll/db';
import { systemClock } from '../core/clock';
import { createPhoneCipher } from '../core/crypto';
import { readDbConfig, readRekeyConfig } from '../core/env';
import { errorFields } from '../core/logger';
import { rekeyPhones } from '../modules/privacy/rekey';

let keys: ReturnType<typeof readRekeyConfig>;
let dbConfig: ReturnType<typeof readDbConfig>;
try {
  keys = readRekeyConfig();
  dbConfig = readDbConfig();
} catch (err) {
  console.error(JSON.stringify({ severity: 'CRITICAL', message: (err as Error).message }));
  process.exit(1);
}

const { db, pool } = createDb(dbConfig);
try {
  const phoneCipher = createPhoneCipher(keys.current, [keys.previous]);
  const result = await rekeyPhones({ db, phoneCipher, clock: systemClock });
  const failed = result.unreadable > 0;
  console.warn(
    JSON.stringify({
      severity: failed ? 'ERROR' : 'INFO',
      message: 'phone numbers re-encrypted',
      ...result,
    }),
  );
  if (failed) process.exitCode = 1;
} catch (err) {
  console.error(
    JSON.stringify({ severity: 'ERROR', message: 're-key failed', ...errorFields(err) }),
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
