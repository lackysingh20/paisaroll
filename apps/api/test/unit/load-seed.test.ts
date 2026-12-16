import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AppDeps } from '../../src/core/deps';
import {
  LOAD_SEED_MAX,
  seedLoadUsers,
  seedPhone,
  writeSeed,
} from '../../src/modules/loadtest/seed';

const depsFor = (appEnv: string) => ({ config: { appEnv } }) as unknown as AppDeps;

describe('load-test seed', () => {
  it('is refused in prod before touching anything', async () => {
    await expect(seedLoadUsers(depsFor('prod'), 1)).rejects.toThrow(/refused when APP_ENV is prod/);
  });

  it('takes 1 to LOAD_SEED_MAX users', async () => {
    for (const count of [0, -1, 1.5, LOAD_SEED_MAX + 1]) {
      await expect(seedLoadUsers(depsFor('staging'), count)).rejects.toThrow(/count/);
    }
  });

  it('uses numbers no Indian mobile can have (mobiles start 6–9)', () => {
    for (const i of [1, 42, LOAD_SEED_MAX]) {
      expect(seedPhone(i)).toMatch(/^\+915\d{9}$/);
      expect(seedPhone(i)).not.toMatch(/^\+91[6-9]\d{9}$/);
    }
    expect(seedPhone(1)).not.toBe(seedPhone(2));
  });

  it('writes the tokens to a local file', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'seed-')), 'tokens.json');
    await writeSeed(path, [{ accessToken: 'a', refreshToken: 'r', installId: 'i' }]);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual([
      { accessToken: 'a', refreshToken: 'r', installId: 'i' },
    ]);
  });
});
