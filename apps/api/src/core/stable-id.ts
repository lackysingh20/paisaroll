import { createHash } from 'node:crypto';

/**
 * The same id for the same name, so a retry finds the row it made (api.md rule 8) without a key
 * store: a UUID version 8 (RFC 9562) from a hash.
 */
export function stableId(name: string): string {
  const b = createHash('sha256').update(name).digest();
  b[6] = (b[6]! & 0x0f) | 0x80;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const x = b.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}
