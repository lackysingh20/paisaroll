/**
 * HM2 (interaction-pass.md §2.1; PRD §6.2 row 5): the money card opens what you tap. No new number,
 * no red and no "over" styling (product rule 5).
 */
import { lightColors } from '@paisaroll/design-tokens';
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import {
  homeRoutes,
  NOW,
  serve,
  signIn,
  signOut,
  SUMMARY,
  wordsIn,
} from '@/features/home/testing/signed-in-home';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  await signIn();
});
afterEach(async () => {
  jest.useRealTimers();
  await signOut();
});

async function open(url: '/' | '/spends', summary = SUMMARY) {
  serve(homeRoutes({ 'GET /tracker/summary': { status: 200, body: summary } }));
  await renderRouter(APP, { initialUrl: url });
  return screen.findByTestId('card-balance');
}

describe('the money card (HM2)', () => {
  it('on Home, the main amount opens Spends', async () => {
    await open('/');
    const main = screen.getByTestId('card-open');
    expect(main).toHaveProp('accessibilityRole', 'button');
    expect(within(main).getByText('₹9,000')).toBeOnTheScreen();
    await user().press(main);
    await waitFor(() => expect(screen).toHavePathname('/spends'));
  });

  it('on Spends, the main amount isn’t a link: it is already here', async () => {
    const card = await open('/spends');
    expect(within(card).getByText('₹9,000')).toBeOnTheScreen();
    expect(screen.queryByTestId('card-open')).toBeNull();
  });

  it.each(['/', '/spends'] as const)('Spent opens this cycle’s entries, from %s', async (url) => {
    await open(url);
    await user().press(screen.getByTestId('card-spent'));
    await waitFor(() => expect(screen).toHavePathname('/entries'));
    expect(screen).toHaveSearchParams({});
  });

  it.each(['/', '/spends'] as const)('Lifestyle left opens Lifestyle, from %s', async (url) => {
    await open(url);
    await user().press(screen.getByTestId('card-lifestyle'));
    await waitFor(() => expect(screen).toHavePathname('/insights/bucket/lifestyle'));
  });

  it('each area says what it is, with amounts in words', async () => {
    await open('/');
    expect(screen.getByTestId('card-open')).toHaveProp(
      'accessibilityLabel',
      'Left until salary, nine thousand rupees. four hundred nine rupees a day · 22 days to salary',
    );
    expect(screen.getByTestId('card-spent')).toHaveProp(
      'accessibilityLabel',
      'Spent, one thousand three hundred rupees',
    );
    expect(screen.getByTestId('card-lifestyle')).toHaveProp(
      'accessibilityLabel',
      'Lifestyle left, three thousand rupees',
    );
  });

  it('Edit still opens the balance, on its own', async () => {
    const card = await open('/');
    expect(within(screen.getByTestId('card-open')).queryByTestId('card-edit')).toBeNull();
    await user().press(within(card).getByTestId('card-edit'));
    await waitFor(() => expect(screen).toHavePathname('/balance'));
  });

  it('every area is at least 48 high', async () => {
    await open('/');
    for (const id of ['card-open', 'card-spent', 'card-lifestyle', 'card-edit'])
      expect(
        StyleSheet.flatten(screen.getByTestId(id).props.style).minHeight,
      ).toBeGreaterThanOrEqual(48);
  });

  it('beyond the Roll it opens Lifestyle too, in the same plain colours and words', async () => {
    const card = await open('/', { ...SUMMARY, lifestyleLeftPaise: 0, beyondRollPaise: 45_000 });
    const lifestyle = screen.getByTestId('card-lifestyle');
    expect(within(lifestyle).getByText('₹450')).toHaveStyle({
      color: lightColors['text.onInverse'],
    });
    expect(JSON.stringify(screen.toJSON())).not.toContain(lightColors.error);
    expect(wordsIn('card-balance').join(' ')).not.toMatch(/overspen|too much|limit|score/i);
    expect(card).toBeOnTheScreen();
    await user().press(lifestyle);
    await waitFor(() => expect(screen).toHavePathname('/insights/bucket/lifestyle'));
  });
});
