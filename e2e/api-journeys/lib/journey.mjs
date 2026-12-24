/**
 * Runs one journey and prints what it checked. A wrong number is noted and the journey goes on, so
 * one run shows everything that is wrong; a step that can't be done at all stops it.
 *
 *   node e2e/api-journeys/<journey>.mjs
 */
import { randomUUID } from 'node:crypto';
import { basename } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { contractProblems } from './contract.mjs';
import { CODE, NUMBERS, Stack } from './stack.mjs';

/** Rupees to paise. */
export const rs = (rupees) => Math.round(rupees * 100);

const known = (value) => ({ status: 'known', value });
export const unknown = { status: 'unknown' };
export const notApplicable = { status: 'not_applicable' };

/**
 * The quiz answers of master plan §11's example (J1 step 10): salary ₹50,000, home ₹15,000, daily
 * needs ₹6,000, family ₹2,500, so essentials are ₹23,500. `change` edits a copy.
 */
export function answers(change = () => {}) {
  const a = {
    age: known(25),
    city: known('Mumbai'),
    salary: known(rs(50_000)),
    extraIncome: known(0),
    expenses: {
      homeBills: known(rs(15_000)),
      dailyNeeds: known(rs(6_000)),
      family: known(rs(2_500)),
      emis: known(0),
      lifestyle: known(rs(5_000)),
    },
    insurance: {
      selfHealth: known(true),
      familyHealth: notApplicable,
      term: notApplicable,
      premium: known(0),
    },
    emergencyFund: known(0),
    monthlyInvestments: known(0),
  };
  change(a, known);
  return a;
}

/**
 * `known` marks a number the api is known to get wrong, with the finding's id in the status file: it is
 * printed, and doesn't fail the journey. Once the api is right the journey fails until the mark goes.
 */
class Checks {
  passed = 0;
  failed = [];
  knownWrong = [];

  known(finding, what, actual, expected) {
    if (isDeepStrictEqual(actual, expected)) {
      this.note(
        `${finding} is fixed: use equal() for "${what}"`,
        false,
        () => 'the api is right now',
      );
      return;
    }
    this.knownWrong.push(finding);
    console.warn(
      `  known  ${finding} ${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }

  equal(what, actual, expected) {
    this.note(
      what,
      isDeepStrictEqual(actual, expected),
      () => `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }

  ok(what, condition, detail = () => 'not so') {
    this.note(what, Boolean(condition), detail);
  }

  note(what, good, detail) {
    if (good) {
      this.passed += 1;
      return;
    }
    this.failed.push(what);
    console.error(`  WRONG  ${what}: ${detail()}`);
  }
}

/** One person with a phone number and one or more installs of the app. */
class Member {
  deviceId = randomUUID();

  constructor(journey, phone) {
    this.j = journey;
    this.phone = phone;
  }

  /** One request. `expected` is the status the journey gives; any other one stops the journey. */
  async call(method, path, expected, body, headers = {}) {
    const res = await fetch(`${this.j.stack.url}${path}`, {
      method,
      headers: {
        ...(this.accessToken ? { authorization: `Bearer ${this.accessToken}` } : {}),
        ...(body === undefined || body instanceof FormData
          ? {}
          : { 'content-type': 'application/json' }),
        ...headers,
      },
      body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
    });
    const text = await res.text();
    const json = text ? JSON.parse(text) : undefined;
    const name = `${method} ${path.replace(/[0-9a-f-]{36}/g, '{id}')}`;
    const problems = contractProblems(method, path, res.status, json);
    this.j.check.ok(`${name} ${res.status} keeps to the contract`, problems.length === 0, () =>
      problems.join('; '),
    );
    if (json?.error?.code === 'token_expired' && expected !== 401) {
      // What the app does when the 30-minute access token has run out: works for 30 days (J11 A).
      await this.refresh();
      return this.call(method, path, expected, body, headers);
    }
    if (res.status !== expected) {
      throw new Error(`${name} answered ${res.status}, not ${expected}: ${text}`);
    }
    return json;
  }

  get = (path) => this.call('GET', path, 200);

  /** A refused request: checks the status and the error code. */
  async refused(method, path, status, code, body, headers) {
    const res = await this.call(method, path, status, body, headers);
    this.j.check.equal(`${method} ${path} is refused`, res.error.code, code);
    return res.error;
  }

  async sendOtp(purpose = 'login') {
    if (purpose === 'login') this.accessToken = undefined;
    const { otpRequestId } = await this.call('POST', '/auth/otp/send', 202, {
      phone: this.phone,
      deviceId: this.deviceId,
      purpose,
    });
    return otpRequestId;
  }

  verifyBody(otpRequestId, extra = {}) {
    return {
      otpRequestId,
      phone: this.phone,
      code: CODE,
      device: {
        deviceId: this.deviceId,
        platform: 'android',
        appVersion: '1.0.0',
        // The test adapter's word for a phone that passes (devices/attestation.ts).
        attestation: { provider: 'play_integrity', token: 'pass' },
      },
      consents: [],
      ...extra,
    };
  }

  keep(res) {
    this.accessToken = res.tokens.accessToken;
    this.refreshToken = res.tokens.refreshToken;
    this.me = res.user;
    return res;
  }

