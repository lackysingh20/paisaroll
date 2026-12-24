/**
 * An external keyboard on P-Phone, P-OTP, P-Quiz and P-Entry (docs/design/accessibility.md §6.1).
 * Tab goes through the view tree in order on both platforms unless a view asks otherwise, so the stops
 * are checked in the tree's order. Enter in the last box does what the button under the boxes does.
 * Whether focus itself moves so can only be seen on a phone (docs/qa/accessibility-device-checklist.md).
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { platformFetch } from '@/core/api/platform-fetch';

import { endEveryScreen, EVERY_SCREEN, show, startEveryScreen } from './testing/every-screen';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

beforeEach(async () => {
  (platformFetch as jest.Mock).mockClear();
  await startEveryScreen();
});
afterEach(endEveryScreen);

type Node = NonNullable<typeof screen.root>;

const open = (id: string, part?: string) => {
  const s = EVERY_SCREEN.find((e) => e.id === id && e.part === part);
  if (!s) throw new Error(`${id} isn't in the list`);
  return show(s);
};

const words = (n: Node): string =>
  n.children.map((c) => (typeof c === 'string' ? c : words(c))).join('');

/** What Tab stops at, in order, on the screen in front. */
function tabStops(): string[] {
  const out: string[] = [];
  const walk = (n: Node) => {
    const p = n.props;
    if (p['aria-hidden'] === true || p.accessibilityElementsHidden === true) return;
    if (/^RNSTabsScreen/.test(n.type) && p.pointerEvents === 'none') return;
    // None of these may send focus out of its place in the tree.
    for (const jump of [
      'nextFocusForward',
      'nextFocusDown',
      'nextFocusUp',
      'experimental_accessibilityOrder',
    ])
      expect(p[jump]).toBeUndefined();
    const box = n.type === 'TextInput' && p.editable !== false;
    const control = typeof p.onClick === 'function' && p.accessible !== false;
    if ((box || control) && p.focusable !== false && p.accessibilityState?.disabled !== true)
      out.push(String(p.accessibilityLabel ?? words(n)));
    for (const c of n.children) if (typeof c !== 'string') walk(c);
  };
  if (screen.root) walk(screen.root);
  return out;
}

const enter = (testID: string) => fireEvent(screen.getByTestId(testID), 'submitEditing');
const settle = () => act(async () => void jest.advanceTimersByTime(1_000));
const requests = () =>
  (platformFetch as jest.Mock).mock.calls.map(([r]: [Request]) => new URL(r.url).pathname);

const NOT_SURE = 'Not sure';
const quizTop = ['Back', 'Do it later'];

describe('Tab follows what is seen, top to bottom', () => {
  it.each<[string, string | undefined, (string | RegExp)[]]>([
    // Close is in the system's header, which the tree holds after the page and the phone draws above it.
    ['P-Phone', undefined, ['Mobile number', 'Send code', 'Close']],
    ['P-OTP', undefined, ['One-time code, 6 digits', 'Resend code', 'Change number']],
    [
      'P-Quiz1',
      undefined,
      [
        'Close',
        'Do it later',
        'Age',
        'Prefer not to say',
        ...['Mumbai', 'Bengaluru', 'Pune', 'Delhi', 'Hyderabad', 'Chennai', 'Kolkata', 'Jaipur'],
        ...['Nagpur', 'Surat', 'Indore', 'Lucknow', 'Ajmer', 'Satara', 'Rewa', 'Other city'],
        /^Monthly in-hand salary/,
        NOT_SURE,
        /^Other regular income/,
        NOT_SURE,
        'Next',
      ],
    ],
    [
      'P-Quiz2',
      undefined,
      [
        ...quizTop,
        ...[/^Home & bills/, /^Daily needs/, /^Family/, /^Loans & EMIs/, /^Lifestyle/].flatMap(
          (box) => [box, 'None', NOT_SURE],
        ),
        'Next',
      ],
    ],
    [
      'P-Quiz3',
      undefined,
      [
        ...quizTop,
        ...['Yes', 'No', NOT_SURE],
        ...['Yes', 'No', NOT_SURE, 'No family to cover'],
        ...['Yes', 'No', NOT_SURE, 'No one depends on my income'],
        /^Total premium/,
        NOT_SURE,
        'Next',
      ],
    ],
    ['P-Quiz4', undefined, [...quizTop, /^Emergency fund/, 'Nothing yet', NOT_SURE, 'Next']],
    [
      'P-Quiz5',
      undefined,
      [...quizTop, /^Monthly investments/, 'Nothing yet', NOT_SURE, 'See my money identity'],
    ],
    [
      'P-Entry',
      'spend',
      [
        ...['Close', 'Amount', 'What was it? (optional)'],
        ...['Food', 'Eating out', 'Travel', 'Shopping', 'Bills', 'More'],
        ...['Date, Today', 'Save'],
      ],
    ],
    [
      'P-Entry',
      'income',
      [
        ...['Close', 'Amount', 'Bonus', 'Freelance', 'Gift', 'Refund', 'Other'],
        ...['What was it? (optional)', 'Date, Today', 'Save'],
      ],
    ],
  ])('%s %s', async (id, part, stops) => {
    await open(id, part);
    expect(tabStops()).toEqual(
      stops.map((s) => (typeof s === 'string' ? s : expect.stringMatching(s))),
    );
  });
});

