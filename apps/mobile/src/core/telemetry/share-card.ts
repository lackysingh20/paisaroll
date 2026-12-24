import { Share } from 'react-native';

import { track } from './analytics';
import type { ClientEventValues } from './events';

/** Opens the system share sheet and says so once the member has shared (events.md §4.2). */
export async function shareCard(
  kind: ClientEventValues['share_card_created']['kind'],
  content: { message: string },
): Promise<void> {
  const { action } = await Share.share(content);
  if (action === Share.sharedAction) track('share_card_created', { kind, channel: 'system' });
}
