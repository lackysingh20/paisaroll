import { describe, expect, it } from 'vitest';
import {
  BUCKET_IDS,
  CATEGORIES_V1,
  CATEGORY_IDS,
  bucketOf,
  categorize,
  rollUp,
} from '../src/categories';
import { rupees } from '../src/money';

describe('categories v1 (D4, master plan §2.3)', () => {
  it('the data file has the eleven categories (D4 + eating_out, CL 61) and five plan buckets', () => {
    expect(CATEGORY_IDS).toEqual([
      'food',
      'eating_out',
      'travel',
      'shopping',
      'bills',
      'rent',
      'family',
      'emis',
      'health',
      'fun',
      'other',
    ]);
    expect(CATEGORIES_V1.categories.map((c) => c.id)).toEqual([...CATEGORY_IDS]);
    expect(CATEGORIES_V1.buckets.map((b) => b.id)).toEqual([...BUCKET_IDS]);
  });

  it('default buckets follow master plan §2.3 and CL 61 (Eating out is Lifestyle)', () => {
    expect(Object.fromEntries(CATEGORY_IDS.map((c) => [c, bucketOf(c)]))).toEqual({
      food: 'daily_needs',
      eating_out: 'lifestyle',
      travel: 'daily_needs',
      shopping: 'lifestyle',
      bills: 'home_bills',
      rent: 'home_bills',
      family: 'family',
      emis: 'loans_emis',
      health: 'daily_needs',
      fun: 'lifestyle',
      other: 'lifestyle',
    });
  });

  it("honours the user's remaps", () => {
    expect(bucketOf('food', { food: 'lifestyle' })).toBe('lifestyle');
    expect(bucketOf('travel', { food: 'lifestyle' })).toBe('daily_needs');
  });

  it('no keyword belongs to two categories', () => {
    const all = CATEGORIES_V1.categories.flatMap((c) => c.keywords);
    expect(new Set(all).size).toBe(all.length);
  });

  it('categorizes by the first word that is a keyword, else Other', () => {
    expect(categorize(['lunch'])).toBe('food');
    expect(categorize(['paid', 'for', 'petrol'])).toBe('travel');
    expect(categorize(['Electricity'])).toBe('bills');
    expect(categorize(['gift'])).toBe('other');
    expect(categorize([])).toBe('other');
  });

  it('includes the statement parser words (WS5)', () => {
    for (const [w, c] of [
      ['pharmacy', 'health'],
      ['dth', 'bills'],
      ['loan', 'emis'],
      ['cinema', 'fun'],
      ['kirana', 'food'],
    ] as const)
      expect(categorize([w])).toBe(c);
  });

  it('restaurants and food delivery are Eating out; groceries stay Food (CL 61, engine-spec §6.3)', () => {
    expect(categorize(['swiggy'])).toBe('eating_out');
    expect(categorize(['Zomato'])).toBe('eating_out');
    expect(categorize(['restaurant'])).toBe('eating_out');
    expect(categorize(['kirana'])).toBe('food');
    expect(categorize(['doodh'])).toBe('food');
  });

  it('chai is Food (owner, 2026-12-23; categories.md §2 lists chai under Food)', () => {
    expect(categorize(['chai'])).toBe('food');
  });

  it('categories.md §9.1 seed words (orchestrator, 2026-12-23; lane M found them missing)', () => {
    const seeds: [string[], string][] = [
      [['cafe'], 'eating_out'],
      [['dhaba'], 'eating_out'],
      [['bus'], 'travel'],
      [['diesel'], 'travel'],
      [['parking'], 'travel'],
      [['shoes'], 'shopping'],
      [['maintenance'], 'bills'],
      [['pg'], 'rent'],
      [['mummy'], 'family'],
      [['school', 'fees'], 'family'],
      [['tuition'], 'family'],
      [['gym'], 'health'],
      [['medicines'], 'health'],
      [['chemist'], 'health'],
      [['pub'], 'fun'],
      [['party'], 'fun'],
    ];
    for (const [words, category] of seeds)
      expect(categorize(words), words.join(' ')).toBe(category);
  });

  it('categories.md §9.1 seed words, batch 2 (orchestrator, 2026-12-23): 86 more', () => {
    // Held back for the owner (SW3): bhai, maa, didi, papa, behen, ghar, kids, food. Coffee waits
    // on the owner (L4). Skipped by the orchestrator: test, lab, local, sale, game, prime, bill,
    // parcel. No plurals (G12).
    const seeds: Record<string, string[]> = {
      food: [
        'breakfast',
        'nashta',
        'tiffin',
        'dabba',
        'snack',
        'fruits',
        'milk',
        'ration',
        'atta',
        'rice',
        'blinkit',
        'zepto',
        'instamart',
        'bigbasket',
        'dmart',
      ],
      eating_out: [
        'café',
        'pizza',
        'burger',
        'biryani',
        'takeaway',
        'dine',
        'eat out',
        'eating out',
      ],
      travel: [
        'rickshaw',
        'cab',
        'taxi',
        'rapido',
        'train',
        'irctc',
        'fuel',
        'cng',
        'toll',
        'fastag',
        'flight',
      ],
      shopping: [
        'shopping',
        'flipkart',
        'ajio',
        'meesho',
        'nykaa',
        'clothes',
        'kapde',
        'shirt',
        'jeans',
        'chappal',
        'mall',
        'gadget',
        'electronics',
        'headphones',
      ],
      bills: [
        'light bill',
        'cylinder',
        'lpg',
        'internet',
        'postpaid',
        'mobile bill',
        'society',
        'premium',
      ],
      rent: ['hostel', 'room rent', 'flat rent', 'landlord'],
      family: ['ghar bheja', 'sent home', 'parents', 'family'],
      emis: [
        'kist',
        'installment',
        'bike emi',
        'car emi',
        'phone emi',
        'home loan',
        'personal loan',
        'card emi',
      ],
      health: ['medicine', 'checkup'],
      fun: [
        'film',
        'netflix',
        'hotstar',
        'spotify',
        'ott',
        'drinks',
        'beer',
        'outing',
        'concert',
        'trip',
        'holiday',
        'vacation',
      ],
    };
    for (const [category, words] of Object.entries(seeds))
      for (const w of words) expect(categorize(w.split(' ')), w).toBe(category);
  });

  it('conflict-log 107 L4: coffee is a Food word (categories.md §9.1)', () => {
    expect(categorize(['coffee'])).toBe('food');
  });

  // "didi" waits: parser.test.ts expects "gift didi" to stay Other (categories.md: gift → Other).
  it('conflict-log 107 J7: typed-only words count for typed entries, never as statement keywords', () => {
    const typed: [string, string][] = [
      ['bhai', 'family'],
      ['maa', 'family'],
      ['papa', 'family'],
      ['behen', 'family'],
      ['ghar', 'family'],
      ['kids', 'family'],
      ['food', 'food'],
    ];
    for (const [w, category] of typed) expect(categorize([w]), w).toBe(category);
    // The statement parser reads `keywords` only, so these never reach a bank narration.
    const statementWords = CATEGORIES_V1.categories.flatMap((c) => c.keywords);
    for (const [w] of typed) expect(statementWords, w).not.toContain(w);
  });

  it('conflict-log 107 G12: the dictionary lists plurals, so a plural matches as its word does', () => {
    const plurals: [string, string][] = [
      ['snacks', 'food'],
      ['dinners', 'food'],
      ['restaurants', 'eating_out'],
      ['pizzas', 'eating_out'],
      ['cabs', 'travel'],
      ['flights', 'travel'],
      ['shirts', 'shopping'],
      ['recharges', 'bills'],
      ['hostels', 'rent'],
      ['loans', 'emis'],
      ['hospitals', 'health'],
      ['doctors', 'health'],
      ['movies', 'fun'],
      ['trips', 'fun'],
    ];
    for (const [w, category] of plurals) expect(categorize([w]), w).toBe(category);
  });

  it('a two-word keyword matches two words in a row, and only together', () => {
    expect(categorize(['paid', 'school', 'fees'])).toBe('family');
    expect(categorize(['school'])).toBe('other');
    expect(categorize(['fees', 'school'])).toBe('other');
  });

  it('PROPOSED (G28): Eating out beats Food when both appear in the same part', () => {
    expect(categorize(['lunch', 'from', 'swiggy'])).toBe('eating_out');
    expect(categorize(['zomato', 'dinner'])).toBe('eating_out');
    // every other mix keeps the first keyword (§6.3 rule 2)
    expect(categorize(['petrol', 'swiggy'])).toBe('travel');
    expect(categorize(['swiggy', 'petrol'])).toBe('eating_out');
  });

  it('CAT-1 … CAT-3: Eating out rolls up to Lifestyle and users can still remap it', () => {
    expect(bucketOf('eating_out')).toBe('lifestyle');
    const entries = [
      { category: 'food', amount: rupees(600) },
      { category: 'eating_out', amount: rupees(450) },
      { category: 'rent', amount: rupees(12_000) },
    ] as const;
    expect(rollUp(entries)).toEqual({
      home_bills: rupees(12_000),
      daily_needs: rupees(600),
      family: 0,
      loans_emis: 0,
      lifestyle: rupees(450),
    });
    expect(rollUp(entries, { eating_out: 'daily_needs' })).toMatchObject({
      daily_needs: rupees(1_050),
      lifestyle: 0,
    });
  });

  it('rolls categories up into buckets, with remaps, and lists every bucket', () => {
    const r = rollUp(
      [
        { category: 'food', amount: rupees(250) },
        { category: 'travel', amount: rupees(80) },
        { category: 'rent', amount: rupees(15_000) },
        { category: 'shopping', amount: rupees(1_200) },
      ],
      { travel: 'lifestyle' },
    );
    expect(r).toEqual({
      home_bills: rupees(15_000),
      daily_needs: rupees(250),
      family: 0,
      loans_emis: 0,
      lifestyle: rupees(1_280),
    });
  });
});
