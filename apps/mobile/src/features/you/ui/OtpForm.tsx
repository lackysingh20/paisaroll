/**
 * Fresh OTP proof for P-PhoneChange, P-Export and P-Delete (auth-sessions.md "Fresh OTP proof"):
 * a number, then a 6-digit code sent to it with the route's `purpose`. For export and delete the
 * number must be the account's own; the app only knows it masked, so the user types it (PROPOSED).
 * The code is handed to the screen, which sends it with its own request and reports any error.
 */
import { Button, haptic, TextField, StatusText, type FieldRef } from '@paisaroll/ui';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApiError, getDeviceId, unwrap, type components } from '@/core/api';
import { useHideCode } from '@/core/auth/hide-code';
import { cleanCodeInput, cleanPhoneInput, toIndianMobile } from '@/core/auth/phone';
import { useOnline } from '@/core/network/useOnline';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';

import { YOU } from '../strings';
import { Problem, useWriteError } from './SubScreen';

type OtpPurpose = Exclude<components['schemas']['OtpPurpose'], 'login'>;
export type OtpProof = components['schemas']['OtpProof'];

export interface OtpFormProps {
  purpose: OtpPurpose;
  /** testID prefix: `{p}-phone`, `{p}-send-code`, `{p}-code`, `{p}-resend`, `{p}-submit`. */
  testID: string;
  phoneLabel: string;
  phoneHelper?: string;
  submitLabel: string;
  /** Sends the request that carries the proof. Throws to show an error under the code. */
  onSubmit: (phone: string, proof: OtpProof) => Promise<void>;
  /** Wording for send errors the screen words itself (e.g. `same_phone`); null for the default. */
  sendError?: (code: string) => string | null;
  /** The error from the screen's own request, shown under the code field. */
  submitError?: string | null;
  disabled?: boolean;
}

export function OtpForm(props: OtpFormProps) {
  useHideCode(props.testID); // codes on screen (Plan §8), as P-OTP does
  const { t } = useTranslation(YOU);
  const { api } = useSession();
  const writeError = useWriteError();
  const [digits, setDigits] = useState('');
  const [phoneError, setPhoneError] = useState<string>();
  const [sent, setSent] = useState<{ phone: string; id: string; resendAt: number } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const online = useOnline();
  const requests = useRef(0);
  const phoneField = useRef<FieldRef>(null);
  // Enter in a box isn't stopped by a disabled button.
  const off = busy || props.disabled || !online;

  const waitMs = sent ? sent.resendAt - now : 0;
  useEffect(() => {
    if (waitMs <= 0) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [waitMs]);

  async function send(phone: string) {
    setBusy(true);
    setProblem(null);
    try {
      const res = await unwrap(
        api.POST('/auth/otp/send', {
          body: { phone, purpose: props.purpose, deviceId: getDeviceId() },
        }),
      );
      track('otp_requested', {
        attempt_n: ++requests.current,
        channel: 'sms',
        context: props.purpose,
      });
      setNow(Date.now());
      setSent({
        phone,
        id: res.otpRequestId,
        resendAt: Date.now() + res.resendAfterSeconds * 1000,
      });
      setCode('');
    } catch (e) {
      const own = e instanceof ApiError ? props.sendError?.(e.code) : null;
      setProblem(
        own ??
          (e instanceof ApiError && e.code === 'phone_mismatch'
            ? t('otp.notYours')
            : writeError(e)),
      );
      haptic('error');
    } finally {
      setBusy(false);
    }
  }

  function sendFirst() {
    if (off || digits.length !== 10) return;
    const phone = toIndianMobile(digits);
    if (!phone) {
      setPhoneError(t('phone.invalid'));
      phoneField.current?.focus();
      haptic('error');
      return;
    }
    setPhoneError(undefined);
    void send(phone);
  }

  async function submit() {
    if (off || !sent || code.length !== 6) return;
    setBusy(true);
    setProblem(null);
    try {
      await props.onSubmit(sent.phone, { otpRequestId: sent.id, code });
    } finally {
      setBusy(false);
    }
  }

  const seconds = Math.max(0, Math.ceil(waitMs / 1000));
  const countdown = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const shown = sent
    ? `${sent.phone.slice(0, 3)} ${sent.phone.slice(3, 8)} ${sent.phone.slice(8)}`
    : '';

  return (
    <View style={styles.form}>
      <TextField
        ref={phoneField}
        label={props.phoneLabel}
        helper={props.phoneHelper}
        prefix="+91"
        value={digits}
        onChangeText={(text) => {
          setDigits(cleanPhoneInput(text));
          if (sent) setSent(null);
        }}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        maxLength={10}
        error={phoneError}
        onSubmitEditing={sent ? undefined : sendFirst}
        editable={!props.disabled}
        testID={`${props.testID}-phone`}
      />
      {sent ? (
        <>
          <StatusText text={t('otp.sentTo', { phone: shown })} />
          <TextField
            label={t('otp.code')}
            variant="code"
            value={code}
            onChangeText={(text) => setCode(cleanCodeInput(text))}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={6}
            onSubmitEditing={() => void submit()}
            testID={`${props.testID}-code`}
          />
          <Problem text={problem ?? props.submitError ?? null} testID={`${props.testID}-error`} />
          <Button
            label={props.submitLabel}
            onPress={submit}
            disabled={off || code.length !== 6}
            testID={`${props.testID}-submit`}
          />
          <Button
            variant="text"
            label={waitMs > 0 ? t('otp.resendIn', { time: countdown }) : t('otp.resend')}
            accessibilityLabel={waitMs > 0 ? t('otp.resendInA11y', { count: seconds }) : undefined}
            onPress={() => void send(sent.phone)}
            disabled={busy || !online || waitMs > 0}
            testID={`${props.testID}-resend`}
          />
        </>
      ) : (
        <>
          <Problem text={problem} testID={`${props.testID}-error`} />
          <Button
            label={t('phone.sendCode')}
            onPress={sendFirst}
            disabled={off || digits.length !== 10}
            testID={`${props.testID}-send-code`}
          />
        </>
      )}
      {online ? null : <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />}
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: 16 } });
