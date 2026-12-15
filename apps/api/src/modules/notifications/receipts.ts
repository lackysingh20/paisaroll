import type { DbOrTx } from '../../core/db';
import type { Logger } from '../../core/logger';
import { getDevice, setPushToken } from '../devices/device-service';
import type { PushSender } from './push';
import type { PushTarget } from './store';

/**
 * Expo said the token is dead (`DeviceNotRegistered`): clear it through WS2's devices module
 * (notifications §4.3), unless the phone has registered a new one since.
 */
export async function removeDeadToken(db: DbOrTx, target: PushTarget) {
  const device = await getDevice(db, target.deviceRowId);
  if (device?.expoPushToken !== target.token) return false;
  await setPushToken(db, target.deviceRowId, null);
  return true;
}

export interface SentTicket extends PushTarget {
  ticketId: string;
}

/**
 * Reads Expo's receipts for tickets sent at least 15 minutes ago (Expo keeps them 24 hours) and
 * clears the tokens they call dead. Not scheduled yet: ticket ids need a column to wait in
 * (request in WS-6 status, M3 item 15).
 */
export async function checkReceipts(
  deps: { db: DbOrTx; push: PushSender; logger: Logger },
  tickets: readonly SentTicket[],
) {
  const receipts = await deps.push.receipts(tickets.map((t) => t.ticketId));
  let removed = 0;
  for (const t of tickets) {
    const receipt = receipts.get(t.ticketId);
    if (receipt?.status === 'error' && receipt.error === 'DeviceNotRegistered') {
      if (await removeDeadToken(deps.db, t)) removed += 1;
    } else if (receipt?.status === 'error') {
      deps.logger.warn(
        { code: 'push_receipt_error', error: receipt.error },
        'push receipt reports an error',
      );
    }
  }
  return { checked: tickets.length, removed };
}
