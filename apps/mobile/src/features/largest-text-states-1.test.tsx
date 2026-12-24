/**
 * Nothing is cut off at the largest text a phone offers (docs/design/accessibility.md §7; WCAG 1.4.4)
 * in any state screens.md lists, as largest-text.test.tsx checks each screen as it opens: half 1 of 2.
 */
import { checkStatesAtLargestText } from './testing/largest-text-states';

checkStatesAtLargestText(0);
