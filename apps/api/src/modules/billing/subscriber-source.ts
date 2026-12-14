/**
 * Where an entitlement comes from after a RevenueCat event: the server re-fetches the subscriber
 * rather than trusting the webhook body (ADR 0012). Interface only: the live adapter comes when
 * Plus is switched on and the RevenueCat account exists (orchestrator Q4; master plan C5, D14).
 */
export interface SubscriberState {
  active: boolean;
  source: 'none' | 'app_store' | 'play_store' | 'promo';
  expiresAt: Date | null;
}

export interface SubscriberSource {
  /** `appUserId` is our user id, set as RevenueCat's app user id by the app. */
  fetch(appUserId: string): Promise<SubscriberState>;
}
