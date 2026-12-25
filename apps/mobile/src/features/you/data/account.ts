/**
 * Server reads for the You screens. They use WS8's `useRemote` (refetched on focus, last copy kept
 * in memory for offline reads): WS3's outbox interface has no snapshot keys for these yet.
 */
import { createMMKV, type MMKV } from 'react-native-mmkv';

import { ApiError, unwrap, type ApiClient, type components } from '@/core/api';
import { usePages, type Page } from '@/features/spends/data/pages';
import { memoryCache, useRemote } from '@/features/spends/data/remote';

export type Me = components['schemas']['Me'];
export type Consent = components['schemas']['Consent'];
export type ConsentType = components['schemas']['ConsentType'];
export type NotificationPrefs = components['schemas']['NotificationPrefs'];
export type StatementRecord = components['schemas']['StatementRecord'];
export type ExportRequest = components['schemas']['ExportRequest'];
export type Referrals = components['schemas']['Referrals'];

const meCache = memoryCache<Me>('you.me');
const consentsCache = memoryCache<Consent[]>('you.consents');
const prefsCache = memoryCache<NotificationPrefs>('you.notificationPrefs');
const statementsCache = memoryCache<StatementRecord[]>('you.statements');
const referralsCache = memoryCache<Referrals>('you.referrals');

export function useMe() {
  return useRemote('me', (api) => unwrap(api.GET('/me')), meCache);
}

/** For screens that change the profile, so P-You shows it without waiting for a refetch. */
export function saveMe(me: Me): void {
  meCache.save(me);
}

export function useConsents() {
  return useRemote(
    'consents',
    (api) => unwrap(api.GET('/consents')).then((r) => r.consents),
    consentsCache,
  );
}

export function useNotificationPrefs() {
  return useRemote(
    'notificationPrefs',
    (api) => unwrap(api.GET('/notification-prefs')),
    prefsCache,
  );
}

export const statementsPage = (api: ApiClient, cursor?: string): Promise<Page<StatementRecord>> =>
  unwrap(api.GET('/statements', { params: { query: { cursor } } })).then((r) => ({
    rows: r.statements,
    nextCursor: r.nextCursor,
  }));
const statementId = (statement: StatementRecord) => statement.id;

/** P-Privacy's list, a page at a time as the member scrolls. */
export function useStatements() {
  return usePages('statements', statementsPage, statementId, statementsCache);
}

export function useReferrals() {
  return useRemote('referrals', (api) => unwrap(api.GET('/referrals')), referralsCache);
}

/**
 * The last data export's id, per user. The contract has `GET /privacy/export/{id}` but no way to
 * list requests, so the phone remembers the id (an opaque id, not personal data). PROPOSED.
 */
let storage: MMKV | undefined;
const store = () => (storage ??= createMMKV({ id: 'paisaroll.you' }));
const exportKey = (userId: string) => `export.${userId}`;

export function lastExportId(userId: string): string | null {
  return store().getString(exportKey(userId)) ?? null;
}

export function rememberExport(userId: string, id: string | null): void {
  if (id) store().set(exportKey(userId), id);
  else store().remove(exportKey(userId));
}

/** True when the call failed because the phone is offline or the server didn't answer. */
export function isOffline(e: unknown): boolean {
  return !(e instanceof ApiError) || e.code === 'network' || e.code === 'timeout';
}
