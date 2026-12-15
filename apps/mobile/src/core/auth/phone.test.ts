import { cleanCodeInput, cleanPhoneInput, toIndianMobile } from './phone';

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

describe('cleanPhoneInput (what the field keeps, before any length cap)', () => {
  it.each([
    ['+91 98765 43210', '9876543210'],
    ['+91-98765-43210', '9876543210'],
    ['098765 43210', '9876543210'],
    ['919876543210', '9876543210'],
    ['98765 43210', '9876543210'],
    // A number that itself starts with 91 is kept while it has 10 digits or fewer.
    ['9123456789', '9123456789'],
    ['98765432109999', '9876543210'],
    ['', ''],
  ])('%p → %p', (input, expected) => {
    expect(cleanPhoneInput(input)).toBe(expected);
  });
});

describe('cleanCodeInput', () => {
  it.each([
    ['482913', '482913'],
    ['482 913', '482913'],
    ['Your code is 482913.', '482913'],
    ['4829135', '482913'],
  ])('%p → %p', (input, expected) => {
    expect(cleanCodeInput(input)).toBe(expected);
  });
});
