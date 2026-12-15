/**
 * Bills from the server (`GET /bills`). The last copy is kept in memory for offline reads: WS3's
 * outbox interface has no `bills` snapshot key yet (request in the status file).
 */
import { unwrap } from '@/core/api';
import { memoryCache, useRemote } from '@/features/spends/data/remote';

import type { Bill } from '../model/bills';

const cache = memoryCache<Bill[]>('bills');

export function useBills() {
  return useRemote('bills', (api) => unwrap(api.GET('/bills')).then((r) => r.bills), cache);
}
