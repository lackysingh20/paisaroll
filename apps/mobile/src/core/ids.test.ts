import { uuidv7 } from './ids';

describe('uuidv7', () => {
  it('matches the RFC 9562 example (Appendix A.6)', () => {
    // 2022-02-22 14:22:22 UTC = 0x017F22E279B0 ms; the rest are the example's random bits.
    const random = Uint8Array.from([
      0, 0, 0, 0, 0, 0, 0x0c, 0xc3, 0x98, 0xc4, 0xdc, 0x0c, 0x0c, 0x07, 0x39, 0x8f,
    ]);
    expect(uuidv7(0x017f22e279b0, random)).toBe('017f22e2-79b0-7cc3-98c4-dc0c0c07398f');
  });

  it('sets version 7 and the RFC variant whatever the random bytes are', () => {
    const id = uuidv7(1_765_000_000_000, new Uint8Array(16).fill(0xff));
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('sorts by creation time, so device-made ids keep the server index compact', () => {
    const earlier = uuidv7(1_765_000_000_000);
    const later = uuidv7(1_765_000_000_001);
    expect(earlier < later).toBe(true);
    expect(uuidv7()).not.toBe(uuidv7());
  });
});
