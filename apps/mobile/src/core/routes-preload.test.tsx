/** jest.setup.ts loads every route before a file's first test, so compiling them isn't on its clock. */
import { renderRouter, screen } from 'expo-router/testing-library';

const mockLoaded = jest.fn();
jest.mock('@/features/emi/EmiScreen', () => {
  mockLoaded();
  return { EmiScreen: () => null, default: () => null };
});

it('has loaded the routes, with this file’s mocks, before the first test renders', async () => {
  expect(mockLoaded).toHaveBeenCalledTimes(1);
  await renderRouter('./src/app', { initialUrl: '/tools/emi' });
  expect(screen).toHavePathname('/tools/emi');
  expect(mockLoaded).toHaveBeenCalledTimes(1);
});
