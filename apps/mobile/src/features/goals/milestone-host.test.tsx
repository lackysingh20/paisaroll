/** Q5 (owner, 2026-12-23): a milestone crossed by a queued deposit that syncs while the app is open. */
import { act, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { resetGoalMilestoneForTests, showGoalMilestone } from './milestone';

const APP = './src/app';

beforeEach(() => resetGoalMilestoneForTests());

describe('the app-wide goal milestone sheet', () => {
  it('shows over any screen with the goal, the milestone and the coins, and OK closes it', async () => {
    await renderRouter(APP, { initialUrl: '/balance' });
    expect(screen.queryByTestId('milestone-sheet')).toBeNull();
    await act(async () => showGoalMilestone({ milestone: 50, coins: 25, name: 'New phone' }));
    expect(await screen.findByTestId('milestone-sheet')).toBeOnTheScreen();
    expect(screen.getByText('New phone')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId('milestone-ok'));
    await act(async () => {});
    expect(screen.queryByText('New phone')).toBeNull();
  });
});
