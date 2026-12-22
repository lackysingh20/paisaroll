import { screen, userEvent } from '@testing-library/react-native';

import { EmptyState } from '../src';
import { renderThemed } from './utils';

describe('EmptyState', () => {
  it('has a heading, one line and at most one action', async () => {
    const onPress = jest.fn();
    await renderThemed(
      <EmptyState
        title="No spends yet"
        body="Add what you spent today to see where it goes."
        action={{ label: "Add today's first spend", onPress }}
      />,
    );
    expect(screen.getByRole('header', { name: 'No spends yet' })).toBeOnTheScreen();
    expect(screen.getByText('Add what you spent today to see where it goes.')).toBeOnTheScreen();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await userEvent.setup().press(screen.getByRole('button', { name: "Add today's first spend" }));
    expect(onPress).toHaveBeenCalled();
  });

  it('renders without an action', async () => {
    await renderThemed(<EmptyState title="Nothing here" body="Soon." />);
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });

  it('gives the action a test ID when asked', async () => {
    await renderThemed(
      <EmptyState
        title="Nothing here"
        body="Soon."
        action={{ label: 'New goal', onPress: jest.fn(), testID: 'new-goal' }}
      />,
    );
    expect(screen.getByTestId('new-goal')).toBeOnTheScreen();
  });

  it('shows its art instead of the icon, hidden from screen readers', async () => {
    await renderThemed(
      <EmptyState
        icon="flag"
        art={{ light: 7, dark: 7 }}
        title="No goals yet"
        body="Pick something to save for."
      />,
    );
    expect(screen.queryByTestId('art')).not.toBeOnTheScreen();
    const art = screen.getByTestId('art', { includeHiddenElements: true });
    expect(art.props.accessibilityLabel).toBeUndefined();
    expect(screen.queryByTestId('state-icon', { includeHiddenElements: true })).toBeNull();
  });
});
