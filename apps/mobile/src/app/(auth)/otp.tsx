import { Button, haptic, Screen, StatusText, Text, TextField } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Keyboard } from 'react-native';

import { errorMessage, useAuthFlow } from '@/core/auth/AuthFlow';
import { useHideCode } from '@/core/auth/hide-code';
import { cleanCodeInput } from '@/core/auth/phone';
import { useOnline } from '@/core/network/useOnline';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';
import { AUTH } from '@/core/auth/strings';
import { listenForOtp } from '../../../modules/sms-retriever';

/** "+91 98765 43210" */
function formatPhone(phone: string | null): string {
  return phone ? `${phone.slice(0, 3)} ${phone.slice(3, 8)} ${phone.slice(8)}` : '';
}

const secondsLeft = (ms: number) => Math.max(0, Math.ceil(ms / 1000));

function formatCountdown(ms: number): string {
  const s = secondsLeft(ms);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function OtpScreen() {
  // No capture, and hidden in the app switcher (Plan §8). Its own key, so that leaving another
  // blocked screen (P-Consent, opened on top of this one) doesn't lift this block.
  useHideCode('otp');
  const { t } = useTranslation(AUTH);
  const flow = useAuthFlow();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(error ? failure : null);
  const [busy, setBusy] = useState(false);
  const online = useOnline();
  /** A code typed with no connection: checked when it is back. */
  const waiting = useRef<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const announced = useRef(false);

  const waitMs = flow.resendAt - now;
  const canResend = waitMs <= 0;

  useEffect(() => {
    if (canResend) {
      if (!announced.current) AccessibilityInfo.announceForAccessibility(t('otp.resendReady'));
      announced.current = true;
      return;
    }
    announced.current = false;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [canResend, t]);

  const submit = useCallback(
    async (entered: string) => {
      if (entered.length !== 6 || busy) return;
      if (!online) {
        waiting.current = entered;
        return;
      }
      setBusy(true);
      setError(undefined);
      setFailure(null);
      try {
        const result = await flow.verify(entered);
        // P-OTP can stay mounted under the next screen with its field focused: close the keyboard
        // so it doesn't cover Home.
        Keyboard.dismiss();
        if (result.kind === 'consentsRequired') router.push('/consents');
        else router.replace(result.isNewUser ? '/profile' : '/');
      } catch (e) {
        setError(errorMessage(e, t));
        setFailure(errorShownOf(e));
        haptic('error');
      } finally {
        setBusy(false);
      }
    },
    [busy, flow, online, t],
  );
  useEffect(() => {
    const entered = waiting.current;
    if (!online || !entered) return;
    waiting.current = null;
    void submit(entered);
  }, [online, submit]);

  // Android SMS Retriever fills the code; iOS offers it above the keyboard (oneTimeCode).
  useEffect(
    () =>
      listenForOtp((received) => {
        setCode(received);
        void submit(received);
      }),
    [submit],
  );

  const resend = async (channel: 'sms' | 'whatsapp') => {
    if (!flow.phone) return;
    try {
      await flow.sendCode(flow.phone, channel);
      setNow(Date.now());
      setError(undefined);
    } catch (e) {
      setError(errorMessage(e, t));
      setFailure(errorShownOf(e));
      haptic('error');
    }
  };

  return (
    <Screen edges={['bottom', 'left', 'right']}>
      <Text variant="title1" accessibilityRole="header">
        {t('otp.title')}
      </Text>
      <Text color="text.2">{t('otp.body', { phone: formatPhone(flow.phone) })}</Text>
      <TextField
        label={t('otp.label')}
        variant="code"
        error={error}
        value={code}
        onChangeText={(next) => {
          const digits = cleanCodeInput(next);
          waiting.current = null;
          setCode(digits);
          if (digits.length === 6) void submit(digits);
        }}
        onSubmitEditing={() => void submit(code)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        autoFocus
        testID="otp-input"
      />
      {canResend ? (
        <Button
          label={t('otp.resend')}
          variant="text"
          onPress={() => resend('sms')}
          disabled={!online}
          testID="otp-resend"
        />
      ) : (
        <Text
          color="text.2"
          accessibilityLabel={t('otp.resendInA11y', { count: secondsLeft(waitMs) })}
          accessibilityLiveRegion="none"
        >
          {t('otp.resendIn', { time: formatCountdown(waitMs) })}
        </Text>
      )}
      {flow.canUseWhatsApp && canResend && (
        <Button
          label={t('otp.whatsapp')}
          variant="text"
          onPress={() => resend('whatsapp')}
          disabled={!online}
          testID="otp-whatsapp"
        />
      )}
      {online ? null : <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />}
      <Button
        label={t('otp.changeNumber')}
        variant="text"
        onPress={() => router.back()}
        testID="otp-change-number"
      />
    </Screen>
  );
}
