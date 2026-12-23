import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/modules/loadtest/history';

// Every user's random stream walks the same 2^32 cycle, so at a few thousand users two streams
// overlap and repeat each other's numbers. Ids must not repeat with them.
describe('load-test history ids', () => {
  it('never repeats an id between two users whose streams overlap', () => {
    const at = new Date('2026-12-06T04:30:00.000Z');
    const ids = (user: number) => {
      const rng = createRng(1, user);
      return Array.from({ length: 1_000 }, () => rng.uuid(at));
    };
    // With seed 1, user 3124's random numbers become user 380's 2,808 numbers in.
    expect(new Set([...ids(3124), ...ids(380)]).size).toBe(2_000);
  });

  it('makes version 7 ids that start with their time', () => {
    const at = new Date('2026-12-06T04:30:00.000Z');
    const id = createRng(1, 10_000).uuid(at);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(parseInt(id.replace('-', '').slice(0, 12), 16)).toBe(at.getTime());
  });
});
