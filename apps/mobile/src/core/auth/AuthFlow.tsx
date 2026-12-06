import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import { ApiError, unwrap, type components } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';

import { CONSENTS_REQUIRED_CODE } from './consents';
import { clearPendingReferral } from './referral';

type OtpChannel = components['schemas']['OtpChannel'];
type ConsentGrant = components['schemas']['ConsentGrant'];

interface FlowState {
  phone: string | null;
  otpRequestId: string | null;
  channel: OtpChannel;
  /** Codes sent so far for this number (first send + resends). */
  sends: number;
  /** Epoch ms when Resend becomes available. */
  resendAt: number;
  /** Kept between verify attempts so the consent step can verify again (owner decision). */
  code: string | null;
}

export type VerifyResult = { kind: 'consentsRequired' } | { kind: 'signedIn'; isNewUser: boolean };

interface AuthFlow extends FlowState {
  /** WhatsApp is offered after the second resend (SH-BRD §4.2). */
  canUseWhatsApp: boolean;
  sendCode: (phone: string, channel?: OtpChannel) => Promise<void>;
  verify: (
    code: string,
    extra?: { consents: ConsentGrant[]; referralCode?: string },
  ) => Promise<VerifyResult>;
}

const initial: FlowState = {
  phone: null,
  otpRequestId: null,
  channel: 'sms',
  sends: 0,
  resendAt: 0,
  code: null,
};

const AuthFlowContext = createContext<AuthFlow | null>(null);

/** Holds the sign-in steps' shared state: phone → code → (consents) → profile. */
export function AuthFlowProvider({ children }: { children: ReactNode }) {
  const { api, signIn, device } = useSession();
  const [state, setState] = useState<FlowState>(initial);

  const sendCode = useCallback(
    async (phone: string, channel: OtpChannel = 'sms') => {
      const sent = await unwrap(
        api.POST('/auth/otp/send', {
          body: { phone, purpose: 'login', channel, deviceId: device().deviceId },
        }),
      );
      setState((prev) => ({
        phone,
        otpRequestId: sent.otpRequestId,
        channel: sent.channel,
        sends: prev.phone === phone ? prev.sends + 1 : 1,
        resendAt: Date.now() + sent.resendAfterSeconds * 1000,
        code: null,
      }));
    },
    [api, device],
  );

  const verify = useCallback<AuthFlow['verify']>(
    async (code, extra) => {
      if (!state.phone || !state.otpRequestId) throw new ApiError(0, 'no_otp_request', '');
      setState((prev) => ({ ...prev, code }));
      try {
        const result = await unwrap(
          api.POST('/auth/otp/verify', {
            body: {
              otpRequestId: state.otpRequestId,
              phone: state.phone,
              code,
              device: device(),
              consents: extra?.consents ?? [],
              referralCode: extra?.referralCode,
            },
          }),
        );
        await signIn(result.tokens);
        if (extra?.referralCode) clearPendingReferral();
        return { kind: 'signedIn', isNewUser: result.isNewUser };
      } catch (error) {
        if (error instanceof ApiError && error.code === CONSENTS_REQUIRED_CODE) {
          return { kind: 'consentsRequired' };
        }
        throw error;
      }
    },
    [api, device, signIn, state.otpRequestId, state.phone],
  );

  const value = useMemo(
    () => ({ ...state, canUseWhatsApp: state.sends >= 3, sendCode, verify }),
    [state, sendCode, verify],
  );
  return <AuthFlowContext value={value}>{children}</AuthFlowContext>;
}

export function useAuthFlow(): AuthFlow {
  const flow = useContext(AuthFlowContext);
  if (!flow) throw new Error('useAuthFlow() must be used inside <AuthFlowProvider>');
  return flow;
}

/** The text to show for a failed call: the server's kind message, or ours. */
export function errorMessage(
  error: unknown,
  t: (key: 'errors.generic' | 'errors.network') => string,
): string {
  if (error instanceof ApiError) {
    if (error.code === 'network') return t('errors.network');
    if (error.message) return error.message;
  }
  return t('errors.generic');
}
