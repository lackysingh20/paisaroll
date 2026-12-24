/**
 * P-Export (PRD §10.6): none → Request my data → fresh OTP → "We'll have it ready within 72 hours"
 * → ready → Download (in-app browser, from the short-lived link) → expired. One request at a time.
 * The phone keeps the last request's id, because the contract can't list requests (data/account).
 */
import {
  Loaded as LoadedContent,
  Button,
  haptic,
  SkeletonBlock,
  Text,
  StatusText,
} from '@paisaroll/ui';
import { openBrowserAsync } from 'expo-web-browser';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { unwrap } from '@/core/api';
import { useOnline } from '@/core/network/useOnline';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';

import { lastExportId, rememberExport, useMe, type ExportRequest } from './data/account';
import { useOtpEvents } from './otp-events';
import { YOU } from './strings';
import { useDateLabel } from './ui/labels';
import { OtpForm, type OtpProof } from './ui/OtpForm';
import { Problem, SubScreen, useWriteError } from './ui/SubScreen';

type Loaded =
  | { kind: 'loading' }
  | { kind: 'none' }
  | { kind: 'request'; request: ExportRequest }
  | { kind: 'failed'; message: string };

export function ExportScreen() {
  const { t } = useTranslation(YOU);
  const { api, userId } = useSession();
  const writeError = useWriteError();
  const dateLabel = useDateLabel();
  const me = useMe();
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const online = useOnline();
  const otp = useOtpEvents('export');

  const load = useCallback(() => {
    const id = userId ? lastExportId(userId) : null;
    if (!id) return setLoaded({ kind: 'none' });
    setLoaded({ kind: 'loading' });
    unwrap(api.GET('/privacy/export/{id}', { params: { path: { id } } })).then(
      (request) => setLoaded({ kind: 'request', request }),
      (e: unknown) => setLoaded({ kind: 'failed', message: writeError(e) }),
    );
  }, [api, userId]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(load);

  async function request(_phone: string, proof: OtpProof) {
    setProblem(null);
    try {
      const created = await unwrap(api.POST('/privacy/export', { body: proof }));
      otp.verified();
      if (userId) rememberExport(userId, created.id);
      setAsking(false);
      setLoaded({ kind: 'request', request: created });
    } catch (e) {
      otp.failed(e);
      setProblem(writeError(e));
      haptic('error');
    }
  }

  const masked = me.state.kind === 'ready' ? me.state.data.phoneMasked : '';
  const current = loaded.kind === 'request' ? loaded.request : null;
  const canRequest = loaded.kind === 'none' || current?.status === 'expired';

  return (
    <SubScreen title={t('export.title')} testID="export-screen">
      <Text variant="body">{t('export.body')}</Text>
      <LoadedContent skeleton={loaded.kind === 'loading' ? <SkeletonBlock height={80} /> : null}>
        {loaded.kind === 'failed' ? (
          <>
            <Problem text={loaded.message} />
            <Button variant="secondary" label={t('retry')} onPress={load} testID="export-retry" />
          </>
        ) : null}
        {current && (current.status === 'queued' || current.status === 'processing') ? (
          <>
            <StatusText variant="headline" text={t('export.requested')} testID="export-status" />
            <Text
              variant="body"
              color="text.2"
              accessibilityLabel={t('export.readyBy', { date: dateLabel(current.readyBy, true) })}
            >
              {t('export.readyBy', { date: dateLabel(current.readyBy) })}
            </Text>
          </>
        ) : null}
        {current?.status === 'ready' && current.downloadUrl ? (
          <>
            <StatusText variant="headline" text={t('export.ready')} testID="export-status" />
            {current.downloadExpiresAt ? (
              <Text
                variant="body"
                color="text.2"
                accessibilityLabel={t('export.downloadUntil', {
                  date: dateLabel(current.downloadExpiresAt, true),
                })}
              >
                {t('export.downloadUntil', { date: dateLabel(current.downloadExpiresAt) })}
              </Text>
            ) : null}
            <Button
              label={t('export.download')}
              onPress={() => {
                track('export_downloaded');
                void openBrowserAsync(current.downloadUrl!);
              }}
              testID="export-download"
            />
          </>
        ) : null}
        {current?.status === 'expired' ? (
          <StatusText text={t('export.expired')} testID="export-status" />
        ) : null}
        {canRequest && !asking ? (
          <>
            <Button
              label={current ? t('export.requestAgain') : t('export.request')}
              onPress={() => setAsking(true)}
              disabled={!online}
              testID="export-request"
            />
            {online ? null : (
              <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />
            )}
          </>
        ) : null}
        {canRequest && asking ? (
          <OtpForm
            purpose="export"
            testID="export-otp"
            phoneLabel={t('otp.confirmNumber')}
            phoneHelper={masked ? t('otp.confirmHelper', { masked }) : undefined}
            submitLabel={t('export.confirm')}
            onSubmit={request}
            submitError={problem}
          />
        ) : null}
      </LoadedContent>
    </SubScreen>
  );
}
