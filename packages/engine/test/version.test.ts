import { describe, expect, it } from 'vitest';
import pkg from '../package.json';
import { ENGINE_VERSION } from '../src';

describe('ENGINE_VERSION (engine-spec §1.4)', () => {
  it('is the package version, as semver, so every stored result can name the engine that made it', () => {
    expect(ENGINE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(ENGINE_VERSION).toBe(pkg.version);
  });
});
