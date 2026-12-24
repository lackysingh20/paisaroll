/**
 * Each component has a story for every state the design gives it (docs/design/components.md, the States
 * rows) out of: disabled, error, loading, empty and long text. The story's name says the state.
 *
 * There is no story for the largest text: the size is the phone's setting, which a story can't change.
 * Set it on the phone and open the LongText stories.
 */
declare function require(id: 'node:fs'): { readdirSync(path: string): string[] };
declare function require(id: string): Record<string, unknown>;
declare const __dirname: string;
const { readdirSync } = require('node:fs');

const STATES: Record<string, string[]> = {
  ActionChip: ['LongText'],
  AmountInput: ['Empty', 'WithError', 'LongText'],
  AmountText: ['LongText'],
  BottomSheet: ['LongText'],
  Button: ['Disabled', 'LongText'],
  Card: ['Pressable', 'Disabled', 'Loading', 'LongText'],
  Checkbox: ['WithError', 'Disabled', 'LongText'],
  Chip: ['Disabled', 'LongText'],
  ConfirmSheet: ['Standard', 'LongText'],
  Disclaimer: ['LongText'],
  EmiAmountInput: ['WithError', 'LongText'],
  EmptyState: ['WithAction', 'Offline', 'LongText'],
  EntryRow: ['Rejected', 'LongText'],
  Heading: ['LongText'],
  IconButton: ['Pressed', 'Disabled'],
  Loaded: ['Loading'],
  QuizAmountInput: ['Untouched', 'WithError', 'LongText'],
  SegmentedControl: ['LongText'],
  Skeleton: ['Loading'],
  Slider: ['Untouched', 'Dimmed'],
  StateIcon: ['SomethingWentWrong'],
  StatusText: ['Problem', 'LongText'],
  Text: ['LongText'],
  TextField: ['Empty', 'WithError', 'Disabled', 'LongText'],
  Toast: ['LongText', 'WithAction'],
  VoiceInputBar: ['Default'], // empty, with its longest line as the placeholder
};

/** Nothing to say in words, or no state of these in the design. */
const NONE = [
  'AnimatedRows', // only moves its rows
  'ArtImage',
  'BadgeArt',
  'CoinGlyph',
  'Crossfade',
  'FieldError', // drawn by the fields: their WithError
  'Icon',
  'IconTile',
  'ListeningRing',
  'Lottie',
  'MoneyRings',
  'Pressable',
  'ProgressFill',
  'ProvisionalChip',
  'Screen',
  'StepProgress',
];

const FILES = readdirSync(`${__dirname}/../stories`).filter((f) => f.endsWith('.stories.tsx'));
const nameOf = (file: string) => file.replace('.stories.tsx', '');

it('every component is in one of the lists', () => {
  expect([...Object.keys(STATES), ...NONE].sort()).toEqual(FILES.map(nameOf).sort());
});

it.each(Object.entries(STATES))('%s: %j', (component, states) => {
  const stories = Object.keys(require(`../stories/${component}.stories.tsx`));
  expect(stories).toEqual(expect.arrayContaining(states));
});
