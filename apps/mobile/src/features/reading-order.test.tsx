/**
 * The order a screen reader reads the twelve busiest screens in (docs/design/accessibility.md §6). The
 * stops below are that table's, screen by screen; a stop it doesn't name may come in between.
 * P-Entry's Close is read where it is seen, beside the title; the table still has it last (an open
 * question in lane A's status file).
 */
import { inReadingOrder, reads, type Stop } from '@/core/testing/reads';

import { clearVisitForTests, saveVisit } from './home/model/what-changed';
import { endEveryScreen, EVERY_SCREEN, show, startEveryScreen } from './testing/every-screen';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

beforeEach(startEveryScreen);
afterEach(async () => {
  clearVisitForTests();
  await endEveryScreen();
});

/** The account every-screen.tsx signs in. */
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

const find = (id: string, part?: string) => {
  const s = EVERY_SCREEN.find((e) => e.id === id && e.part === part);
  if (!s) throw new Error(`${id} isn't in the list`);
  return s;
};

const next = '[button] Next';
const back = '[button] Back';
const later = '[button] Do it later';
/** An amount in the quiz: label, hint, box, slider, chips. */
const amount = (label: string, hint: RegExp): Stop[] => [
  label,
  hint,
  new RegExp(`^${label.replace(/[()]/g, '\\$&')}($|, )`),
  `[adjustable] ${label} slider`,
  '[radio] Not sure',
];
const disclaimer = /^PaisaRoll is a money-habits coach/;

