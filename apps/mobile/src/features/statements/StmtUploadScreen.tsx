/**
 * P-StmtUpload (PRD §6.13; screens.md §5; Journeys p.14): Choose PDF opens the system document
 * picker (no photo library, product rule 8), an optional PDF password that is never saved or
 * logged, the checklist, the statement tick on every upload, and Show my pattern once there's a
 * file and the tick. The server's and the parser's messages are shown as given. DIS-9 is visible.
 */
import {
  Button,
  Card,
  Checkbox,
  Screen,
  Text,
  TextField,
  haptic,
  Disclaimer,
  StatusText,
  useAnnounce,
} from '@paisaroll/ui';
import { getDocumentAsync } from 'expo-document-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { useOnline } from '@/core/network/useOnline';
import { ApiError } from '@/core/api';
import { consentVersion, useAppConfig } from '@/core/config';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry/analytics';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';

import { deletePickedCopies } from './data/picked-copies';
import { keepPreview } from './data/preview';
import { uploadStatement, type PickedPdf } from './data/upload';
import { STATEMENTS } from './strings';

/** PRD §6.13: PDF only, at most 10 MB. */
export const MAX_PDF_BYTES = 10 * 1024 * 1024;

interface Picked extends PickedPdf {
  size: number | null;
}

const isPdf = (name: string, mimeType?: string) =>
  mimeType === 'application/pdf' || /\.pdf$/i.test(name);

/** Where P-StmtUpload was opened from (events.md §4.4 `statement_upload_started.from`). */
const SOURCES = ['add_sheet', 'suggestion', 'setup', 'you'] as const;

/**
 * Parser failures that retrying won't fix, so P-StmtUpload offers adding spends by hand (PRD §6.19;
 * orchestrator, 2026-12-24). A wrong or missing password is left out: retyping it fixes it.
 */
const CANT_READ = new Set([
  'statement_unreadable',
  'statement_unsupported_layout',
  'statement_no_transactions',
]);

export function StmtUploadScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const source = SOURCES.find((s) => s === from);
  useEffect(() => {
    track('statement_upload_started', source ? { from: source } : {});
  }, [source]);
  // A statement refused, or picked but not sent, goes when the screen closes.
  useEffect(() => deletePickedCopies, []);
  const { t } = useTranslation(STATEMENTS);
  const { ensureFresh } = useSession();
  const { config } = useAppConfig();
  const [file, setFile] = useState<Picked | null>(null);
  const [password, setPassword] = useState('');
  const [ticked, setTicked] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  /**
   * The parser couldn't read the file (`CANT_READ`): offer adding spends by hand (PRD §6.19).
   */
  const [readFailed, setReadFailed] = useState(false);
  const online = useOnline();
  useErrorShown(problem ? failure : null);
  const [busy, setBusy] = useState(false);
  useAnnounce(busy ? t('upload.reading') : null);

  async function choose() {
    const picked = await getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    setProblem(null);
    setReadFailed(false);
    if (!isPdf(asset.name, asset.mimeType)) {
      setFile(null);
      setProblem(t('upload.notPdf'));
      setFailure({ code: 'not_pdf', retryable: true });
      haptic('error');
      return;
    }
    if (asset.size !== undefined && asset.size > MAX_PDF_BYTES) {
      setFile(null);
      setProblem(t('upload.tooLarge'));
      setFailure({ code: 'too_large', retryable: true });
      haptic('error');
      return;
    }
    setFile({ uri: asset.uri, name: asset.name, size: asset.size ?? null });
  }

  async function submit() {
    if (!file || !ticked || busy) return;
    const version = consentVersion(config, 'statement_processing');
    if (!version) {
      setProblem(t('error'));
      setFailure({ code: 'unknown', retryable: true });
      return;
    }
    setBusy(true);
    setProblem(null);
    setReadFailed(false);
    try {
      const preview = await uploadStatement(ensureFresh, {
        file,
        password: password || undefined,
        consentDocumentVersion: version,
      });
      keepPreview(preview);
      // The file was read once and the cached copy deleted: a second upload needs a new pick.
      setFile(null);
      setPassword('');
      router.replace({
        pathname: '/statement/[id]/pattern',
        params: { id: preview.statementId },
      });
    } catch (e) {
      haptic('error');
      setFailure(errorShownOf(e));
      setReadFailed(e instanceof ApiError && CANT_READ.has(e.code));
      setProblem(
        e instanceof ApiError && e.message
          ? e.message
          : e instanceof ApiError && (e.code === 'network' || e.code === 'timeout')
            ? t('offline')
            : t('error'),
      );
    } finally {
      setBusy(false);
    }
  }

  const sizeText = file?.size ? t('upload.size', { mb: (file.size / 1_048_576).toFixed(1) }) : '';

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t('upload.title')}
        </Text>
        <Button variant="text" label={t('close')} onPress={() => router.back()} />
      </View>
      <View style={styles.body}>
        <Card variant="outlined" style={styles.group}>
          {file ? (
            <View
              accessible
              accessibilityLabel={t('upload.fileA11y', { name: file.name, size: sizeText })}
            >
              <Text variant="headline">{file.name}</Text>
              {sizeText ? (
                <Text variant="subhead" color="text.2">
                  {sizeText}
                </Text>
              ) : null}
            </View>
          ) : (
            <ArtObject source={emptyArt.statement} />
          )}
          <Button
            variant={file ? 'text' : 'secondary'}
            label={file ? t('upload.change') : t('upload.choose')}
            onPress={choose}
            disabled={busy}
            testID="statement-choose"
          />
        </Card>
        <TextField
          label={t('upload.password')}
          optionalText={t('upload.optional')}
          helper={t('upload.passwordHelper')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="off"
          autoCorrect={false}
          importantForAutofill="no"
          testID="statement-password"
        />
        <View style={styles.group}>
          <Text variant="headline">{t('upload.checklistTitle')}</Text>
          {(['checklist1', 'checklist2', 'checklist3'] as const).map((k) => (
            <Text key={k} variant="body" color="text.2">
              {`• ${t(`upload.${k}`)}`}
            </Text>
          ))}
        </View>
        <Checkbox
          label={t('upload.consent')}
          checked={ticked}
          onChange={setTicked}
          testID="statement-consent"
        />
        {problem ? <StatusText tone="error" text={problem} /> : null}
        {problem && readFailed ? (
          <Button
            variant="text"
            label={t('upload.byHand')}
            onPress={() => router.push('/entry/new?type=expense')}
            testID="statement-by-hand"
          />
        ) : null}
        {busy ? (
          <View style={styles.reading} accessibilityLiveRegion="polite">
            <ActivityIndicator />
            <Text variant="body" color="text.2" style={styles.flex}>
              {t('upload.reading')}
            </Text>
          </View>
        ) : null}
        <Button
          label={t('upload.submit')}
          onPress={submit}
          disabled={!file || !ticked || busy || !online}
          testID="statement-submit"
        />
        {online ? null : (
          <StatusText variant="footnote" color="text.3" text={t('upload.needsInternet')} />
        )}
        <Disclaimer text={t('upload.disclaimer')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  body: { gap: 20, paddingTop: 16, paddingBottom: 24 },
  group: { gap: 8 },
  reading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
});
