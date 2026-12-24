import { useNavigation } from 'expo-router';
import { useCallback, useSyncExternalStore } from 'react';

/**
 * Whether this tab is the selected one, also while a sheet or another screen covers it.
 * `useIsFocused` is false there, and a control that isn't rendered can't get focus back when the
 * sheet closes (accessibility.md §3.4).
 */
export function useTabSelected(name: string): boolean {
  const navigation = useNavigation();
  const subscribe = useCallback(
    (changed: () => void) => {
      const stops = (['focus', 'blur', 'state'] as const).map((event) =>
        navigation.addListener(event as 'state', changed),
      );
      return () => stops.forEach((stop) => stop());
    },
    [navigation],
  );
  return useSyncExternalStore(subscribe, () => {
    const tabs = navigation.getState();
    return tabs?.routes[tabs.index]?.name === name;
  });
}
