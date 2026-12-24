/**
 * The end of a list that loads more as the member scrolls: a row's skeleton while the next page
 * loads; when it could not, the list's own words and Try again. Nothing otherwise.
 */
import { Button, Loaded, SkeletonBlock, StatusText } from '@paisaroll/ui';
import { View } from 'react-native';

import { NETWORK_ERROR, useErrorShown } from '@/core/telemetry/screens';

import type { MoreState } from '../data/pages';

export function MoreRows({
  more,
  loadMore,
  words,
  testID,
}: {
  more: MoreState;
  loadMore: () => void;
  words: { offline: string; error: string; retry: string };
  /** `{testID}-loading` and `{testID}-retry`. */
  testID: string;
}) {
  const failed = more.kind === 'offline' || more.kind === 'error';
  useErrorShown(
    more.kind === 'offline' ? NETWORK_ERROR : more.kind === 'error' ? more.failure : null,
  );
  if (more.kind === 'idle') return null;
  return (
    <Loaded
      gap={12}
      skeleton={
        failed ? null : (
          <View testID={`${testID}-loading`}>
            <SkeletonBlock height={56} />
          </View>
        )
      }
    >
      {failed ? (
        <>
          <StatusText color="text.2" text={words[more.kind]} />
          <Button
            variant="secondary"
            label={words.retry}
            onPress={loadMore}
            testID={`${testID}-retry`}
          />
        </>
      ) : null}
    </Loaded>
  );
}