  /** J1 steps 12–14 in one go: a new number, the consents and the 18+ tick. */
  async signUp(extra = {}) {
    const otpRequestId = await this.sendOtp();
    return this.keep(
      await this.call(
        'POST',
        '/auth/otp/verify',
        200,
        this.verifyBody(otpRequestId, {
          consents: await this.consents('terms_privacy', 'account_updates'),
          ageConfirmed: true,
          ...extra,
        }),
      ),
    );
  }

  /** An account that exists: the code is all it takes (J11). */
  async signIn() {
    const otpRequestId = await this.sendOtp();
    return this.keep(
      await this.call('POST', '/auth/otp/verify', 200, this.verifyBody(otpRequestId)),
    );
  }

  async refresh() {
    const tokens = await this.call('POST', '/auth/refresh', 200, {
      refreshToken: this.refreshToken,
      deviceId: this.deviceId,
    });
    this.accessToken = tokens.accessToken;
    this.refreshToken = tokens.refreshToken;
  }

  async consents(...types) {
    const { values } = await this.get('/config');
    return types.map((type) => ({
      type,
      documentVersion: values[`consent.${type}.version`],
      locale: 'en',
    }));
  }

  /** A fresh code for something only the owner of the number may do (J13, J14). */
  proof = async (purpose) => ({ otpRequestId: await this.sendOtp(purpose), code: CODE });

  takeQuiz(profile, baseVersion = null, source = 'quiz') {
    return this.call('PUT', '/profile/financial', 200, { answers: profile, source, baseVersion });
  }

  /** Setup; the salary comes from the quiz unless it is given (J2). */
  setUp(tracker) {
    return this.call('PUT', '/tracker/profile', 200, tracker);
  }

  /** J1 up to the first spend: signed up, the quiz answered, ₹40,000 in the bank, salary on the 1st. */
  async onboard(profile = answers()) {
    await this.signUp();
    await this.takeQuiz(profile);
    await this.setUp({ salaryDay: 1, balancePaise: rs(40_000) });
  }

  event = (op, payload, extra = {}) => ({
    eventId: randomUUID(),
    entityId: randomUUID(),
    occurredAt: new Date(this.j.stack.now()).toISOString(),
    op,
    ...(payload ? { payload } : {}),
    ...extra,
  });

  spend = (rupees, category, change = {}, extra) =>
    this.event(
      'entry.create',
      {
        type: 'expense',
        amountPaise: rs(rupees),
        category,
        entryDate: this.j.stack.today(),
        source: 'manual',
        ...change,
      },
      extra,
    );

  noSpend = () => this.event('day.no_spend', { day: this.j.stack.today() });

  /** Sends the phone's outbox. */
  push(...events) {
    return this.call('POST', '/entries', 200, {
      deviceId: this.deviceId,
      clientTime: new Date(this.j.stack.now()).toISOString(),
      outboxOldestAgeSec: 0,
      events,
    });
  }

  /** Sends events that the journey says are all accepted. */
  async log(...events) {
    const res = await this.push(...events);
    this.j.check.equal(
      'the entries are saved',
      res.results.map((r) => r.status),
      events.map(() => 'applied'),
    );
    return res;
  }

  /** A request the app sends once, with a key so a retry can't do it twice (offline-sync §4). */
  once(path, body, status = 200, key = randomUUID()) {
    return this.call('POST', path, status, body, { 'idempotency-key': key });
  }

  addToGoal(goalId, rupees, direction = 'deposit') {
    return this.once(
      `/goals/${goalId}/deposits`,
      { direction, amountPaise: rs(rupees), depositDate: this.j.stack.today() },
      201,
    );
  }

  /** The coin ledger, oldest first, as `reason coins`. */
  async coinRows() {
    const { entries } = await this.get('/coins/history?limit=100');
    return entries.map((e) => `${e.reason} ${e.coins}`).reverse();
  }

  coins = async () => (await this.get('/coins')).balance;
}

/**
 * `startOn` is the day of the month the journey begins on: the next one from today, so a salary cycle
 * always holds the same days of the month; without it, today. `services` are the other containers it needs.
 */
export async function journey(title, { startOn, services = [] }, steps) {
  const name = basename(process.argv[1], '.mjs');
  const stack = new Stack(name, Number(process.env.JOURNEY_PORT ?? 18080));
  while (startOn && Number(stack.today().slice(8)) !== startOn) stack.offset += 1;
  const check = new Checks();
  const j = {
    stack,
    check,
    member: (n = 0) => new Member(j, NUMBERS[n]),
    step: (text) => console.warn(`- ${text}`),
  };
  console.warn(title);
  try {
    await stack.stop(); // what a run that was cut off left behind
    await stack.start(services);
    await steps(j);
  } catch (err) {
    check.note('the journey reaches its end', false, () =>
      [err.stdout, err.stderr, err.message].filter(Boolean).join('\n'),
    );
  } finally {
    if (process.env.KEEP_STACK !== '1') await stack.stop();
  }
  console.warn(
    `${name}: ${check.passed} right, ${check.failed.length} wrong, ${check.knownWrong.length} known`,
  );
  process.exitCode = check.failed.length > 0 ? 1 : 0;
}