const ORDER: [string, string | undefined, Stop[]][] = [
  [
    'P-Quiz1',
    undefined,
    [
      '[button] Close',
      later,
      /^\[header\] Step 1 of 5/,
      'Age',
      '[radio] Prefer not to say',
      'City',
      '[radio] Mumbai',
      '[radio] Other city',
      ...amount('Monthly in-hand salary', /^What reaches your bank/),
      ...amount('Other regular income (optional)', /^Freelance/),
      next,
    ],
  ],
  [
    'P-Quiz2',
    undefined,
    [
      back,
      later,
      '[header] Step 2 of 5. Where does your money go?',
      ...amount('Home & bills', /^Rent or home-loan/),
      ...amount('Daily needs', /^Groceries/),
      ...amount('Family', /^Money sent home/),
      ...amount('Loans & EMIs', /^Other loan/),
      ...amount('Lifestyle', /^Eating out/),
      /spent · .* left$/,
      next,
    ],
  ],
  [
    'P-Quiz3',
    undefined,
    [
      back,
      later,
      /^\[header\] Step 3 of 5/,
      'Your own health insurance',
      '[radio] Yes',
      '[radio] No',
      '[radio] Not sure',
      'Family health insurance',
      '[radio] Not sure',
      'Term life insurance',
      '[radio] Not sure',
      ...amount('Total premium per month (optional)', /^Paying yearly/),
      /^General information only/,
      next,
    ],
  ],
  [
    'P-Quiz4',
    undefined,
    [
      back,
      later,
      /^\[header\] Step 4 of 5/,
      ...amount('Emergency fund today', /^Savings you could use/),
      /^A full emergency fund/,
      next,
    ],
  ],
  [
    'P-Quiz5',
    undefined,
    [
      back,
      later,
      /^\[header\] Step 5 of 5/,
      ...amount('Monthly investments', /^SIPs/),
      '[button] See my money identity',
    ],
  ],
  [
    'P-Plan',
    undefined,
    [
      '[header] Your monthly plan',
      /^This cycle/,
      /Essentials, /,
      /Emergency, /,
      /Lifestyle, /,
      /Monthly Roll, /,
      /Investing, /,
      /^\[button\] Monthly Roll\. At the start.*Added.*Used.*Left now/,
      /^Used/,
      /^Left now/,
      '[button] Update your plan',
      '[button] How we calculated this',
      /^Plans, levels/,
      disclaimer,
    ],
  ],
  [
    'P-Level',
    undefined,
    [
      /^\[image\] You are The Grinder\. Next/,
      '[header] You are The Grinder',
      'Building your financial foundation.',
      '[button] The Rookie',
      '[button] The High Roller',
      "[header] What's stopping you",
      /^Next: /,
      '[header] Your next steps',
      '[button] Change my numbers',
      '[button] How we calculated this',
      /^Plans, levels/,
      disclaimer,
    ],
  ],
  [
    'P-Home',
    undefined,
    [
      /^\[header\] Good morning/,
      /120 coins/,
      /7-day streak/,
      /^Since yesterday/,
      /Left until salary, /,
      /^Updated/,
      /^Income, /,
      /Spent, /,
      /Lifestyle left, /,
      'Add spends by typing',
      '[button] What do you want to add?',
      /You are The Grinder/,
      /Next step\./,
      /^Your weekly check-in is ready/,
      '[button] Start',
    ],
  ],
  [
    'P-Spends',
    undefined,
    [
      '[header] Spends',
      /Salary cycle/,
      '[tab] Activity',
      '[tab] Insights',
      'Left until salary',
      /^Updated/,
      '[button] Edit bank balance',
      /^Income, /,
      /Spent, /,
      /Lifestyle left, /,
      /Emergency fund: /,
      'Add spends by typing',
      '[button] What do you want to add?',
      '[header] Upcoming bills',
      /HDFC Credit Card, /,
      /Rent, /,
      '[header] Recent',
      /Lunch, /,
    ],
  ],
  [
    'P-Entry',
    'spend',
    [
      '[header] Add a spend',
      '[button] Close',
      'Amount',
      /^What was it\?/,
      'Category',
      '[radio] Food',
      '[button] More',
      'Date',
      '[button] Date, Today',
      '[button] Save',
    ],
  ],
  [
    'P-Bills',
    undefined,
    [
      '[header] Bills & EMIs',
      '[button] Close',
      /HDFC Credit Card, .*Due 15 December/,
      '[button] Mark paid',
      '[button] Skip this month',
      /Rent, .*Due 20 December/,
      '[button] Mark paid',
      '[button] Skip this month',
      '[button] Add a bill',
      '[header] Paid this cycle',
      /Gas, /,
    ],
  ],
  [
    'P-Goals',
    undefined,
    [
      '[header] Goals',
      /Emergency fund: /,
      '[button] Add money, Emergency fund',
      /New phone: /,
      '[button] Add money, New phone',
      '[button] New goal',
      '[button] Achieved (1)',
    ],
  ],
  [
    'P-GoalDetail',
    undefined,
    [
      '[header] New phone',
      '[button] Close',
      /^\[progressbar\] New phone: /,
      /^Save .* a month/,
      '[button] Add money',
      '[button] Take money out',
      'By when?',
      '[button] One month earlier',
      '[adjustable] By when?',
      '[button] One month later',
      '[button] Pick a date',
      '[button] Edit',
      '[button] Delete',
      '[header] Money in and out',
      /^Added /,
    ],
  ],
  [
    'P-Insights',
    undefined,
    [
      '[header] Spends',
      /Salary cycle/,
      '[tab] Activity',
      '[tab] Insights',
      /spent so far$/,
      /last month$/,
      '[header] Your plan this month',
      /Home & bills\. /,
      /Daily needs\. /,
      /Family\. /,
      /Loans & EMIs\. /,
      /Lifestyle\. /,
      '[header] Monthly Roll',
      'Available',
      'Used',
      'Left',
      /Your money type\. /,
      '[header] Worth knowing',
      '[button] Day by day',
      '[button] Your month so far',
      '[button] Past months',
      '[button] Report card',
      disclaimer,
    ],
  ],
  [
    'P-You',
    undefined,
    [
      '[header] You',
      'Priya Sharma',
      /^\+91/,
      'priya@example.com',
      '[button] Edit your profile',
      '[header] Your money',
      '[button] Your level',
      '[button] Plan inputs',
      '[button] Salary and salary date',
      '[button] My goals',
      '[button] Bills & EMIs',
      '[button] Categories',
      '[header] Habits',
      '[button] Rewards',
      '[button] Invite friends',
      '[button] Reminders',
      '[header] App',
      '[switch] Haptics',
      /^Appearance/,
      '[button] Privacy & consents',
      '[button] Help',
      '[button] Tools: EMI calculator',
      '[button] About & legal',
      '[button] Log out',
      /^Version/,
    ],
  ],
];

it.each(ORDER)('%s %s', async (id, part, stops) => {
  // Home's line about what changed shows on a later visit.
  saveVisit({ userId: USER, day: '2026-12-09', coins: 100, streak: 6, pendingIds: [] });
  await show(find(id, part));
  expect(inReadingOrder(stops)).toEqual(stops);
  // Nothing is read before the first of them.
  expect(reads()[0]).toEqual(
    typeof stops[0] === 'string' ? stops[0] : expect.stringMatching(stops[0]!),
  );
});

describe('P-MonthlyRead', () => {
  const read = find('P-MonthlyRead');

  it('the first card', async () => {
    await show(read);
    const stops = [
      '[header] Your month',
      '[button] Close',
      /^\[header\] Card 1 of 5/,
      /^You logged/,
      next,
    ];
    expect(inReadingOrder(stops)).toEqual(stops);
  });

  it('a card in the middle: Next, then Back', async () => {
    await show({ ...read, press: ['monthly-read-next'] });
    const stops = ['[button] Close', /^\[header\] Card 2 of 5/, next, back];
    expect(inReadingOrder(stops)).toEqual(stops);
  });

  it('the last card: Done, then Share', async () => {
    await show({ ...read, press: Array<string>(4).fill('monthly-read-next') });
    const stops = ['[button] Close', /^\[header\] Card 5 of 5/, '[button] Done', '[button] Share'];
    expect(inReadingOrder(stops)).toEqual(stops);
  });
});
