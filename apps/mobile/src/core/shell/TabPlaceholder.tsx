import { EmptyState, Screen, Text } from '@paisaroll/ui';

export interface TabPlaceholderProps {
  title: string;
  emptyTitle: string;
  emptyBody: string;
}

/** Placeholder tab root: a title and an empty state. Feature teams replace it (WS7, WS8). */
export function TabPlaceholder({ title, emptyTitle, emptyBody }: TabPlaceholderProps) {
  return (
    <Screen>
      <Text variant="title1" accessibilityRole="header">
        {title}
      </Text>
      <EmptyState title={emptyTitle} body={emptyBody} />
    </Screen>
  );
}
