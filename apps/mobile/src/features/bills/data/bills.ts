/** Bills from the server (`GET /bills`), with the list kept as the `bills` snapshot for offline reads. */
import { useMemo } from 'react';

import { unwrap, type ApiClient } from '@/core/api';
import { useOutbox } from '@/core/outbox';
import { everyPage, usePages, type Page } from '@/features/spends/data/pages';
import { memoryCache, useRemote, type RemoteCache } from '@/features/spends/data/remote';

import type { Bill } from '../model/bills';

const billsPage = (api: ApiClient, cursor?: string): Promise<Page<Bill>> =>
  unwrap(api.GET('/bills', { params: { query: { cursor } } })).then((r) => ({
    rows: r.bills,
    nextCursor: r.nextCursor,
  }));
const billId = (bill: Bill) => bill.id;

function useBillsCache() {
  const outbox = useOutbox();
  return useMemo<RemoteCache<Bill[]> | undefined>(
    () =>
      outbox
        ? {
            read: () => outbox.snapshot<Bill[]>('bills')?.value,
            save: (bills) => outbox.saveSnapshot('bills', bills),
          }
        : undefined,
    [outbox],
  );
}

/** Every bill, for what needs all of them: one by its id, or the next ones due. */
export function useBills() {
  return useRemote(
    'bills',
    (api) => everyPage((cursor) => billsPage(api, cursor)),
    useBillsCache(),
  );
}

/** P-Bills' list, a page at a time as the member scrolls. */
export function useBillPages() {
  return usePages('bills', billsPage, billId, useBillsCache());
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
