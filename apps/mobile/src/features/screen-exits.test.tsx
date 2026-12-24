/**
 * Every exit in the Exits column of docs/product/screens.md §1–10 leads where the column says (day
 * five, lane A). The keys are the parts of the column itself, so an exit added or changed in the doc
 * fails here until it has its check, or is written down as a question for the owner.
 * `screen-exits-extra.test.tsx` checks the other way round: no control leads anywhere else.
 */
import { act, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import * as WebBrowser from 'expo-web-browser';
import { Linking, Share } from 'react-native';

import { platformFetch } from '@/core/api/platform-fetch';
import { clearDraft, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';

import { signOut } from './home/testing/signed-in-home';
import { endEveryScreen, EVERY_SCREEN, show, startEveryScreen } from './testing/every-screen';
import { NOT_BUILT, partsOf, screensColumn, testFile } from './testing/screens-doc';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
const mockPermission = jest.fn();
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: () => mockPermission(),
}));

const fetchMock = platformFetch as jest.Mock;
let openURL: jest.SpyInstance;
let share: jest.SpyInstance;
let browser: jest.SpyInstance;

beforeEach(async () => {
  mockPermission.mockResolvedValue({ granted: true, canAskAgain: true });
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  share = jest
    .spyOn(Share, 'share')
    .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  browser = jest
    .spyOn(WebBrowser, 'openBrowserAsync')
    .mockResolvedValue({ type: WebBrowser.WebBrowserResultType.OPENED });
  await startEveryScreen();
});
afterEach(async () => {
  [openURL, share, browser].forEach((s) => s.mockRestore());
  await endEveryScreen();
});

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
/** From here on, `route` ("GET /goals") answers with this; the rest as before. */
function answers(route: string, status: number, body: unknown) {
  const before = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (req: Request) =>
    `${req.method} ${new URL(req.url).pathname}` === route ? reply(status, body) : before(req),
  );
}
const refuses = (route: string, code: string) =>
  answers(route, 404, { error: { code, message: '' } });
const noQuiz = () => {
  ['GET /assessment', 'GET /profile/financial'].forEach((r) => refuses(r, 'quiz_not_taken'));
  answers('GET /tracker/profile', 200, { salaryDay: 1, salaryPaise: null, nextSalaryDay: null });
};

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const settle = () => act(async () => void jest.advanceTimersByTime(1_500));
const press = async (id: string) => {
  // A test ID, or a button's words.
  const found = /^[a-z0-9_-]+$/.test(id)
    ? await screen.findByTestId(id)
    : (await screen.findAllByRole('button', { name: id }))[0]!;
  await user().press(found);
  await settle();
};
const type = async (id: string, text: string) => {
  await user().type(await screen.findByTestId(id), text);
  await settle();
};
const at = async (path: string) => {
  await settle();
  expect(fullPath()).toBe(path);
};
const shows = async (id: string) => expect(await screen.findByTestId(id)).toBeOnTheScreen();
const find = (id: string, part?: string) => {
  const s = EVERY_SCREEN.find((e) => e.id === id && (part === undefined || e.part === part));
  if (!s) throw new Error(`${id}, ${part} isn't in the list`);
  return s;
};

/** renderRouter adds these to `screen`; its types only say so on the render result. */
const path = () => (screen as unknown as { getPathname(): string }).getPathname();
const fullPath = () =>
  (screen as unknown as { getPathnameWithParams(): string }).getPathnameWithParams();

type Step = () => unknown;
/** Opens `from` ("P-Goals", or "P-Goals, new"), presses each in turn, and lands on `to`. */
const goes =
  (from: string, presses: string[], to: string): Step =>
  async () => {
    const [id, part] = from.split(', ');
    await show(find(id!, part));
    for (const p of presses) await press(p);
    await at(to);
  };
/** The same, on a screen opened by its route after `before`. */
const goesFrom =
  (before: Step, path: string, presses: string[], to: string): Step =>
  async () => {
    await before();
    await renderRouter('./src/app', { initialUrl: path });
    await settle();
    for (const p of presses) await press(p);
    await at(to);
  };
/** Back or Close returns to the screen underneath, not to Home. */
const returns =
  (from: string, back: string, under = '/goals'): Step =>
  async () => {
    const s = find(from.split(', ')[0]!, from.split(', ')[1]);
    await renderRouter('./src/app', { initialUrl: under });
    await settle();
    await act(async () => router.push(s.open as never));
    await screen.findByTestId(s.ready);
    await press(back);
    await at(under);
  };
/** Opens a sheet or part of the same screen. */
const opens =
  (from: string, presses: string[], id: string): Step =>
  async () => {
    const [name, part] = from.split(', ');
    await show(find(name!, part));
    for (const p of presses) await press(p);
    await shows(id);
  };
