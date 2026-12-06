import { toIndianMobile } from './phone';

describe('toIndianMobile', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['98765 43210', '+919876543210'],
    ['09876543210', '+919876543210'],
    ['+91 98765 43210', '+919876543210'],
    ['919876543210', '+919876543210'],
  ])('%s → %s', (input, expected) => {
    expect(toIndianMobile(input)).toBe(expected);
  });

  it.each(['', '12345', '5876543210', '98765432101', '+1 415 555 0100'])('rejects %p', (input) => {
    expect(toIndianMobile(input)).toBeNull();
  });
});
