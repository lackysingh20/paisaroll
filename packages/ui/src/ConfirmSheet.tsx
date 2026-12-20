/**
 * ConfirmSheet (components.md §13). The safe option is the primary button and comes first; Android
 * back and the scrim cancel. Standard: the confirm action is secondary. Destructive: it is the
 * filled destructive Button. Promoted from WS7's reveal folder.
 */
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Text } from './Text';

export interface ConfirmSheetProps {
  visible: boolean;
  title: string;
  body: string;
  /** The safe choice, e.g. "Keep my answers". */
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  /** Deletes data or can't be undone: the confirm action is the filled destructive Button. */
  destructive?: boolean;
  /** Prefix: the sheet is `{testID}-sheet`, its buttons `{testID}-cancel` and `{testID}-confirm`. */
  testID?: string;
}

export function ConfirmSheet({
  visible,
  title,
  body,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
  destructive,
  testID,
}: ConfirmSheetProps) {
  const id = (suffix: string) => (testID ? `${testID}-${suffix}` : undefined);
  return (
    <BottomSheet visible={visible} onClose={onCancel} testID={id('sheet')}>
      <Text variant="title2" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="body">{body}</Text>
      <Button label={cancelLabel} onPress={onCancel} testID={id('cancel')} />
      <Button
        label={confirmLabel}
        variant={destructive ? 'destructive' : 'secondary'}
        onPress={onConfirm}
        testID={id('confirm')}
      />
    </BottomSheet>
  );
}