/** Leaves the app. */
const leaves =
  (from: string, presses: string[], spy: () => jest.SpyInstance, url?: RegExp): Step =>
  async () => {
    const [name, part] = from.split(', ');
    await show(find(name!, part));
    for (const p of presses) await press(p);
    expect(spy()).toHaveBeenCalledTimes(1);
    if (url) expect(spy()).toHaveBeenCalledWith(expect.stringMatching(url));
  };
/** Checked by a test elsewhere, by its title. */
const checkedIn = (file: string, title: string): Step => {
  return () => expect(testFile(file)).toContain(title);
};

const PHONE = '0193a1b2-0000-7000-8000-000000000001';
const EF = '0193a1b2-0000-7000-8000-0000000000ef';
const RENT = '0193a1b2-0000-7000-8000-0000000000b1';
const STATEMENT = '0193a1b2-0000-7000-8000-0000000000aa';
const AUTH = 'core/auth/sign-in.test.tsx';

const signedOutReveal = async () => {
  await saveDraft({ answers: PARITY, step: 5, finished: true });
  await signOut();
};
const quizNext = (step: number): Step =>
  opens(`P-Quiz${step}`, ['quiz-next'], `quiz-step-${step + 1}`);
const quizBack = (step: number): Step =>
  opens(`P-Quiz${step}`, ['quiz-back'], `quiz-step-${step - 1}`);

type Case = Step | { [name: string]: Case } | { ask: string };

