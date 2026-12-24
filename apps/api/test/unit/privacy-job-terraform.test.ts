/**
 * security.md §8.1, A6: the privacy-requests job signs in to the database as its own user, so only
 * its password can delete consents and audit rows. In Terraform that means its own service account,
 * its own user and a password no other workload can read. Checked in both environments.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const mainTf = (env: 'staging' | 'prod') =>
  readFileSync(
    fileURLToPath(new URL(`../../../../infra/terraform/envs/${env}/main.tf`, import.meta.url)),
    'utf8',
  );

describe.each(['staging', 'prod'] as const)('the privacy job’s login (%s)', (env) => {
  const tf = mainTf(env);
  const accessorsOf = (secret: string) =>
    [...(tf.match(new RegExp(`"${secret}"\\s*=.*`))?.[0] ?? '').matchAll(/local\.sa\["([^"]+)"\]/g)]
      .map((m) => m[1])
      .sort();
  const jobs = tf.match(/module "jobs" \{\n([\s\S]*?)\n\}/)?.[1] ?? '';

  it('only the privacy job can read its database password', () => {
    expect(accessorsOf('db-privacy-password')).toEqual(['run-privacy']);
  });

  it('the privacy job cannot read the shared database password', () => {
    expect(accessorsOf('db-password')).toEqual(['run-admin-api', 'run-api', 'run-jobs']);
  });

  it('the privacy job, and no other, gets that user, password and service account', () => {
    expect(tf).toMatch(/privacy_job\s*=\s*"privacy-requests"/);
    expect(tf).toMatch(
      /privacy = merge\(local\.job_secret_env, \{\s*DB_PASSWORD\s*=\s*"db-privacy-password"/,
    );
    const chosen = [...jobs.matchAll(/each\.key == local\.privacy_job \? ([^:\n]+?) :/g)];
    expect(chosen.map((m) => m[1])).toEqual([
      'module.iam.emails["run-privacy"]',
      '{ DB_USER = module.db.privacy_user_name }',
      'local.secret_env.privacy',
    ]);
    expect(tf.match(/privacy_user_name/g)).toHaveLength(1);
  });

  it('can read every other secret it needs', () => {
    const block = tf.match(/\n {2}job_secret_env = \{\n([\s\S]*?)\n {2}\}/)?.[1] ?? '';
    const secrets = [...block.matchAll(/=\s*"([^"]+)"/g)].map((m) => m[1]!);
    expect(secrets.length).toBeGreaterThan(3);
    for (const secret of [...secrets, 'posthog-personal-api-key']) {
      expect(accessorsOf(secret), secret).toContain('run-privacy');
    }
  });
});
