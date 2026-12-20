import type { ConfigKeySpec } from '@paisaroll/contracts/admin';
import type { z } from '@hono/zod-openapi';
import { describe, expect, it } from 'vitest';
import { checkAgainstSpecs, configChanges } from '../../src/admin/config';
import { AppError } from '../../src/core/errors';

type Spec = z.infer<typeof ConfigKeySpec>;

const SPECS: Spec[] = [
  {
    key: 'on',
    section: 'flags',
    type: 'boolean',
    default: false,
    locked: false,
    editRole: 'admin',
    description: 'A flag',
  },
  {
    key: 'days',
    section: 'values',
    type: 'integer',
    default: 7,
    min: 1,
    max: 30,
    unit: 'days',
    locked: false,
    editRole: 'support',
    description: 'A number of days',
  },
  {
    key: 'time',
    section: 'values',
    type: 'string',
    default: '21:00',
    pattern: '^\\d{2}:\\d{2}$',
    locked: false,
    editRole: 'admin',
    description: 'A time',
  },
  {
    key: 'epoch',
    section: 'values',
    type: 'integer',
    default: 1,
    locked: true,
    editRole: null,
    description: 'Locked',
  },
];

const code = (fn: () => void) => {
  try {
    fn();
  } catch (err) {
    return err instanceof AppError ? `${err.status} ${err.code}` : 'other';
  }
  return 'ok';
};

const change = (key: string, section: 'flags' | 'values', from: unknown, to: unknown) => ({
  key,
  section,
  from: from as boolean,
  to: to as boolean,
});

describe('configChanges', () => {
  it('lists each changed key with its section, old and new value, flags first', () => {
    expect(
      configChanges(
        { flags: { on: false }, values: { days: 7, time: '21:00' } },
        { flags: { on: true }, values: { days: 10, time: '21:00' } },
      ),
    ).toEqual([
      { key: 'on', section: 'flags', from: false, to: true },
      { key: 'days', section: 'values', from: 7, to: 10 },
    ]);
  });
});

describe('checkAgainstSpecs (A-08 ConfigKeySpec)', () => {
  it.each([
    ['a flag', change('on', 'flags', false, true), 'admin'],
    ['an integer in range', change('days', 'values', 7, 30), 'admin'],
    ['the lowest allowed integer', change('days', 'values', 7, 1), 'support'],
    ['a string that matches', change('time', 'values', '21:00', '20:30'), 'admin'],
  ] as const)('accepts %s', (_name, c, role) => {
    expect(code(() => checkAgainstSpecs(SPECS, [c], role))).toBe('ok');
  });

  it.each([
    ['above max', change('days', 'values', 7, 31)],
    ['below min', change('days', 'values', 7, 0)],
    ['not a whole number', change('days', 'values', 7, 7.5)],
    ['the wrong type', change('on', 'flags', false, 'yes')],
    ['a string that does not match', change('time', 'values', '21:00', '9pm')],
    ['a key with no spec', change('unknown', 'values', 1, 2)],
    ['a key in the other section', change('days', 'flags', 7, 8)],
  ])('refuses %s with 400', (_name, c) => {
    expect(code(() => checkAgainstSpecs(SPECS, [c], 'admin'))).toBe('400 invalid_request');
  });

  it('refuses a locked key, or a role below the key’s edit role, with 403', () => {
    expect(code(() => checkAgainstSpecs(SPECS, [change('epoch', 'values', 1, 2)], 'admin'))).toBe(
      '403 forbidden',
    );
    expect(
      code(() => checkAgainstSpecs(SPECS, [change('on', 'flags', false, true)], 'support')),
    ).toBe('403 forbidden');
  });
});
