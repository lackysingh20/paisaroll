import type { Clock } from '../core/clock';
import type { PhoneCipher, PhoneHasher } from '../core/crypto';
import type { Db } from '../core/db';
import type { Logger } from '../core/logger';
import type { IapVerifier } from './iap';

/**
 * What admin-api handlers need. A subset of the app's `AppDeps` plus the IAP verifier: admin-api
 * has the phone keys but no JWT or OTP keys (Terraform `secret_env.admin_api`).
 */
export interface AdminDeps {
  db: Db;
  clock: Clock;
  logger: Logger;
  phoneCipher: PhoneCipher;
  phoneHash: PhoneHasher;
  iap: IapVerifier;
}
