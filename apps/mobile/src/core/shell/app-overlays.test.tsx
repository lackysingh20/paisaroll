import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { resetToastForTests, showToast } from '@paisaroll/ui';
import { AccessibilityInfo } from 'react-native';

const APP = './src/app';

interface Host {
  props: Record<string, unknown>;
  children: Node[] | null;
}
type Node = Host | Host[] | string | null;

/** Every native stack screen's presentation, outermost first. */
function presentations(node: Node, out: string[] = []): string[] {
  if (!node || typeof node === 'string') return out;
  if (Array.isArray(node)) {
    node.forEach((n) => presentations(n, out));
    return out;
  }
  const p = node.props.stackPresentation as string | undefined;
  if (p) out.push(p);
  (node.children ?? []).forEach((c) => presentations(c, out));
  return out;
}

describe('root layout presentations (screens.md §5)', () => {
  it.each([
    ['/entry/new?type=expense', 'formSheet'],
    ['/entry/0193a8f2-7c3d-7000-8000-000000000001', 'formSheet'],
    ['/balance', 'formSheet'],
    ['/cycles', 'formSheet'],
    ['/voice', 'fullScreenModal'],
  ])('%s opens as %s', async (url, presentation) => {
    await renderRouter(APP, { initialUrl: url });
    expect(presentations(screen.toJSON() as Node).at(-1)).toBe(presentation);
  });
});

describe('the app-wide ToastHost', () => {
  beforeEach(() => resetToastForTests());

  it('shows a toast over any screen, once', async () => {
    await renderRouter(APP, { initialUrl: '/balance' });
    await act(async () => showToast('Saved ₹250', 'Saved two hundred fifty rupees'));
    expect(screen.getAllByTestId('toast')).toHaveLength(1);
    expect(screen.getByLabelText('Saved two hundred fifty rupees')).toBeOnTheScreen();
  });

  it('with a screen reader on, a toast with an action can be closed', async () => {
    const reader = jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    const action = { label: 'Undo', onPress: jest.fn(), onClose: jest.fn() };
    await renderRouter(APP, { initialUrl: '/balance' });
    await act(async () => showToast('Deleted ₹250', undefined, action));
    fireEvent.press(within(screen.getByTestId('toast')).getByRole('button', { name: 'Close' }));
    expect(action.onClose).toHaveBeenCalledTimes(1);
    reader.mockRestore();
  });
});