const EXITS: Record<string, Record<string, Case>> = {
  'P-Splash': {
    'P-SystemGate': checkedIn(
      'core/shell/system-gate.test.tsx',
      'shows only the gate once the config asks for a newer version',
    ),
    'P-Intro (first launch)': checkedIn(
      'core/shell/app-shell.test.tsx',
      'first launch opens P-Intro',
    ),
    'P-Welcome (no session)': goesFrom(signOut, '/', [], '/welcome'),
    'P-Home (session)': goesFrom(() => undefined, '/', [], '/'),
    'resumes an unfinished quiz/setup': {
      quiz: checkedIn(
        'core/shell/app-shell.test.tsx',
        'an unfinished quiz resumes where it left off',
      ),
      setup: { ask: 'an unfinished setup isn’t resumed: Home opens with its Set up card' },
    },
  },
  'P-SystemGate': {
    'Store page': checkedIn(
      'core/shell/system-gate.test.tsx',
      'update: says so and opens the store',
    ),
    retry: checkedIn(
      'core/shell/system-gate.test.tsx',
      'Retry fetches the config again and lets the app back in when the pause ends',
    ),
  },
  'P-Intro': {
    'P-Quiz1 ("Find my money level")': goes(
      'P-Intro',
      ['intro-next', 'intro-next', 'intro-find'],
      '/quiz',
    ),
    'P-Phone via skip ("Do it later")': goes(
      'P-Intro',
      ['intro-next', 'intro-next', 'intro-later'],
      '/phone?from=skip',
    ),
    'P-Phone login ("I already have an account")': goes(
      'P-Intro',
      ['intro-next', 'intro-next', 'intro-login'],
      '/phone?from=login',
    ),
  },
  'P-Welcome': {
    'P-Quiz1': goes('P-Welcome', ['welcome-find'], '/quiz'),
    'P-Phone (log in)': goes('P-Welcome', ['welcome-login'], '/phone?from=login'),
    'P-Phone (skip path)': goes('P-Welcome', ['welcome-later'], '/phone?from=skip'),
  },
  'P-Phone': {
    'P-OTP': async () => {
      answers('POST /auth/otp/send', 200, { otpRequestId: 'o1', resendAfterSeconds: 30 });
      await show(find('P-Phone'));
      await type('phone-input', '9876543210');
      await press('phone-submit');
      await at('/otp');
    },
  },
  'P-OTP': {
    'P-Consent (new user or new notice version)': checkedIn(
      AUTH,
      'new user: code, then the notice and ticks with the invite pre-filled, then name',
    ),
    'P-Home / P-Setup (returning)': {
      'P-Home': checkedIn(AUTH, 'returning user: straight to Home, never sees consents'),
      'P-Setup': { ask: 'a returning user with no tracker gets Home’s Set up card, not P-Setup' },
    },
    'back to P-Phone ("Change number")': async () => {
      answers('POST /auth/otp/send', 200, { otpRequestId: 'o1', resendAfterSeconds: 30 });
      await show(find('P-Phone'));
      await type('phone-input', '9876543210');
      await press('phone-submit');
      await press('Change number');
      await at('/phone?from=save');
    },
  },
  'P-Consent': {
    'P-Name': checkedIn(
      AUTH,
      'new user: code, then the notice and ticks with the invite pre-filled, then name',
    ),
    'P-Welcome (back = cancel, nothing stored)': {
      ask: 'back goes to P-OTP and its used code; capture-blocking.test.tsx expects that too',
    },
  },
  'P-Name': {
    'P-Setup': checkedIn(AUTH, 'new user who left the quiz part-way: P-Setup after the name'),
  },
  'P-Quiz1': {
    'P-Quiz2': quizNext(1),
    '"Do it later" → P-Phone (skip path) or back to Home (signed in)': {
      'signed out': goesFrom(signOut, '/quiz', ['quiz-later'], '/phone?from=skip'),
      'signed in': goes('P-Quiz1', ['quiz-later'], '/'),
    },
    'under-18 block': checkedIn(
      'features/quiz/QuizScreen.test.tsx',
      'under 18: the block message, the draft cleared, no way on (PRD §4.13 AC6)',
    ),
  },
  'P-Quiz2': { 'P-Quiz3': quizNext(2), back: quizBack(2) },
  'P-Quiz3': { 'P-Quiz4': quizNext(3), back: quizBack(3) },
  'P-Quiz4': { 'P-Quiz5': quizNext(4), back: quizBack(4) },
  'P-Quiz5': {
    'P-Reveal ("See my money identity")': goes('P-Quiz5', ['quiz-next'], '/reveal?fresh=1'),
    back: quizBack(5),
  },
  'P-Reveal': {
    'P-Phone ("Save my plan")': goesFrom(
      signedOutReveal,
      '/reveal',
      ['reveal-save'],
      '/phone?from=save',
    ),
    'P-Share': goes('P-Reveal', ['reveal-share'], '/share/identity'),
    'P-Quiz1 ("Change my numbers")': goes('P-Reveal', ['reveal-change'], '/quiz?step=1'),
    'P-Quiz1 cleared ("Start again")': goes(
      'P-Reveal',
      ['reveal-start-again', 'start-again-confirm'],
      '/quiz',
    ),
    'P-Home ("Done", signed in)': goes('P-Reveal', ['reveal-save'], '/'),
    'P-HowCalc': opens('P-Reveal', ['reveal-how'], 'how-calc'),
  },
  'P-HowCalc': {
    Back: async () => {
      await show(find('P-HowCalc'));
      await press('Close');
      expect(screen.queryByTestId('how-calc')).toBeNull();
      await at('/reveal');
    },
  },
  'P-Plan': {
    'P-PlanInputs': goes('P-Plan', ['plan-update'], '/plan/inputs'),
    'P-HowCalc': opens('P-Plan', ['plan-how'], 'how-calc'),
    'P-Quiz1 (no quiz)': goesFrom(noQuiz, '/plan', ['Find my money level'], '/quiz'),
    'P-Setup': goesFrom(
      () => refuses('GET /plan/current', 'tracker_not_set_up'),
      '/plan',
      ['Set up your tracker'],
      '/setup',
    ),
  },
  'P-PlanInputs': {
    'Save → recalculation summary sheet → P-Plan or P-LevelUp': {
      'P-Plan': checkedIn(
        'features/bridge/plan-inputs.test.tsx',
        'no rise: Done goes to P-Plan, never P-LevelUp',
      ),
      'P-LevelUp': checkedIn(
        'features/bridge/plan-inputs.test.tsx',
        'Save sends the edit, shows what changed, then P-LevelUp when the level rose',
      ),
    },
  },
  'P-Level': {
    'P-Plan': goes('P-Level', ['See your plan'], '/plan'),
    'P-PlanInputs': goes('P-Level', ['Change my numbers'], '/plan/inputs'),
    'P-GoalEdit (EF suggestion)': checkedIn(
      'features/bridge/level.test.tsx',
      'the emergency-fund step suggests the goal',
    ),
    'P-Quiz1 (no quiz)': goesFrom(noQuiz, '/level', ['Find my money level'], '/quiz'),
  },
  'P-LevelUp': {
    'P-Level': goes('P-LevelUp', ['level-up-next'], '/level'),
    'P-Share': checkedIn(
      'features/bridge/level-up-share.test.tsx',
      'Share opens the identity card of the new level, with no amounts',
    ),
    'P-Referral prompt (once, I09)': checkedIn(
      'features/bridge/level-up-invite.test.tsx',
      'Done shows the sheet the first time; Not now then closes the level-up',
    ),
    Home: checkedIn(
      'features/bridge/plan-inputs.test.tsx',
      'plays once per change: a second visit for the same assessment goes home',
    ),
  },
  'P-Home': {
    'P-Spends (money card)': goes('P-Home', ['card-open'], '/spends'),
    'P-AddSheet / P-VoiceText (add bar)': {
      'P-AddSheet': opens('P-Home', ['add-button'], 'add-sheet'),
      'P-VoiceText': async () => {
        await show(find('P-Home'));
        await user().type(await screen.findByTestId('add-bar-input'), 'Lunch 250', {
          submitEditing: true,
        });
        await at('/voice?text=Lunch+250');
      },
    },
    'P-Level (level card)': goes('P-Home', ['home-bridge-open'], '/level'),
    'P-Rewards (coin pill)': goes('P-Home', ['home-coins-open'], '/rewards'),
    'P-StreakSheet (streak chip)': goes('P-Home', ['home-streak-open'], '/rewards/streak'),
    'contextual cards': goes('P-Home', ['home-checkin-start'], '/check-in'),
  },
  'P-Setup': {
    'P-GoalEdit (suggested) or P-Home': {
      'P-GoalEdit': async () => {
        answers('PUT /tracker/profile', 200, {});
        await show(find('P-Setup', 'create'));
        await type('setup-balance', '20000');
        await press('setup-save');
        await at('/goals/new?suggested=emergency');
      },
      'P-Home, from its Later': async () => {
        answers('PUT /tracker/profile', 200, {});
        await show(find('P-Setup', 'create'));
        await type('setup-balance', '20000');
        await press('setup-save');
        await press('goal-suggested-later');
        await at('/');
      },
    },
    'back (edit)': returns('P-Setup, edit', 'salary-edit-save', '/you'),
  },
  'P-FirstSpend': {
    'P-NotifPrime after save': checkedIn(
      'features/home/home.test.tsx',
      'saving it says "Day 1 of your streak" and asks about reminders next',
    ),
    dismiss: async () => {
      await show(find('P-FirstSpend'));
      await press('home-first-spend-skip');
      expect(screen.queryByTestId('home-first-spend')).toBeNull();
      await at('/');
    },
  },
  'P-NotifPrime': {
    'OS permission dialog': checkedIn(
      'features/home/home.test.tsx',
      'after the first spend: Turn on records the consent, then shows the OS dialog',
    ),
    'Not now': checkedIn(
      'features/home/home.test.tsx',
      'Not now: no consent, no OS dialog; offered once more after the check-in, then never',
    ),
  },
  'P-AnalyticsCard': {
    'Allow / Not now → continue': checkedIn(
      'features/home/home.test.tsx',
      'setup makes it due; Allow records the consent once and it never comes back',
    ),
  },
  'P-Spends': {
    'P-Insights (segment)': opens('P-Spends', ['spends-segment-insights'], 'insights-roll'),
    'P-CyclePicker': goes('P-Spends', ['cycle-chip'], '/cycles'),
    'P-Balance': goes('P-Spends', ['card-edit'], '/balance'),
    'P-AddSheet': opens('P-Spends', ['add-button'], 'add-sheet'),
    'P-VoiceText': async () => {
      await show(find('P-Spends'));
      await user().type(await screen.findByTestId('add-bar-input'), 'Lunch 250', {
        submitEditing: true,
      });
      await at('/voice?text=Lunch+250');
    },
    'P-Bills': goes('P-Spends', ['upcoming-bills-see-all'], '/bills'),
    'P-Entry (edit)': checkedIn('core/shell/return-focus.test.tsx', 'an entry, back to its row'),
    'P-EntryList': goes('P-Spends', ['card-spent'], '/entries'),
  },
  'P-AddSheet': {
    'P-Entry (spend / income / investment)': {
      spend: goes('P-AddSheet', ['add-spend'], '/entry/new?type=expense'),
      income: goes('P-AddSheet', ['add-income'], '/entry/new?type=income'),
      investment: goes('P-AddSheet', ['add-investment'], '/entry/new?type=investment'),
    },
    'P-VoiceText': goes('P-AddSheet', ['add-many'], '/voice'),
    'P-Balance': goes('P-AddSheet', ['add-balance'], '/balance'),
    'P-StmtUpload': goes('P-AddSheet', ['add-statement'], '/statement/upload?from=add_sheet'),
    'goal deposit (P-Deposit)': goes(
      'P-AddSheet',
      ['add-goal', `goal-pick-${PHONE}`],
      `/goals/${PHONE}/deposit`,
    ),
    '"No spend today"': checkedIn(
      'core/shell/notification-links.test.tsx',
      'No spend today marks the day and closes the sheet',
    ),
  },
  'P-Entry': {
    'Save → back with Toast': async () => {
      await show(find('P-Entry', 'spend'));
      await type('entry-amount', '250');
      await press('entry-save');
      await at('/');
      expect(await screen.findByTestId('toast')).toBeOnTheScreen();
    },
    'Delete (Undo toast, conflict-log 98 Q33 and 108)': checkedIn(
      'features/spends/delete-undo.test.tsx',
      'from the edit form: closes the form, no question, and Undo brings the row back',
    ),
  },
  'P-VoiceText': {
    'Save N spends → back': goes('P-VoiceText, read', ['voice-save'], '/'),
    'edit an item → inline': opens('P-VoiceText, read', ['item-1-category'], 'category-sheet'),
  },
  'P-Balance': {
    'Save → back': async () => {
      answers('PUT /tracker/balance', 200, {});
      await show(find('P-Balance'));
      await type('balance-amount', '5000');
      await press('balance-save');
      await at('/');
    },
  },
  'P-EntryList': {
    'P-Entry (edit)': async () => {
      await show(find('P-EntryList'));
      await user().press(screen.getByRole('button', { name: /^Lunch/ }));
      await settle();
      expect(path()).toMatch(/^\/entry\/[0-9a-f-]+$/);
    },
  },
  'P-CyclePicker': {
    'Selects a past cycle (read-only views)': goes(
      'P-CyclePicker',
      ['cycle-2026-11-01'],
      '/entries?cycle=2026-11-01',
    ),
  },
  'P-StmtUpload': {
    'P-StmtPattern': checkedIn(
      'features/statements/statements.test.tsx',
      'sends the file, password and tick version once, then shows the pattern',
    ),
    'P-Entry ("Add your spends by hand", when the statement can\'t be read)': checkedIn(
      'features/statements/statements.test.tsx',
      'a statement we couldn’t read offers "Add your spends by hand" (PRD §6.19)',
    ),
    back: returns('P-StmtUpload', 'Close'),
  },
  'P-StmtPattern': {
    'P-StmtReview ("Use this to set up my tracker")': goes(
      'P-StmtPattern',
      ['pattern-use'],
      `/statement/${STATEMENT}/review`,
    ),
    close: returns('P-StmtPattern', 'Close'),
  },
  'P-StmtReview': {
    'Apply → P-Spends with Toast': async () => {
      answers(`POST /statements/${STATEMENT}/apply`, 200, {});
      await show(find('P-StmtReview'));
      await press('review-apply');
      expect(path()).toBe('/spends');
      expect(await screen.findByTestId('toast')).toBeOnTheScreen();
    },
    back: returns('P-StmtReview', 'Back'),
  },
  'P-Bills': {
    'P-BillEdit': goes('P-Bills', [`bill-row-${RENT}`], `/bills/${RENT}`),
    'Mark paid → P-Entry/auto entry': opens('P-Bills', ['Mark paid'], 'mark-paid-sheet'),
  },
  'P-BillEdit': {
    Save: async () => {
      answers(`PATCH /bills/${RENT}`, 200, {});
      await returnsAfter(`/bills/${RENT}`, '/bills', ['bill-save']);
    },
    'Delete (ConfirmSheet)': async () => {
      answers(`DELETE /bills/${RENT}`, 200, {});
      await returnsAfter(`/bills/${RENT}`, '/bills', ['Delete', 'delete-bill-confirm']);
    },
  },
  'P-Goals': {
    'P-GoalDetail': goes('P-Goals', [`goal-${PHONE}`], `/goals/${PHONE}`),
    'P-GoalEdit (new, suggested EF)': {
      new: goes('P-Goals', ['new-goal'], '/goals/new'),
      suggested: goesFrom(
        () => answers('GET /goals', 200, { goals: [] }),
        '/goals',
        ['goals-ef-start'],
        '/goals/new?suggested=emergency',
      ),
    },
    'P-Deposit': goes('P-Goals', [`goal-add-${PHONE}`], `/goals/${PHONE}/deposit`),
  },
  'P-GoalDetail': {
    'P-Deposit (add / take out)': {
      add: goes('P-GoalDetail', ['goal-add-money'], `/goals/${PHONE}/deposit?mode=deposit`),
      'take out': goes(
        'P-GoalDetail',
        ['goal-take-out'],
        `/goals/${PHONE}/deposit?mode=withdrawal`,
      ),
    },
    'P-GoalEdit': goes('P-GoalDetail', ['Edit'], `/goals/${PHONE}/edit`),
    'Delete (ConfirmSheet)': async () => {
      answers(`DELETE /goals/${PHONE}`, 200, {});
      await returnsAfter(`/goals/${PHONE}`, '/goals', ['Delete', 'delete-goal-confirm']);
    },
  },
  'P-GoalEdit': {
    'Start my goal → P-Home (onboarding) or P-GoalDetail': {
      onboarding: async () => {
        answers('PUT /tracker/profile', 200, {});
        answers('POST /goals', 200, { id: EF, kind: 'emergency' });
        await show(find('P-Setup', 'create'));
        await type('setup-balance', '20000');
        await press('setup-save');
        await press('goal-suggested-start');
        await at('/');
      },
      'from Goals, new': async () => {
        answers('POST /goals', 200, { id: PHONE, kind: 'custom' });
        await show(find('P-GoalEdit', 'new'));
        await press('goal-tile-new_phone');
        await type('goal-target', '90000');
        await press('goal-save');
        await at(`/goals/${PHONE}`);
      },
      'from Goals, suggested': async () => {
        answers('POST /goals', 200, { id: EF, kind: 'emergency' });
        await show(find('P-GoalEdit', 'suggested'));
        await press('goal-suggested-start');
        await at(`/goals/${EF}`);
      },
    },
    '"Later"': returns('P-GoalEdit, suggested', 'goal-suggested-later'),
  },
  'P-Deposit': {
    'Save → back with Toast or milestone sheet → maybe P-LevelUp (EF)': {
      'back with Toast': checkedIn(
        'features/goals/add-money.test.tsx',
        'opens P-Deposit; after Save, back on P-Goals with the bar at the new amount',
      ),
      'milestone sheet': checkedIn(
        'features/goals/goals.test.tsx',
        'adds money with an idempotency key; a milestone shows the sheet without the success haptic',
      ),
      'P-LevelUp': checkedIn(
        'features/goals/goals.test.tsx',
        'rose: opens P-LevelUp from the old level',
      ),
    },
  },
  'P-Insights': {
    'P-Bucket': goes('P-Insights', ['insights-bucket-lifestyle'], '/insights/bucket/lifestyle'),
    'P-MoneyType': goes('P-Insights', ['insights-money-type-open'], '/insights/money-type'),
    'P-Grade': goes('P-Insights', ['insights-grade-open'], '/insights/grade'),
    'P-DayMap': goes('P-Insights', ['insights-daymap-open'], '/insights/daymap'),
    'P-MonthlyRead': goes(
      'P-Insights',
      ['insights-monthly-read-open'],
      '/monthly-read?from=insights',
    ),
    'P-EntryList (tiles)': goes(
      'P-Insights',
      ['insights-tile-days_of_work'],
      '/entries?category=eating_out',
    ),
    'P-Plan': { ask: 'nothing on Insights opens P-Plan; "Update your plan" opens P-PlanInputs' },
  },
  'P-Bucket': {
    'P-CategoryMap (remap)': goes('P-Bucket', ['bucket-move'], '/categories'),
    'P-EntryList': goes('P-Bucket', ['bucket-months-entries'], '/entries?bucket=lifestyle'),
  },
  'P-CategoryMap': {
    Save: checkedIn(
      'features/insights/insights.test.tsx',
      'lists every category with its bucket; moving Fun out of Lifestyle confirms in words',
    ),
    reset: checkedIn('features/insights/insights.test.tsx', 'reset to default sends no remaps'),
  },
  'P-DayMap': {
    'Day → P-EntryList (that day)': goes(
      'P-DayMap',
      ['daymap-row-2026-12-05'],
      '/entries?day=2026-12-05',
    ),
  },
  'P-MoneyType': { Back: returns('P-MoneyType', 'Close', '/spends?view=insights') },
  'P-MoneyTypeReveal': {
    'P-Share': goes('P-MoneyTypeReveal', ['money-type-reveal-share'], '/share/money-type'),
    'P-Insights': goes(
      'P-MoneyTypeReveal',
      ['money-type-reveal-insights'],
      '/spends?view=insights',
    ),
  },
  'P-Grade': {
    'P-EntryList (fix one thing)': goes(
      'P-Grade',
      ['grade-fix-one'],
      '/entries?category=eating_out',
    ),
  },
  'P-MonthlyRead': {
    'P-Share': checkedIn(
      'features/insights/monthly-read.test.tsx',
      'Share on the last card opens the identity card from the saved assessment (CL 107 F4)',
    ),
    'P-LevelUp (if level changed)': checkedIn(
      'features/insights/monthly-read.test.tsx',
      'level rose: a teaser, and Done opens the level-up',
    ),
    'Done → Home': checkedIn(
      'features/insights/monthly-read.test.tsx',
      'next month: the milestone with its ETA; Done goes Home',
    ),
  },
  'P-Share': {
    'System share sheet (text)': {
      identity: leaves('P-Share, identity', ['share-send'], () => share),
      'money type': leaves('P-Share, money type', ['share-send'], () => share),
    },
    close: returns('P-Share, money type', 'share-close'),
  },
  'P-CheckIn': {
    'Done → coins Toast → Home': checkedIn(
      'features/checkin/checkin.test.tsx',
      'finishes it on the server, says the coins earned and goes Home',
    ),
    'P-FreezeSheet (day 7)': checkedIn(
      'features/checkin/checkin.test.tsx',
      'ends with the freeze intro; Get a freeze opens the sheet from the check-in',
    ),
  },
  'P-Rewards': {
    'P-CoinHistory': goes('P-Rewards', ['rewards-open-history'], '/rewards/history'),
    'P-Themes': goes('P-Rewards', ['rewards-open-themes'], '/rewards/themes'),
    'P-FreezeSheet': goes('P-Rewards', ['rewards-get-freeze'], '/rewards/freeze'),
    'P-StreakSheet': goes('P-Rewards', ['rewards-how-streaks'], '/rewards/streak'),
    'P-BadgeSheet': goes('P-Rewards', ['rewards-badge-streak_7'], '/rewards/badge/streak_7'),
    'P-Referral': goes('P-Rewards', ['rewards-open-invite'], '/invite?from=rewards'),
  },
  'P-Themes': {
    'Preview → buy (ConfirmSheet) / use': checkedIn(
      'features/rewards/rewards.test.tsx',
      'rewards-theme-buy-sunset',
    ),
  },
  'P-FreezeSheet': {
    'Use 50 coins': async () => {
      answers('POST /streak/freezes', 200, {
        streak: { current: 6, best: 6, freezesHeld: 2, todayLogged: false, lastLoggedDay: null },
        coins: { balance: 70, nextExpiry: null, pendingCoins: 0, tasks: [] },
      });
      await returnsAfter('/rewards/freeze', '/rewards', ['rewards-freeze-confirm']);
    },
    'Not now': returns('P-FreezeSheet', 'rewards-freeze-cancel', '/rewards'),
  },
  'P-StreakSheet': {
    'Get a freeze': goes('P-StreakSheet', ['rewards-streak-get-freeze'], '/rewards/freeze'),
    close: returns('P-StreakSheet', 'rewards-streak-close', '/rewards'),
  },
  'P-BadgeSheet': { Close: returns('P-BadgeSheet', 'rewards-badge-close', '/rewards') },
  'P-Referral': {
    'WhatsApp / system share': {
      WhatsApp: leaves('P-Referral', ['invite-share-whatsapp'], () => openURL, /^https:\/\/wa\.me/),
      share: leaves('P-Referral', ['invite-share'], () => share),
    },
    'copy code': checkedIn(
      'features/you/you-followups.test.tsx',
      'copies the code, says so and tracks the copy channel',
    ),
  },
  'P-You': {
    'All rows below': {
      'P-Setup (edit)': goes('P-You', ['you-row-salary'], '/you/salary'),
      'P-Reminders': goes('P-You', ['you-row-reminders'], '/you/reminders'),
      'P-Privacy': goes('P-You', ['you-row-privacy'], '/you/privacy'),
      'P-Help': goes('P-You', ['you-row-help'], '/you/help'),
      'P-Legal': goes('P-You', ['you-row-legal'], '/you/legal'),
      'P-EMI': goes('P-You', ['you-row-emi'], '/tools/emi'),
      'P-ProfileEdit': goes('P-You', ['you-profile-edit'], '/you/profile'),
    },
    'P-Level': goes('P-You', ['you-row-level'], '/level'),
    'P-PlanInputs': goes('P-You', ['you-row-plan-inputs'], '/plan/inputs'),
    'P-Setup (edit)': goes('P-You', ['you-row-salary'], '/you/salary'),
    'P-Bills': goes('P-You', ['you-row-bills'], '/bills'),
    'P-CategoryMap': goes('P-You', ['you-row-categories'], '/categories'),
    'P-Rewards': goes('P-You', ['you-row-rewards'], '/rewards'),
    'P-Referral': goes('P-You', ['you-row-invite'], '/invite?from=you'),
    'log out (ConfirmSheet)': checkedIn(
      'features/you/you.test.tsx',
      'Log out asks first, then signs out this phone',
    ),
  },
  'P-ProfileEdit': {
    Save: async () => {
      answers('PATCH /me', 200, { name: 'Priya S', phoneMasked: '', email: null });
      await returnsAfter('/you/profile', '/you', ['profile-save']);
    },
    'P-PhoneChange': goes('P-ProfileEdit', ['profile-change-phone'], '/you/phone'),
  },
  'P-PhoneChange': {
    'OTP to the new number → done': async () => {
      answers('POST /auth/otp/send', 200, { otpRequestId: 'o1', resendAfterSeconds: 30 });
      answers('POST /me/phone', 200, { name: 'Priya', phoneMasked: '', email: null });
      await show(find('P-PhoneChange'));
      await type('phone-change-phone', '9876543210');
      await press('phone-change-send-code');
      await type('phone-change-code', '123456');
      await press('phone-change-submit');
      await at('/');
    },
  },
  'P-Reminders': {
    'P-NotifPrime / OS settings': async () => {
      const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
      mockPermission.mockResolvedValue({ granted: false, canAskAgain: false });
      await show(find('P-Reminders'));
      await press('Open settings');
      expect(settings).toHaveBeenCalledTimes(1);
      settings.mockRestore();
    },
  },
  'P-Privacy': {
    'P-Export': goes('P-Privacy', ['privacy-download'], '/you/privacy/export'),
    'P-Delete': goes('P-Privacy', ['privacy-delete-account'], '/you/privacy/delete'),
    'consent toggles': checkedIn(
      'features/you/you.test.tsx',
      'turning analytics off withdraws it at the published version and confirms (AC1)',
    ),
    'statement data delete': checkedIn(
      'features/you/you.test.tsx',
      'Delete data from this statement asks, then deletes it',
    ),
    'legal links': { ask: 'P-Privacy has no legal links, and PRD §10.5 lists none' },
  },
  'P-Export': {
    'OTP → request created': checkedIn(
      'features/you/you.test.tsx',
      'needs a fresh code sent to the account’s own number, then says when it’ll be ready',
    ),
    'download when ready': checkedIn(
      'features/you/you.test.tsx',
      'a ready export downloads in the app',
    ),
  },
  'P-Delete': {
    'OTP → final confirm → P-Welcome (deleted banner)': checkedIn(
      'features/you/you.test.tsx',
      'warns about unsynced entries, needs a code and a final confirm, then signs out',
    ),
  },
  'P-Help': {
    WhatsApp: leaves('P-Help', ['help-whatsapp'], () => openURL, /^https:\/\/wa\.me/),
    'phone call': leaves('P-Help', ['help-call'], () => openURL, /^tel:/),
    'P-FAQ': goes('P-Help', ['help-faq-coins'], '/you/help/coins'),
  },
  'P-FAQ': {
    Back: returns('P-FAQ', 'faq-screen-back', '/you/help'),
    contact: {
      'from Help': returns('P-FAQ', 'faq-contact', '/you/help'),
      'opened from a link': goes('P-FAQ', ['faq-contact'], '/you/help'),
    },
  },
  'P-Legal': {
    'In-app browser: Terms, Privacy Policy, Grievance, Disclaimer': {
      Terms: leaves('P-Legal', ['legal-terms'], () => browser, /terms/),
      'Privacy Policy': leaves('P-Legal', ['legal-privacy'], () => browser, /privacy/),
      Grievance: leaves('P-Legal', ['legal-grievance'], () => browser, /grievance/),
      Disclaimer: leaves('P-Legal', ['legal-disclaimer'], () => browser, /disclaimer/),
    },
  },
  'P-Licences': { Back: returns('P-Licences', 'licences-screen-back', '/you/legal') },
  'P-EMI': {
    'P-BillEdit ("Add as an EMI reminder")': async () => {
      await show(find('P-EMI'));
      await press('Add as an EMI reminder');
      expect(path()).toBe('/bills/new');
    },
  },
};

