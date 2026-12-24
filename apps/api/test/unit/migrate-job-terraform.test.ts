/**
 * PROPOSED (N126; security.md §8.1): the migrate job signs in to the database as its own user, the
 * only one that owns the tables, and no service or scheduled job can read its password. Checked in
 * both environments.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const mainTf = (env: 'staging' | 'prod') =>
  readFileSync(
    fileURLToPath(new URL(`../../../../infra/terraform/envs/${env}/main.tf`, import.meta.url)),
    'utf8',
  );

describe.each(['staging', 'prod'] as const)('the migrate job’s login (%s)', (env) => {
  const tf = mainTf(env);
  const job = tf.match(/module "job_migrate" \{\n([\s\S]*?)\n\}/)?.[1] ?? '';

  it('the job gets its own user, password and service account', () => {
    expect(job).toMatch(/DB_USER = module\.db\.migrate_user_name/);
    expect(job).toMatch(/secret_env\s*=\s*\{ DB_PASSWORD = "db-migrate-password" \}/);
    expect(job).toMatch(/service_account_email = module\.iam\.emails\["run-migrate"\]/);
  });

  it('nothing else reads that password, or runs as that account or user', () => {
    const readers = tf.match(/"db-migrate-password"\s*=.*/)?.[0] ?? '';
    expect([...readers.matchAll(/local\.sa\["([^"]+)"\]/g)].map((m) => m[1])).toEqual([
      'run-migrate',
    ]);
    expect(tf.match(/migrate_user_name/g)).toHaveLength(1);
    expect(tf.match(/emails\["run-migrate"\]/g)).toHaveLength(1);
  });
});
