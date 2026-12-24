// One-off job "bootstrap-admin" (W-8): adds the first admin to staff_users, by FIRST_ADMIN_EMAIL from
// the job's env or secret. Safe to run again: once an active admin exists it changes nothing.
// Exit 0: added, or an admin already exists. Exit 1: bad settings, or the email is another
// staff member's. Never prints the email.
import { createDb } from '@paisaroll/db';
import { bootstrapFirstAdmin } from '../admin/bootstrap';
import { readDbConfig, readFirstAdminEmail } from '../core/env';
import { errorFields } from '../core/logger';

let email: string;
let dbConfig;
try {
  email = readFirstAdminEmail();
  dbConfig = readDbConfig();
} catch (err) {
  console.error(JSON.stringify({ severity: 'CRITICAL', message: (err as Error).message }));
  process.exit(1);
}

const { db, pool } = createDb(dbConfig);
try {
  const result = await bootstrapFirstAdmin(db, new Date(), email);
  const refusedBadly = !result.created && result.reason === 'email_taken';
  console.warn(
    JSON.stringify({
      severity: refusedBadly ? 'ERROR' : 'INFO',
      message: result.created ? 'first admin added' : 'first admin not added',
      ...result,
    }),
  );
  if (refusedBadly) process.exitCode = 1;
} catch (err) {
  console.error(
    JSON.stringify({ severity: 'ERROR', message: 'bootstrap failed', ...errorFields(err) }),
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
