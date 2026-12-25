import { durations } from '@paisaroll/design-tokens';
import { fireEvent, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Animated } from 'react-native';

import { AnimatedList, Text, ThemeProvider } from '../src';
import { mockReduceMotion, renderThemed } from './utils';

let timing: jest.SpyInstance;
/** What was animated since the last call: target and milliseconds. */
const runs = () => {
  const out = timing.mock.calls.map(([, c]) => [c.toValue, c.duration]);
  timing.mockClear();
  return out;
};
beforeEach(() => {
  timing = jest.spyOn(Animated, 'timing').mockImplementation(
    (value, config) =>
      ({
        start: (done?: (r: { finished: boolean }) => void) => {
          (value as Animated.Value).setValue(config.toValue as number);
          done?.({ finished: true });
        },
        stop: jest.fn(),
      }) as never,
  );
  mockReduceMotion(false);
});
afterEach(() => jest.restoreAllMocks());

const themed = (ui: ReactElement) => <ThemeProvider scheme="light">{ui}</ThemeProvider>;
const list = (ids: string[], { listKey = 'all', loading = false } = {}) => (
  <AnimatedList
    items={ids}
    keyOf={(id) => id}
    listKey={listKey}
    loading={loading}
    header={<Text>Header</Text>}
    renderItem={(id) => <Text>{id}</Text>}
  />
);
const shown = () => screen.queryAllByText(/^[a-z]$/).map((n) => n.props.children);

describe('AnimatedList', () => {
  it('mounts the first rows of a long list, under its header', async () => {
    await renderThemed(list(Array.from({ length: 500 }, (_, i) => `row ${i}`)));
    expect(screen.getByText('Header')).toBeOnTheScreen();
    expect(screen.getByText('row 0')).toBeOnTheScreen();
    expect(screen.queryAllByText(/^row/).length).toBeLessThan(40);
  });

  it('a new row expands over short, a removed one collapses and goes', async () => {
    const view = await renderThemed(list(['b', 'c']));
    expect(runs()).toEqual([]);
    await view.rerender(themed(list(['a', 'b', 'c'])));
    expect(runs()).toEqual([[1, durations.short]]);
    expect(shown()).toEqual(['a', 'b', 'c']);
    await view.rerender(themed(list(['a', 'c'])));
    expect(runs()).toEqual([[0, durations.short]]);
    expect(shown()).toEqual(['a', 'c']);
  });

  it('a new filter is a new list: nothing expands or collapses', async () => {
    const view = await renderThemed(list(['a', 'b']));
    await view.rerender(themed(list(['c'], { listKey: 'some' })));
    expect(runs()).toEqual([]);
    expect(shown()).toEqual(['c']);
  });

  it('rows that were loading fade in together, once', async () => {
    const view = await renderThemed(list([], { loading: true }));
    expect(runs()).toEqual([]);
    await view.rerender(themed(list(['a', 'b'])));
    expect(runs()).toEqual([[1, durations.short]]);
    expect(shown()).toEqual(['a', 'b']);
  });

  it('says when it is near its end, and shows the footer below its rows', async () => {
    const onNearEnd = jest.fn();
    await renderThemed(
      <AnimatedList
        items={['a', 'b']}
        keyOf={(x) => x}
        renderItem={(x) => <Text>{x}</Text>}
        listKey="all"
        header={<Text>Top</Text>}
        footer={<Text>More</Text>}
        onNearEnd={onNearEnd}
      />,
    );
    expect(screen.getAllByText(/^(Top|a|b|More)$/).map((n) => n.props.children)).toEqual([
      'Top',
      'a',
      'b',
      'More',
    ]);
    const scrollTo = (y: number) =>
      fireEvent.scroll(screen.getByText('Top'), {
        nativeEvent: {
          contentOffset: { x: 0, y },
          contentSize: { width: 400, height: 4000 },
          layoutMeasurement: { width: 400, height: 800 },
        },
      });
    await scrollTo(2400);
    expect(onNearEnd).not.toHaveBeenCalled();
    await scrollTo(2401);
    expect(onNearEnd).toHaveBeenCalledTimes(1);
  });
});
