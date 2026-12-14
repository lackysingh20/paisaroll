import { SYNC_POLICY } from './policy';

/**
 * Clock correction (offline-sync.md §9, Proposed): the device's save time shifted by its clock skew
 * at send (`receivedAt − clientTime`), clamped to the last 35 days and never after the receive time.
 */
export function correctedSaveTime(occurredAt: Date, clientTime: Date, receivedAt: Date): Date {
  const shifted = occurredAt.getTime() + (receivedAt.getTime() - clientTime.getTime());
  const earliest = receivedAt.getTime() - SYNC_POLICY.correctionWindowMs;
  return new Date(Math.min(receivedAt.getTime(), Math.max(earliest, shifted)));
}
