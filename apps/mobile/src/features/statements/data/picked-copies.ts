/**
 * The system document picker copies the chosen PDF to `<cache>/DocumentPicker` on both platforms
 * (ADR 0800). An upload that is read deletes its own copy (`upload.ts`); this deletes the ones refused or never sent, because
 * a bank statement must not stay on the phone in the clear.
 */
import { Directory, Paths } from 'expo-file-system';

export function deletePickedCopies(): void {
  try {
    const copies = new Directory(Paths.cache, 'DocumentPicker');
    if (copies.exists) copies.delete();
  } catch {
    // Tried again when the upload screen closes, a session ends or the app next starts.
  }
}
