/**
 * P-Delete (PRD §10.7; conflict-log 62): what's deleted and what the law makes us keep, coins
 * forfeited, the unsynced-entries warning (offline-sync §12), a fresh OTP, then a final
 * ConfirmSheet. On success the account is switched off and every session revoked, so this phone
 * signs out and returns to the start. The deleted banner on P-Welcome needs the session to report
 * why it ended (request to WS3, status file).
 */
import { haptic, Text, ConfirmSheet, StatusText } from '@paisaroll/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { unwrap } from '@/core/api';
import { useOnline } from '@/core/network/useOnline';
import { useOutbox } from '@/core/outbox';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';

import { useMe } from './data/account';
import { useOtpEvents } from './otp-events';
import { YOU } from './strings';
import { OtpForm, type OtpProof } from './ui/OtpForm';
import { SubScreen, useWriteError } from './ui/SubScreen';

export function DeleteScreen() {
  const { t } = useTranslation(YOU);
  const { api, signOutDeletedAccount } = useSession();
  const outbox = useOutbox();
  const writeError = useWriteError();
  const me = useMe();
  const online = useOnline();
  const otp = useOtpEvents('delete');
  const [proof, setProof] = useState<OtpProof | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const unsynced = outbox?.status().pending ?? 0;
  const masked = me.state.kind === 'ready' ? me.state.data.phoneMasked : '';

  async function confirm() {
    if (!proof) return;
    setProof(null);
    setProblem(null);
    try {
      const { scheduledFor } = await unwrap(api.POST('/privacy/delete', { body: proof }));
      otp.verified();
      track('logged_out', { reason: 'deleted' });
      await signOutDeletedAccount(scheduledFor);
    } catch (e) {
      otp.failed(e);
      setProblem(writeError(e));
      haptic('error');
    }
  }

  return (
    <SubScreen
      title={t('delete.title')}
      testID="delete-screen"
      overlay={
        <ConfirmSheet
          destructive
          visible={proof !== null && online}
          title={t('delete.sheet.title')}
          body={t('delete.sheet.body')}
          cancelLabel={t('delete.sheet.cancel')}
          confirmLabel={t('delete.sheet.confirm')}
          onCancel={() => setProof(null)}
          onConfirm={() => void confirm()}
          testID="delete-final"
        />
      }
    >
      <Text variant="title3" accessibilityRole="header">
        {t('delete.whatHeader')}
      </Text>
      <View style={styles.list}>
        {(['switchedOff', 'erased', 'keep', 'coins', 'kept'] as const).map((k) => (
          <Text key={k} variant="body">{`• ${t(`delete.${k}`)}`}</Text>
        ))}
      </View>
      {unsynced > 0 ? (
        <StatusText
          tone="error"
          text={t('delete.unsynced', { count: unsynced })}
          testID="delete-unsynced-warning"
        />
      ) : null}
      <OtpForm
        purpose="delete"
        testID="delete-otp"
        phoneLabel={t('otp.confirmNumber')}
        phoneHelper={masked ? t('otp.confirmHelper', { masked }) : undefined}
        submitLabel={t('delete.continue')}
        onSubmit={async (_phone, p) => setProof(p)}
        submitError={problem}
      />
    </SubScreen>
  );
}

const styles = StyleSheet.create({ list: { gap: 8 } });