describe('Enter', () => {
  const SENT = { otpRequestId: 'r1', channel: 'sms', resendAfterSeconds: 30 };
  const answer = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  const wrong = { error: { code: 'otp_invalid', message: 'That code is wrong.' } };
  /** The server sends codes and takes none. */
  const codes = () =>
    (platformFetch as jest.Mock).mockImplementation(async (r: Request) =>
      r.url.endsWith('/auth/otp/send') ? answer(200, SENT) : answer(400, wrong),
    );
  const sent = (path: string) => requests().filter((r) => r === path).length;

  it('P-Phone: sends the code', async () => {
    await open('P-Phone');
    codes();
    await fireEvent.changeText(screen.getByTestId('phone-input'), '9876543210');
    await act(async () => {
      void enter('phone-input');
    });
    await settle();
    expect(sent('/auth/otp/send')).toBe(1);
    expect(screen).toHavePathname('/otp');
  });

  it('P-Phone: is not sent again while the first is on its way', async () => {
    await open('P-Phone');
    let arrive: (r: Response) => void = () => undefined;
    (platformFetch as jest.Mock).mockImplementation(
      () => new Promise<Response>((done) => (arrive = done)),
    );
    await fireEvent.changeText(screen.getByTestId('phone-input'), '9876543210');
    // Not `enter`: it waits for the handler, and so for the server.
    const press = () =>
      act(async () => void screen.getByTestId('phone-input').props.onSubmitEditing());
    await press();
    await press();
    expect(sent('/auth/otp/send')).toBe(1);
    await act(async () => arrive(answer(200, SENT)));
  });

  it('P-OTP: tries a whole code again, and waits for six digits', async () => {
    await open('P-Phone');
    codes();
    await fireEvent.changeText(screen.getByTestId('phone-input'), '9876543210');
    await enter('phone-input');
    await settle();
    await fireEvent.changeText(screen.getByTestId('otp-input'), '12345');
    await enter('otp-input');
    await settle();
    expect(sent('/auth/otp/verify')).toBe(0);
    await fireEvent.changeText(screen.getByTestId('otp-input'), '123456');
    await settle();
    expect(sent('/auth/otp/verify')).toBe(1);
    await enter('otp-input');
    await settle();
    expect(sent('/auth/otp/verify')).toBe(2);
  });

  it.each([
    [1, 'quiz-extraIncome-box', 'quiz-step-2'],
    [2, 'quiz-lifestyle-box', 'quiz-step-3'],
    [3, 'quiz-premium-box', 'quiz-step-4'],
    [4, 'quiz-emergencyFund-box', 'quiz-step-5'],
    [5, 'quiz-monthlyInvestments-box', 'reveal'],
  ])('P-Quiz%i: goes on from the last box', async (step, box, to) => {
    await open(`P-Quiz${step}`);
    await enter(box);
    await settle();
    if (to === 'reveal') expect(screen).toHavePathname('/reveal');
    else expect(screen.getByTestId(to)).toBeOnTheScreen();
  });

  it('P-Quiz: stays while Next is off, and in a box with more under it', async () => {
    await open('P-Quiz2');
    await enter('quiz-homeBills-box');
    await fireEvent.changeText(screen.getByTestId('quiz-lifestyle-box'), '');
    await enter('quiz-lifestyle-box');
    await settle();
    expect(screen.getByTestId('quiz-step-2')).toBeOnTheScreen();
  });

  it('P-Entry: saves from the last box, or says what is missing', async () => {
    await open('P-Entry', 'spend');
    await enter('entry-note');
    expect(screen.getByText('Enter an amount')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('entry-amount'), '250');
    await enter('entry-note');
    await settle();
    expect(screen.queryByTestId('entry-save')).toBeNull();
  });
});
