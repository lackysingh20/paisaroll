import assert from 'node:assert/strict';
import test from 'node:test';

import { problems, testNumbers } from './test-data.mjs';

const NUMBERS = ['9000000001', '9000000002'];
const found = (source, path = 'e2e/flows/a.yaml') =>
  problems(path, source, NUMBERS).map((p) => `${p.line} ${p.kind} ${p.text}`);

test('reads the test numbers from the Compose file', () => {
  assert.deepEqual(testNumbers("  OTP_TEST_NUMBERS: '+919000000001,+919000000002'\n"), NUMBERS);
  assert.throws(() => testNumbers('OTHER: 1'), /OTP_TEST_NUMBERS/);
});

test('passes a listed phone number, however it is written', () => {
  assert.deepEqual(
    found("- inputText: '9000000001'\nPHONE: '+919000000002'\nx: '+91 90000 00001'\n"),
    [],
  );
});

// Built from parts, so that this file holds no number, PAN or address that looks real.
const phone = ['98', '7654', '3210'].join('');

test('fails a phone number outside the list, also in a comment', () => {
  assert.deepEqual(
    found(`- inputText: '${phone}'\n# call ${phone.slice(0, 5)} ${phone.slice(5)}\n`),
    [`1 phone ${phone}`, `2 phone ${phone.slice(0, 5)} ${phone.slice(5)}`],
  );
  assert.deepEqual(found(`x: '+91-${phone}'`), [`1 phone +91-${phone}`]);
  assert.deepEqual(found(`x: '91${phone}'`), [`1 phone 91${phone}`]);
});

test('fails a PAN whose fourth letter is a real holder type, and passes one that is not', () => {
  const pan = (fourth) => ['ABC', fourth, 'E1234F'].join('');
  assert.deepEqual(found(`x: '${pan('P')}'`), [`1 PAN ${pan('P')}`]);
  assert.deepEqual(found(`x: '${pan('X')}'`), []);
});

test('fails a real-looking account number, and passes a masked or clearly made-up one', () => {
  const account = ['5010', '0482', '7391', '62'].join('');
  assert.deepEqual(found(`x: '${account}'`), [`1 account number ${account}`]);
  const spaced = ['4821', '7730', '9164'].join(' ');
  assert.deepEqual(found(`x: '${spaced}'`), [`1 account number ${spaced}`]);
  assert.deepEqual(
    found("a: 'XXXXXXXX1234'\nb: '000000000012'\nc: '111111111111'\nd: '123456789012'\n"),
    [],
  );
});

test('leaves out run numbers in comments, UUIDs and dates for the account check', () => {
  assert.deepEqual(
    found(
      "# iOS run 51198346893\nid: '0193a8f2-7c3d-7000-8000-482177309164'\nat: '2026-12-24T10:00:00'\n",
    ),
    [],
  );
  assert.deepEqual(found('const a = 1; // run 51198346893\n', 'e2e/flows/a.js'), []);
});

test('keeps what follows a # or // inside a string', () => {
  const account = ['5010', '0482', '7391'].join('');
  assert.deepEqual(found(`x: 'a # ${account}'`), [`1 account number ${account}`]);
  assert.deepEqual(found(`const u = 'https://${account}';`, 'e2e/fixtures/a.mjs'), [
    `1 account number ${account}`,
  ]);
});

test('passes an email on a reserved domain only', () => {
  const real = ['someone', 'gmail.com'].join('@');
  assert.deepEqual(found("- inputText: 'test.user@example.com'\nx: 'a@mail.example.org'\n"), []);
  assert.deepEqual(found("x: 'a@b.test'\ny: 'a@b.invalid'\n"), []);
  assert.deepEqual(found(`- inputText: '${real}'`), [`1 email ${real}`]);
  const near = ['a', 'notexample.com'].join('@');
  assert.deepEqual(found(`x: '${near}'`), [`1 email ${near}`]);
});

const typed = (id, text) => `- tapOn:\n    id: ${id}\n- eraseText\n- inputText: '${text}'\n`;

test('fails a typed name that does not say it is a test', () => {
  assert.deepEqual(
    found(typed('name-input', 'Test User') + typed('profile-name', 'Test Friend')),
    [],
  );
  assert.deepEqual(found(typed('name-input', 'Asha Kumar')), ['4 name Asha Kumar']);
  assert.deepEqual(found(typed('profile-name', 'Tester Kumar')), ['4 name Tester Kumar']);
});

test('a name box is a person’s: a bill, a goal and a later box are not', () => {
  assert.deepEqual(found(typed('bill-name', 'Rent') + typed('goal-name', 'Laptop')), []);
  assert.deepEqual(found('- tapOn:\n    id: name-input\n' + typed('quiz-age', '30')), []);
});

test('a name passed to a flow as a value is checked too', () => {
  assert.deepEqual(found("- inputText: ${NAME}\n    USER_NAME: 'Asha Kumar'\n"), [
    '2 name Asha Kumar',
  ]);
  assert.deepEqual(found("    USER_NAME: 'Test User'\n"), []);
});
