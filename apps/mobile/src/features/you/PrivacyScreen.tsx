/**
 * P-Privacy (PRD §10.5; consents §4.8–§4.9): what the user agreed to, with version, date and
 * status; the two required consents explain themselves and offer P-Delete; the optional ones are
 * switches, each with its §4.9 confirmation. Then the statements shared (Delete data from this
 * statement), Download my data, Delete my account, who we share with, the privacy contact, and
 * DIS-10. Consent changes need internet (consents §8). Hidden in V1: lenders and credit score
 * (plan C6). "What's changed" waits for notice-change data in the contract (status file).
 */
import {
  Loaded,
  Button,
  haptic,
  SkeletonBlock,
  Text,
  Disclaimer,
  ConfirmSheet,
  showToast,
  StatusText,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { unwrap } from '@/core/api';
import { consentVersion, useAppConfig } from '@/core/config';
import { useSession } from '@/core/session/SessionProvider';
import { useTelemetry } from '@/core/telemetry';
import { MoreRows } from '@/features/spends/ui/MoreRows';

import {
  useConsents,
  useStatements,
  type Consent,
  type ConsentType,
  type StatementRecord,
} from './data/account';
import { GRIEVANCE_EMAIL } from './model/rules';
import { YOU } from './strings';
import { useDateLabel } from './ui/labels';
import { NavRow, SectionHeader, SwitchRow } from './ui/rows';
import { Problem, SubScreen, useWriteError } from './ui/SubScreen';

const REQUIRED = ['terms_privacy', 'account_updates'] as const;
const OPTIONAL = ['reminders', 'analytics', 'parser_improvement', 'marketing'] as const;
type Optional = (typeof OPTIONAL)[number];

/** dpdp.md §7, the processors active in V1. */
const PROCESSORS = [
  'gcp',
  'msg91',
  'whatsapp',
  'expo',
  'fcm',
  'apns',
  'sentry',
  'posthog',
  'integrity',
  'referrer',
] as const;

export function PrivacyScreen() {
  const { t } = useTranslation(YOU);
  const { api } = useSession();
  const { config } = useAppConfig();
  const telemetry = useTelemetry();
  const writeError = useWriteError();
  const dateLabel = useDateLabel();
  const consents = useConsents();
  const statements = useStatements();
  const [requiredSheet, setRequiredSheet] = useState(false);
  const [deleting, setDeleting] = useState<StatementRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const list = consents.state.kind === 'ready' ? consents.state.data : null;
  const offline = consents.state.kind === 'ready' && consents.state.offline;
  const find = (type: ConsentType) => list?.find((c) => c.type === type);

  async function setOptional(type: Optional, on: boolean) {
    const version = consentVersion(config, type);
    if (!version || !list) {
      setProblem(t('offlineAction'));
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      if (type === 'analytics') {
        // Records the change and starts or stops PostHog at once (PRD §10.10 AC1).
        await telemetry.setAnalyticsAllowed(on);
        consents.refresh();
      } else {
        const updated = await unwrap(
          api.PUT('/consents/{type}', {
            params: { path: { type } },
            body: { status: on ? 'granted' : 'withdrawn', documentVersion: version },
          }),
        );
        const others = list.filter((c) => c.type !== type);
        consents.set([...others, updated]);
      }
      showToast(on ? t('privacy.granted') : t(`privacy.withdrawn.${type}`));
    } catch (e) {
      setProblem(writeError(e));
      haptic('error');
    } finally {
      setBusy(false);
    }
  }

  async function deleteStatement(statement: StatementRecord) {
    setDeleting(null);
    setProblem(null);
    try {
      await unwrap(api.DELETE('/statements/{id}/data', { params: { path: { id: statement.id } } }));
      statements.update((records) =>
        records.map((s) => (s.id === statement.id ? { ...s, status: 'data_deleted' } : s)),
      );
      showToast(t('privacy.statementDeleted'));
    } catch (e) {
      setProblem(writeError(e));
      haptic('error');
    }
  }

  const meta = (c: Consent | undefined, full = false) =>
    c ? t('privacy.meta', { version: c.documentVersion, date: dateLabel(c.updatedAt, full) }) : '';

  return (
    <SubScreen
      title={t('privacy.title')}
      testID="privacy-screen"
      onNearEnd={statements.nearEnd}
      overlay={
        <>
          <ConfirmSheet
            visible={requiredSheet}
            title={t('privacy.requiredSheet.title')}
            body={t('privacy.requiredSheet.body')}
            cancelLabel={t('privacy.requiredSheet.keep')}
            confirmLabel={t('privacy.requiredSheet.delete')}
            onCancel={() => setRequiredSheet(false)}
            onConfirm={() => {
              setRequiredSheet(false);
              router.push('/you/privacy/delete');
            }}
            testID="privacy-required"
          />
          <ConfirmSheet
            destructive
            visible={deleting !== null && !offline}
            title={t('privacy.deleteStatementSheet.title')}
            body={t('privacy.deleteStatementSheet.body')}
            cancelLabel={t('privacy.deleteStatementSheet.cancel')}
            confirmLabel={t('privacy.deleteStatementSheet.confirm')}
            onCancel={() => setDeleting(null)}
            onConfirm={() => deleting && void deleteStatement(deleting)}
            testID="privacy-statement-delete"
          />
        </>
      }
    >
      <SectionHeader title={t('privacy.agreedHeader')} />
      <Loaded skeleton={consents.state.kind === 'loading' ? <SkeletonBlock height={200} /> : null}>
        {consents.state.kind === 'offline' || consents.state.kind === 'error' ? (
          <>
            <ArtObject
              source={consents.state.kind === 'offline' ? emptyArt.offline : emptyArt.error}
            />
            <StatusText text={t(consents.state.kind === 'offline' ? 'offlineNoCopy' : 'error')} />
            <Button
              variant="secondary"
              label={t('retry')}
              onPress={consents.refresh}
              testID="privacy-retry"
            />
          </>
        ) : null}
        {list ? (
          <View>
            {offline ? (
              <StatusText color="text.2" text={`${t('offlineSaved')} ${t('needsInternet')}`} />
            ) : null}
            <Problem text={problem} testID="privacy-error" />
            {REQUIRED.map((type) => {
              const c = find(type);
              return (
                <NavRow
                  key={type}
                  label={t(`privacy.consent.${type}`)}
                  value={`${t('privacy.required')} · ${meta(c)}`}
                  valueA11y={`${t('privacy.required')} · ${meta(c, true)}`}
                  onPress={() => setRequiredSheet(true)}
                  testID={`privacy-consent-${type.replace(/_/g, '-')}`}
                />
              );
            })}
            {OPTIONAL.map((type) => {
              const c = find(type);
              return (
                <SwitchRow
                  key={type}
                  label={t(`privacy.consent.${type}`)}
                  helper={c ? meta(c) : undefined}
                  helperA11y={c ? meta(c, true) : undefined}
                  value={c?.status === 'granted'}
                  onChange={(on) => void setOptional(type, on)}
                  disabled={busy || offline}
                  testID={`privacy-consent-${type.replace(/_/g, '-')}-switch`}
                />
              );
            })}
          </View>
        ) : null}
      </Loaded>

      <SectionHeader title={t('privacy.statementsHeader')} />
      <Loaded skeleton={statements.state.kind === 'loading' ? <SkeletonBlock height={80} /> : null}>
        <Statements
          records={statements.state.kind === 'ready' ? statements.state.data : null}
          offline={statements.state.kind === 'ready' && statements.state.offline}
          onDelete={setDeleting}
        />
      </Loaded>
      <MoreRows
        more={statements.more}
        loadMore={statements.loadMore}
        words={{ offline: t('offlineNoCopy'), error: t('error'), retry: t('retry') }}
        testID="privacy-statements-more"
      />

      <SectionHeader title={t('privacy.yourDataHeader')} />
      <View>
        <NavRow
          label={t('privacy.download')}
          onPress={() => router.push('/you/privacy/export')}
          testID="privacy-download"
        />
        <NavRow
          label={t('privacy.delete')}
          onPress={() => router.push('/you/privacy/delete')}
          testID="privacy-delete-account"
        />
      </View>

      <SectionHeader title={t('privacy.shareHeader')} />
      <Text variant="body">{t('privacy.shareBody')}</Text>
      <View style={styles.list} testID="privacy-processors">
        {PROCESSORS.map((p) => (
          <Text key={p} variant="subhead" color="text.2">
            {`• ${t(`privacy.processors.${p}`)}`}
          </Text>
        ))}
      </View>

      <SectionHeader title={t('privacy.contactHeader')} />
      <Text variant="body">{t('privacy.contactBody', { email: GRIEVANCE_EMAIL })}</Text>
      <Text variant="body">{t('privacy.nominate')}</Text>
      <Button
        variant="text"
        label={GRIEVANCE_EMAIL}
        accessibilityLabel={t('privacy.contactA11y')}
        onPress={() => void Linking.openURL(`mailto:${GRIEVANCE_EMAIL}`)}
        testID="privacy-grievance-email"
      />
      <Disclaimer text={t('privacy.dataPromise')} testID="privacy-disclaimer" />
    </SubScreen>
  );
}

function Statements({
  records,
  offline,
  onDelete,
}: {
  records: StatementRecord[] | null;
  offline: boolean;
  onDelete: (record: StatementRecord) => void;
}) {
  const { t } = useTranslation(YOU);
  const dateLabel = useDateLabel();
  if (!records) return <StatusText text={t('offlineNoCopy')} />;
  if (records.length === 0)
    return (
      <Text variant="body" color="text.2">
        {t('privacy.statementsEmpty')}
      </Text>
    );
  return (
    <View style={styles.list}>
      {records.map((s) => {
        const bank = !s.bank || s.bank === 'OTHER' ? t('privacy.unknownBank') : s.bank;
        const statement = t('privacy.statementLineA11y', {
          bank,
          date: dateLabel(s.uploadedAt, true),
        });
        return (
          <View key={s.id} style={styles.statement} testID={`privacy-statement-${s.id}`}>
            <Text variant="body" accessibilityLabel={statement}>
              {t('privacy.statementLine', { bank, date: dateLabel(s.uploadedAt) })}
            </Text>
            {s.period ? (
              <Text
                variant="subhead"
                color="text.2"
                accessibilityLabel={t('privacy.statementPeriod', {
                  from: dateLabel(s.period.from, true),
                  to: dateLabel(s.period.to, true),
                })}
              >
                {t('privacy.statementPeriod', {
                  from: dateLabel(s.period.from),
                  to: dateLabel(s.period.to),
                })}
              </Text>
            ) : null}
            <Text variant="subhead" color="text.2">
              {t(`privacy.statementStatus.${s.status}`)}
            </Text>
            {s.status === 'data_deleted' ? null : (
              <Button
                variant="secondary"
                label={t('privacy.deleteStatement')}
                accessibilityLabel={t('privacy.deleteStatementA11y', { statement })}
                disabled={offline}
                onPress={() => onDelete(s)}
                testID={`privacy-statement-delete-${s.id}`}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  statement: { gap: 4, paddingBottom: 8 },
});
