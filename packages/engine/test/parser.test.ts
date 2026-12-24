import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { parseEntries } from '../src/parser';
import { addDays, localDate } from '../src/dates';
import { entryDateStatus } from '../src/tracker';
import { rupees } from '../src/money';

const item = (label: string, inr: number, category: string, dayOffset = 0) => ({
  label,
  amount: rupees(inr),
  category,
  dayOffset,
});

describe('text parser (D7: rules only, English and Hinglish)', () => {
  it('WS-1 brief examples', () => {
    expect(parseEntries('Aaj 240 ka lunch')).toEqual({
      items: [item('lunch', 240, 'food')],
      unparsed: [],
    });
    expect(parseEntries('Lunch 250, auto 80')).toEqual({
      items: [item('lunch', 250, 'food'), item('auto', 80, 'travel')],
      unparsed: [],
    });
    expect(parseEntries('kal 500 petrol')).toEqual({
      items: [item('petrol', 500, 'travel', -1)],
      unparsed: [],
    });
  });

  it('splits on commas, "and", "aur", semicolons and new lines', () => {
    const r = parseEntries('chai 20 and samosa 30 aur auto 60;\nrent 15000');
    expect(r.items.map((i) => [i.label, i.amount])).toEqual([
      ['chai', rupees(20)],
      ['samosa', rupees(30)],
      ['auto', rupees(60)],
      ['rent', rupees(15_000)],
    ]);
  });

  it('reads Indian grouping, decimals, currency marks and a k suffix', () => {
    const amounts = (s: string) => parseEntries(s).items.map((i) => i.amount);
    expect(amounts('rent 1,20,000')).toEqual([rupees(1_20_000)]);
    expect(amounts('rent ₹15,000')).toEqual([rupees(15_000)]);
    expect(amounts('Rs. 99.50 recharge')).toEqual([rupees(99.5)]);
    expect(amounts('Rs 250 lunch, 80rs auto, ₹40/- chai')).toEqual([
      rupees(250),
      rupees(80),
      rupees(40),
    ]);
    expect(amounts('petrol 2k, phone 1.5k')).toEqual([rupees(2_000), rupees(1_500)]);
  });

  it('a date word applies to its part and the parts after it', () => {
    const r = parseEntries('kal lunch 250, auto 80, aaj chai 20');
    expect(r.items.map((i) => i.dayOffset)).toEqual([-1, -1, 0]);
    expect(parseEntries('parso 300 movie').items[0]!.dayOffset).toBe(-2);
    expect(parseEntries('day before yesterday 300 movie').items[0]!.dayOffset).toBe(-2);
    expect(parseEntries('yesterday dinner 400').items[0]!.dayOffset).toBe(-1);
    expect(parseEntries('today dinner 400').items[0]!.dayOffset).toBe(0);
  });

  it('drops filler words from the label and keeps the rest', () => {
    expect(parseEntries('500 ka petrol dala').items[0]).toEqual(item('petrol dala', 500, 'travel'));
    expect(parseEntries('spent 1200 on myntra').items[0]).toEqual(
      item('myntra', 1_200, 'shopping'),
    );
    // Conflict-log 107 J7 (approved): "didi" is a typed-only Family word, so a gift to didi is Family.
    expect(parseEntries('gift for didi 2000').items[0]).toEqual(item('gift didi', 2_000, 'family'));
  });

  it('Hinglish words find their category', () => {
    const cat = (s: string) => parseEntries(s).items[0]!.category;
    expect(cat('sabzi 120')).toBe('food');
    expect(cat('doodh 60')).toBe('food');
    expect(cat('khana 300')).toBe('food');
    expect(cat('dawai 450')).toBe('health');
    expect(cat('kiraya 12000')).toBe('rent');
    expect(cat('bijli bill 1800')).toBe('bills');
  });

  it('a part with no amount, or an amount outside ₹1–₹10,00,000, is returned unparsed', () => {
    expect(parseEntries('lunch, auto 80')).toEqual({
      items: [item('auto', 80, 'travel')],
      unparsed: ['lunch'],
    });
    expect(parseEntries('car 20,00,000').unparsed).toEqual(['car 20,00,000']);
    expect(parseEntries('chai 0').unparsed).toEqual(['chai 0']);
    expect(parseEntries('  ,  , ')).toEqual({ items: [], unparsed: [] });
  });

  it('with two numbers in a part, the first is the amount and the part is flagged', () => {
    const r = parseEntries('2 coffee 300');
    // conflict-log 107 L4: 'coffee' is a Food word now; this test is about the amount rule.
    expect(r.items).toEqual([{ ...item('coffee 300', 2, 'food'), ambiguous: true }]);
  });

  it('only its own date words are date words: inherited object keys are ordinary words', () => {
    for (const w of ['constructor', 'toString', 'hasOwnProperty', 'valueOf'])
      expect(parseEntries(`${w} 50`)).toEqual({
        items: [item(w.toLowerCase(), 50, 'other')],
        unparsed: [],
      });
  });

  it('P-13 … P-15: restaurants and delivery are Eating out (CL 61); with Food words too, Eating out wins (PROPOSED, G28)', () => {
    expect(parseEntries('Swiggy 320').items).toEqual([item('swiggy', 320, 'eating_out')]);
    expect(parseEntries('zomato 450, kirana 600').items).toEqual([
      item('zomato', 450, 'eating_out'),
      item('kirana', 600, 'food'),
    ]);
    expect(parseEntries('lunch from swiggy 320').items).toEqual([
      item('lunch from swiggy', 320, 'eating_out'),
    ]);
  });

  it("the statement parser's words (WS5 request) find their category in typed entry too", () => {
    const words: [string, string][] = [
      ...['hospital', 'clinic', 'pharmacy', 'medical', 'doctor', 'diagnostic'].map(
        (w): [string, string] => [w, 'health'],
      ),
      ...['broadband', 'wifi', 'water', 'gas', 'insurance', 'dth'].map((w): [string, string] => [
        w,
        'bills',
      ]),
      ['emi', 'emis'],
      ['loan', 'emis'],
      ['movie', 'fun'],
      ['cinema', 'fun'],
      ...['grocery', 'groceries', 'kirana', 'vegetables'].map((w): [string, string] => [w, 'food']),
    ];
    for (const [word, category] of words) {
      expect(parseEntries(`${word} 500`).items, word).toEqual([item(word, 500, category)]);
    }
  });

  it('sau, hazaar, dedh and dhai multiply the number they follow (D-18, §15.1)', () => {
    const read = (s: string) => parseEntries(s).items.map((i) => [i.label, i.amount]);
    expect(read('5 sau doodh')).toEqual([['doodh', rupees(500)]]);
    expect(read('2 hazaar petrol')).toEqual([['petrol', rupees(2_000)]]);
    expect(read('dedh hazaar rent')).toEqual([['rent', rupees(1_500)]]);
    expect(read('dhai hazaar rent')).toEqual([['rent', rupees(2_500)]]);
    expect(read('dedh sau chai')).toEqual([['chai', rupees(150)]]);
    expect(read('dhai sau chai')).toEqual([['chai', rupees(250)]]);
    expect(read('Rent ₹1.1 Hazaar')).toEqual([['rent', rupees(1_100)]]);
    expect(read('kal 2 hazaar ka petrol aur 5 sau ka khana')).toEqual([
      ['petrol', rupees(2_000)],
      ['khana', rupees(500)],
    ]);
    // Another spelling (seed: extend from data).
    expect(read('2 hazar petrol')).toEqual([['petrol', rupees(2_000)]]);
  });

  it('a multiplier counts only straight after its number, and the range still holds', () => {
    expect(parseEntries('sau chai')).toEqual({ items: [], unparsed: ['sau chai'] });
    expect(parseEntries('dedh chai')).toEqual({ items: [], unparsed: ['dedh chai'] });
    expect(parseEntries('2000 hazaar car')).toEqual({ items: [], unparsed: ['2000 hazaar car'] });
    expect(parseEntries('1 hazaar 5 sau rent').items).toEqual([
      { ...item('5 sau rent', 1_000, 'rent'), ambiguous: true },
    ]);
  });

  it('a number word V1 does not read leaves the part for the user, never ₹2 (§19 G7)', () => {
    for (const text of ['2 lakh car', 'car 1.5 lac', '2 lakhs car', '1 crore', '2 thousand rent'])
      expect(parseEntries(text)).toEqual({ items: [], unparsed: [text] });
    expect(parseEntries('dedh lakh car').unparsed).toEqual(['dedh lakh car']);
  });

  it('"&" and "+" split items (D-18, P-17)', () => {
    for (const text of ['lunch 250 + auto 80', 'lunch 250 & auto 80', 'lunch 250+auto 80'])
      expect(parseEntries(text)).toEqual({
        items: [item('lunch', 250, 'food'), item('auto', 80, 'travel')],
        unparsed: [],
      });
    // A name written with "&" stays whole.
    expect(parseEntries('H&M 500').items).toEqual([item('h&m', 500, 'other')]);
  });

  it('only a valid Indian or international grouping joins digits across a comma (D-16, P-12)', () => {
    const amounts = (s: string) => parseEntries(s).items.map((i) => i.amount);
    expect(parseEntries('Lunch 250,80 auto')).toEqual({
      items: [item('lunch', 250, 'food'), item('auto', 80, 'travel')],
      unparsed: [],
    });
    expect(amounts('rent 1,200')).toEqual([rupees(1_200)]);
    expect(amounts('rent 1,20,000')).toEqual([rupees(1_20_000)]);
    expect(amounts('rent 120,000')).toEqual([rupees(1_20_000)]);
    expect(amounts('rent 1,000,000')).toEqual([rupees(10_00_000)]);
    expect(amounts('rent 1,200.50')).toEqual([rupees(1_200.5)]);
    expect(amounts('rent 1,200,80 auto')).toEqual([rupees(1_200), rupees(80)]);
    expect(amounts('chai 99.50,100 auto')).toEqual([rupees(99.5), rupees(100)]);
    expect(amounts('lunch 250,1,200 rent')).toEqual([rupees(250), rupees(1_200)]);
    expect(amounts('chai 20,30,40')).toEqual([rupees(20), rupees(30), rupees(40)]);
  });

  it('every valid grouping of an amount in range reads as that amount (property)', () => {
    const western = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
    const indian = (n: number) => n.toLocaleString('en-IN');
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10_00_000 }), (n) => {
        for (const s of [String(n), western(n), indian(n)])
          expect(parseEntries(`rent ${s}`).items.map((i) => i.amount)).toEqual([rupees(n)]);
      }),
    );
  });

  it('P-18: "kal 500 petrol" typed on salary day is dated in the cycle that just closed (CL 63)', () => {
    const typedOn = localDate('2026-12-01');
    const [p] = parseEntries('kal 500 petrol').items;
    const on = addDays(typedOn, p!.dayOffset);
    expect(on).toBe('2026-11-30');
    expect(entryDateStatus(on, typedOn, 1)).toBe('late_closed');
  });

  it('never throws and never returns a negative or zero amount (property)', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 120 }), (s) => {
        const r = parseEntries(s);
        for (const i of r.items) {
          expect(i.amount).toBeGreaterThanOrEqual(100);
          expect(i.amount).toBeLessThanOrEqual(10_00_000_00);
          expect(Number.isSafeInteger(i.amount)).toBe(true);
          expect(i.dayOffset).toBeLessThanOrEqual(0);
        }
      }),
      { numRuns: 5_000 },
    );
  });
});
