/** Bills from the server (`GET /bills`), with the list kept as the `bills` snapshot for offline reads. */
import { useMemo } from 'react';

import { unwrap } from '@/core/api';
import { useOutbox } from '@/core/outbox';
import { memoryCache, useRemote, type RemoteCache } from '@/features/spends/data/remote';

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

const emisCache = memoryCache<boolean>('quiz:emis');

/** Whether the saved quiz answers say the user pays EMIs (Loans & EMIs above ₹0), for P-Bills. */
export function useQuizPaysEmis(): boolean {
  const state = useRemote(
    'quiz:emis',
    (api) =>
      unwrap(api.GET('/profile/financial')).then((p) => {
        const emis = p.answers.expenses.emis;
        return emis.status === 'known' && emis.value > 0;
      }),
    emisCache,
  ).state;
  return state.kind === 'ready' && state.data;
}
