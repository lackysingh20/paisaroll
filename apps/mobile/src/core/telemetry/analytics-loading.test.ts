/** PostHog is 190 modules, and most launches never use it: only a member who allowed it does. */
let loaded = false;
jest.mock('posthog-react-native', () => {
  loaded = true;
  return { __esModule: true, default: jest.fn(() => ({ capture: jest.fn() })) };
});

it('loads PostHog when analytics starts, not at launch', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- the load itself is the test
  const { startAnalytics } = require('./analytics') as typeof import('./analytics');
  expect(loaded).toBe(false);
  expect(startAnalytics('0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f', 'phc_test')).toBe(true);
  expect(loaded).toBe(true);
});
