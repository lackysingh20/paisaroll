import { act, render, screen } from '@testing-library/react-native';
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import { Text } from 'react-native';

import { useOnline } from './useOnline';

const Probe = () => <Text>{useOnline() ? 'online' : 'offline'}</Text>;

let emit: (state: NetworkState) => void;
let answerRead: (state: NetworkState) => void;

beforeEach(() => {
  (getNetworkStateAsync as jest.Mock).mockReturnValue(
    new Promise((resolve) => (answerRead = resolve)),
  );
  (addNetworkStateListener as jest.Mock).mockImplementation((listener) => {
    emit = listener;
    return { remove: jest.fn() };
  });
});

describe('useOnline (PRD §3.2 "Needs internet")', () => {
  it('follows airplane mode on and off', async () => {
    await render(<Probe />);
    await act(async () => answerRead({ isConnected: true }));
    expect(screen.getByText('online')).toBeOnTheScreen();
    await act(async () => emit({ isConnected: false, isInternetReachable: false }));
    expect(screen.getByText('offline')).toBeOnTheScreen();
    await act(async () => emit({ isConnected: true, isInternetReachable: true }));
    expect(screen.getByText('online')).toBeOnTheScreen();
  });

  it('counts Wi-Fi without internet as online, so the action can try and say what happened', async () => {
    await render(<Probe />);
    await act(async () => answerRead({ isConnected: true, isInternetReachable: false }));
    expect(screen.getByText('online')).toBeOnTheScreen();
  });

  it('keeps a change heard while the first read was still on its way', async () => {
    await render(<Probe />);
    await act(async () => emit({ isConnected: false }));
    await act(async () => answerRead({ isConnected: true })); // read before the change
    expect(screen.getByText('offline')).toBeOnTheScreen();
  });
});
