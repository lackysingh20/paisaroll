/**
 * W-5 and W-6 (lane W; orchestrator, 2026-12-24). W-5: every setting Terraform gives the api image
 * is read by its config (core/env.ts). W-6: the worker (`readWorkerConfig`) reads no database
 * settings, phone keys or Expo token, so Terraform gives it none and its service account can't
 * read those secrets (least privilege, infra/CLAUDE.md). Checked in both environments.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const envTs = readFileSync(
  fileURLToPath(new URL('../../src/core/env.ts', import.meta.url)),
  'utf8',
);

const mainTf = (env: 'staging' | 'prod') =>
  readFileSync(
    fileURLToPath(new URL(`../../../../infra/terraform/envs/${env}/main.tf`, import.meta.url)),
    'utf8',
  );

describe.each(['staging', 'prod'] as const)('worker in Terraform (%s)', (env) => {
  const tf = mainTf(env);

  it('gets only the Sentry secret', () => {
    const block = tf.match(/\n {4}worker = \{\n([\s\S]*?)\n {4}\}/)?.[1] ?? '';
    const keys = [...block.matchAll(/^\s*([A-Z_]+)\s*=/gm)].map((m) => m[1]);
    expect(keys).toEqual(['SENTRY_DSN']);
  });

  it('gets no database settings', () => {
    const module = tf.match(/module "worker" \{\n([\s\S]*?)\n\}/)?.[1] ?? '';
    expect(module).toContain('dist/worker.js');
    expect(module).not.toMatch(/db_env|DB_POOL_MAX|module\.db\b/);
  });

  it("can't read the database password, the phone keys or the Expo token", () => {
    for (const secret of [
      'db-password',
      'phone-hmac-key',
      'phone-encryption-key',
      'expo-access-token',
    ]) {
      const line = tf.match(new RegExp(`"${secret}"\\s*=.*`))?.[0] ?? '';
      expect(line, secret).toContain('accessors');
      expect(line, secret).not.toContain('run-worker');
    }
  });
});

describe.each(['staging', 'prod'] as const)('api image settings in Terraform (%s)', (env) => {
  const tf = mainTf(env);

  it('every one it sets is read by the config (W-5)', () => {
    // The shared env and secret maps, from db_env to the end of secret_env...
    const start = tf.indexOf('\n  db_env = {');
    const end = tf.indexOf('\n}\n', tf.indexOf('\n  secret_env = {'));
    const maps = tf.slice(start, end);
    // ...and the extras the api image's services add inline.
    const inline = [...tf.matchAll(/merge\(local\.common_env[\s\S]*?\}\)/g)].map((m) => m[0]);
    const names = new Set(
      [maps, ...inline].flatMap((t) =>
        [...t.matchAll(/^\s*([A-Z][A-Z0-9_]+)\s*=/gm)].map((m) => m[1]!),
      ),
    );
    expect(names.size).toBeGreaterThan(10);
    const unread = [...names].filter((n) => !new RegExp(`\\b${n}\\b\\s*:`).test(envTs));
    expect(unread).toEqual([]);
  });
});
