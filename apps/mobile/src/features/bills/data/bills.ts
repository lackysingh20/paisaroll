/** Bills from the server (`GET /bills`), with the list kept as the `bills` snapshot for offline reads. */
import { useMemo } from 'react';

import { unwrap } from '@/core/api';
import { useOutbox } from '@/core/outbox';
import { useRemote, type RemoteCache } from '@/features/spends/data/remote';

import type { Bill } from '../model/bills';

export function useBills() {
  const outbox = useOutbox();
  const cache = useMemo<RemoteCache<Bill[]> | undefined>(
    () =>
      outbox
        ? {
            read: () => outbox.snapshot<Bill[]>('bills')?.value,
            save: (bills) => outbox.saveSnapshot('bills', bills),
          }
        : undefined,
    [outbox],
  );
  return useRemote('bills', (api) => unwrap(api.GET('/bills')).then((r) => r.bills), cache);
}
