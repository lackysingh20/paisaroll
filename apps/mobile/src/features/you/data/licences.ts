import shared from './licences-shared.json';

/** A package on the licences screen. `text`: its paragraphs' numbers, "0 5 7". */
export type Licence = (typeof shared.packages)[number];

/** Every package the app ships (scripts/licences.mjs). */
export const LICENCES: readonly Licence[] = shared.packages;

/** The package's whole licence text, or null when it has none. */
export function licenceText({ text }: Licence): string | null {
  if (text === null) return null;
  return text
    .split(' ')
    .map((n) => shared.paragraphs[Number(n)])
    .join('\n\n');
}