/** Opens `path` over `under`, presses each, and is back on `under`. */
async function returnsAfter(path: string, under: string, presses: string[]) {
  await renderRouter('./src/app', { initialUrl: under });
  await settle();
  await act(async () => router.push(path as never));
  await settle();
  for (const p of presses) await press(p);
  await at(under);
}

/** Back or Close, for every screen that has one, returns to what was underneath. */
describe('back and close return to the screen underneath', () => {
  it.each([
    ['P-VoiceText, empty', 'Close'],
    ['P-Entry, spend', 'Close'],
    ['P-Balance', 'Close'],
    ['P-EntryList', 'entry-list-back'],
    ['P-CyclePicker', 'Close'],
    ['P-Bills', 'bills-close'],
    ['P-BillEdit, new', 'Close'],
    ['P-GoalDetail', 'goal-detail-close'],
    ['P-GoalEdit, new', 'Close'],
    ['P-Deposit', 'Close'],
    ['P-Bucket', 'bucket-back'],
    ['P-CategoryMap', 'Close'],
    ['P-DayMap', 'daymap-back'],
    ['P-MoneyTypeReveal', 'Close'],
    ['P-Grade', 'Back'],
    ['P-MonthlyRead', 'monthly-read-close'],
    ['P-CheckIn', 'check-in-close'],
    ['P-Rewards', 'rewards-close'],
    ['P-CoinHistory', 'rewards-history-close'],
    ['P-Themes', 'rewards-themes-close'],
    ['P-Referral', 'invite-screen-back'],
    ['P-ProfileEdit', 'profile-screen-back'],
    ['P-PhoneChange', 'phone-screen-back'],
    ['P-Reminders', 'reminders-screen-back'],
    ['P-Privacy', 'privacy-screen-back'],
    ['P-Export', 'export-screen-back'],
    ['P-Delete', 'delete-screen-back'],
    ['P-Help', 'help-screen-back'],
    ['P-Legal', 'legal-screen-back'],
    ['P-EMI', 'Close'],
  ])('%s: %s', (from, back) => returns(from, back)() as Promise<void>);
});

it('every exit in screens.md has its check here, or its question', () => {
  const doc = Object.entries(screensColumn('Exits')).filter(([id]) => !NOT_BUILT.includes(id));
  expect(doc.length).toBeGreaterThan(65);
  const wanted = doc.flatMap(([id, cell]) => partsOf(cell).map((p) => `${id}: ${p}`));
  const here = Object.entries(EXITS).flatMap(([id, e]) => Object.keys(e).map((k) => `${id}: ${k}`));
  expect(here.sort()).toEqual(wanted.sort());
});

function check(name: string, value: Case) {
  if (typeof value === 'function')
    it(name, async () => {
      await value();
      await clearDraft();
    });
  else if ('ask' in value) it.todo(`${name}: a question for the owner: ${String(value.ask)}`);
  else describe(name, () => Object.entries(value).forEach(([n, c]) => check(n, c)));
}
describe.each(Object.keys(EXITS))('%s', (id) => {
  Object.entries(EXITS[id]!).forEach(([name, value]) => check(name, value));
});
