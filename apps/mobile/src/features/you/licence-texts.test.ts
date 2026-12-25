/**
 * The licences screen's list keeps each paragraph once, because most licences are the same few texts
 * (112 KB less to load at every start). Every text must still come out whole.
 */
import licences from './data/licences.json';
import shared from './data/licences-shared.json';
import { LICENCES, licenceText } from './data/licences';

it('gives every package with its version, licence and whole text', () => {
  expect(LICENCES.map((p) => ({ ...p, text: licenceText(p) }))).toEqual(licences);
});

it('keeps each paragraph once', () => {
  expect(new Set(shared.paragraphs).size).toBe(shared.paragraphs.length);
  expect(JSON.stringify(shared).length).toBeLessThan(JSON.stringify(licences).length / 3);
});
