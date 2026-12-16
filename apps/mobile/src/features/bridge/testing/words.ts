/**
 * Test-only: every text, label and hint under a test ID, for the rule that no screen shows or reads
 * out a numeric score, rank, level number or plank count (plan §3 rule 1; accessibility §15).
 */
import { screen } from '@testing-library/react-native';

export const FORBIDDEN = /\bof 20\b|\/\s?20\b|plank|score|points|\brank\b|level \d/i;

export function allWords(testID: string): string[] {
  const words: string[] = [];
  const walk = (node: ReturnType<typeof screen.getByTestId>) => {
    const p = node.props as {
      accessibilityLabel?: string;
      accessibilityHint?: string;
      children?: unknown;
    };
    if (p.accessibilityLabel) words.push(p.accessibilityLabel);
    if (p.accessibilityHint) words.push(p.accessibilityHint);
    if (typeof p.children === 'string') words.push(p.children);
    for (const c of node.children) if (typeof c !== 'string') walk(c);
  };
  walk(screen.getByTestId(testID));
  return words;
}
