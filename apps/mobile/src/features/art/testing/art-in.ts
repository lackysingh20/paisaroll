import { screen, within } from '@testing-library/react-native';

type Host = Parameters<typeof within>[0];

/** The art files showing in `scope` (default: the whole screen), by name, hidden or not; `?` until
 * the Reduce Motion setting is read, so wait for it. */
export function artIn(scope?: Host): string[] {
  const all = (scope ? within(scope) : screen).queryAllByTestId('art', {
    includeHiddenElements: true,
  });
  return all.map((a) => /([^/"]+)\.webp/.exec(JSON.stringify(a.props.source) ?? '')?.[1] ?? '?');
}
