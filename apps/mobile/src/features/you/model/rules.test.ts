import {
  DAILY_TIME_SLOTS,
  emailError,
  faqMatches,
  formatSlot,
  initialOf,
  istDate,
  nameError,
  spellOut,
  supportId,
  withinSupportHours,
} from './rules';

describe('profile rules (contract UpdateMeRequest; PRD §10.3)', () => {
  it.each(['Priya', "D'Souza", 'R.K. Sharma', 'Anne-Marie', 'José', 'प्रिया शर्मा', 'Al'])(
    'accepts %s',
    (name) => expect(nameError(name)).toBeNull(),
  );

  it.each(['', ' ', 'A', '1Priya', '.Priya', 'Priya1', 'x'.repeat(51), 'Priya@'])(
    'rejects %j',
    (name) => expect(nameError(name)).toBe('invalid'),
  );

  it('trims before checking the name', () => expect(nameError('  Priya  ')).toBeNull());

  it('email is optional, and checked when given', () => {
    expect(emailError('')).toBeNull();
    expect(emailError('  ')).toBeNull();
    expect(emailError('priya@example.com')).toBeNull();
    expect(emailError('priya@example')).toBe('invalid');
    expect(emailError('priya example.com')).toBe('invalid');
    expect(emailError('@example.com')).toBe('invalid');
  });
});

describe('daily reminder time (PRD §10.4; contract NotificationPrefs)', () => {
  it('offers 8:00 am to 9:45 pm in 15-minute steps', () => {
    expect(DAILY_TIME_SLOTS[0]).toBe('08:00');
    expect(DAILY_TIME_SLOTS.at(-1)).toBe('21:45');
    expect(DAILY_TIME_SLOTS).toHaveLength(56);
    expect(DAILY_TIME_SLOTS).toContain('21:00');
  });

  it('never offers 10:00 pm to 7:59 am (PRD §10.10 AC6)', () => {
    for (const slot of DAILY_TIME_SLOTS) {
      const [h, m] = slot.split(':').map(Number) as [number, number];
      expect(h * 60 + m).toBeGreaterThanOrEqual(8 * 60);
      expect(h * 60 + m).toBeLessThan(22 * 60);
      expect(m % 15).toBe(0);
    }
  });

  it('reads slots in 12-hour time', () => {
    expect(formatSlot('08:00')).toBe('8:00 am');
    expect(formatSlot('12:15')).toBe('12:15 pm');
    expect(formatSlot('21:00')).toBe('9:00 pm');
  });
});

describe('support (PRD §10.8)', () => {
  const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

  it('the support ID is short, from the random end of the user id, never the phone', () => {
    expect(supportId(USER)).toBe('6C7D8E9F');
  });

  it('spells the ID out for screen readers', () => {
    expect(spellOut('6C7D')).toBe('6 C 7 D');
  });

  it('calls are answered 9 am – 9 pm IST, whatever the phone’s zone', () => {
    // 03:29 UTC = 8:59 am IST; 03:30 UTC = 9:00 am; 15:29 UTC = 8:59 pm; 15:30 UTC = 9:00 pm.
    expect(withinSupportHours(Date.UTC(2026, 11, 20, 3, 29))).toBe(false);
    expect(withinSupportHours(Date.UTC(2026, 11, 20, 3, 30))).toBe(true);
    expect(withinSupportHours(Date.UTC(2026, 11, 20, 15, 29))).toBe(true);
    expect(withinSupportHours(Date.UTC(2026, 11, 20, 15, 30))).toBe(false);
    expect(withinSupportHours(Date.UTC(2026, 11, 20, 17, 0))).toBe(false); // 10:30 pm (AC5)
  });
});

describe('FAQ search', () => {
  const item = { q: 'How do I delete my account?', a: 'Go to You, then Privacy.' };

  it('matches the question or answer, ignoring case and extra spaces', () => {
    expect(faqMatches(item, '')).toBe(true);
    expect(faqMatches(item, '  DELETE ')).toBe(true);
    expect(faqMatches(item, 'privacy')).toBe(true);
    expect(faqMatches(item, 'delete privacy')).toBe(true);
    expect(faqMatches(item, 'coins')).toBe(false);
  });
});

describe('profile card', () => {
  it('uses the first letter of the name, or none', () => {
    expect(initialOf('priya')).toBe('P');
    expect(initialOf('  ')).toBe('');
    expect(initialOf(null)).toBe('');
  });
});

describe('IST dates', () => {
  it('reads a timestamp as its date in Asia/Kolkata', () => {
    expect(istDate('2026-12-05T18:30:00+05:30')).toBe('2026-12-05');
    expect(istDate('2026-12-05T20:00:00Z')).toBe('2026-12-06');
  });
});
