/**
 * The bodies of P-Quiz1–5 (PRD §4.3). Each question has its label above and a why-we-ask line; amount
 * questions use the quiz AmountInput; cover questions use single-select chips with no default.
 */
import { amountToWords, formatInr, paise } from '@paisaroll/engine';
import {
  ChipGroup,
  Text,
  TextField,
  QuizAmountInput,
  type QuizAmountInputStrings,
  Disclaimer,
  useAnnounce,
  useSettled,
} from '@paisaroll/ui';
import { createContext, useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import {
  AMOUNT_RANGE,
  ageError,
  amountError,
  emergencyTarget,
  spendSummary,
  type AmountField,
  type OtherCover,
  type OwnCover,
  type QuizDraftAnswers,
} from './model/answers';
import { AGE_MAX, CITIES, type City } from './model/config';
import { SCALES, type ScaleName } from './model/scales';
import { QUIZ } from './strings';

export interface StepProps {
  answers: QuizDraftAnswers;
  setAnswer: <K extends keyof QuizDraftAnswers>(key: K, value: QuizDraftAnswers[K]) => void;
  /** Enter on a keyboard in the step's last box. */
  onSubmit?: () => void;
}

/** Where a pre-filled answer came from (PRD §4.3 rule 9); a field is dropped once it's edited. */
export type Prefilled = Partial<Record<keyof QuizDraftAnswers, 'setup' | 'quiz'>>;
export const PrefilledContext = createContext<Prefilled>({});

/** A small grey caption under a pre-filled question (conflict-log 107 F2, B17). */
function PrefillCaption({ field }: { field: keyof QuizDraftAnswers }) {
  const { t } = useTranslation(QUIZ);
  const from = useContext(PrefilledContext)[field];
  if (!from) return null;
  return (
    <Text variant="footnote" color="text.2" testID={`quiz-${field}-prefilled`}>
      {t(from === 'setup' ? 'prefilled.setup' : 'prefilled.quiz')}
    </Text>
  );
}

const inr = (p: number) => formatInr(paise(p));
const words = (p: number) => amountToWords(paise(p));

function useAmountError(field: AmountField, answers: QuizDraftAnswers): string | null {
  const { t } = useTranslation(QUIZ);
  const err = amountError(field, answers[field]);
  const { min, max } = AMOUNT_RANGE[field];
  if (err === 'salaryRange') return t('errors.salaryRange', { min: inr(min), max: inr(max) });
  if (err === 'amountMax') return t('errors.amountMax', { max: inr(max) });
  return null;
}

function Amount({
  field,
  scale,
  label,
  helper,
  optional,
  zeroChip,
  answers,
  setAnswer,
  onSubmit,
}: StepProps & {
  field: AmountField;
  scale: ScaleName;
  label: string;
  helper?: string;
  optional?: boolean;
  zeroChip?: 'none' | 'nothingYet';
}) {
  const { t } = useTranslation(QUIZ);
  const error = useAmountError(field, answers);
  const strings: QuizAmountInputStrings = {
    notSure: t('notSure'),
    optional: t('optional'),
    amountA11y: (l, amount) => t('amountA11y', { label: l, amount }),
    sliderA11y: (l) => t('sliderA11y', { label: l }),
  };
  return (
    <View style={styles.text}>
      <QuizAmountInput
        testID={`quiz-${field}`}
        label={label}
        helper={helper}
        optional={optional}
        value={answers[field]}
        onChange={(v) => setAnswer(field, v)}
        scale={SCALES[scale]}
        strings={strings}
        zeroChipLabel={zeroChip ? t(zeroChip) : undefined}
        error={error}
        onSubmitEditing={onSubmit}
      />
      <PrefillCaption field={field} />
    </View>
  );
}

/** A question answered with chips: visible label and helper, then the group. */
function ChoiceQuestion<T extends string>({
  field,
  label,
  helper,
  options,
  value,
  onChange,
  testID,
}: {
  field: keyof QuizDraftAnswers;
  label: string;
  helper?: string;
  options: readonly { value: T; label: string }[];
  value: T | undefined;
  onChange: (v: T) => void;
  testID?: string;
}) {
  return (
    <View style={styles.question}>
      <View style={styles.text}>
        <Text variant="headline">{label}</Text>
        {helper ? (
          <Text variant="footnote" color="text.3">
            {helper}
          </Text>
        ) : null}
      </View>
      <ChipGroup
        label={label}
        options={options}
        value={value ?? null}
        onChange={onChange}
        testID={testID}
      />
      <PrefillCaption field={field} />
    </View>
  );
}

export function Step1({ answers, setAnswer, onSubmit }: StepProps) {
  const { t } = useTranslation(QUIZ);
  const [ageLeft, setAgeLeft] = useState(false);
  const age = answers.age;
  const ageErr = ageLeft && ageError(age) ? t('errors.ageRange', { max: AGE_MAX }) : undefined;
  const cityValue =
    answers.city?.kind === 'city' ? answers.city.name : answers.city ? 'other' : undefined;
  return (
    <>
      <View style={styles.question}>
        <TextField
          testID="quiz-age"
          label={t('step1.age.label')}
          value={age?.kind === 'years' ? String(age.years) : ''}
          onChangeText={(text) => {
            const digits = text.replace(/\D/g, '').slice(0, 3);
            setAnswer('age', digits ? { kind: 'years', years: Number(digits) } : undefined);
          }}
          onBlur={() => setAgeLeft(true)}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={3}
          error={ageErr}
        />
        <ChipGroup
          label={t('step1.age.label')}
          options={[{ value: 'unknown', label: t('step1.age.preferNot') }]}
          value={age?.kind === 'unknown' ? 'unknown' : null}
          onChange={() => setAnswer('age', { kind: 'unknown' })}
        />
        <PrefillCaption field="age" />
      </View>
      <ChoiceQuestion<City | 'other'>
        field="city"
        testID="quiz-city"
        label={t('step1.city.label')}
        options={[
          ...CITIES.map((c) => ({ value: c, label: c })),
          { value: 'other' as const, label: t('step1.city.other') },
        ]}
        value={cityValue}
        onChange={(v) =>
          setAnswer('city', v === 'other' ? { kind: 'other' } : { kind: 'city', name: v })
        }
      />
      <Amount
        field="salary"
        scale="salary"
        label={t('step1.salary.label')}
        helper={t('step1.salary.helper')}
        answers={answers}
        setAnswer={setAnswer}
      />
      <Amount
        field="extraIncome"
        scale="extra"
        label={t('step1.extra.label')}
        helper={t('step1.extra.helper')}
        optional
        answers={answers}
        setAnswer={setAnswer}
        onSubmit={onSubmit}
      />
    </>
  );
}

const SPENDS = ['homeBills', 'dailyNeeds', 'family', 'emis', 'lifestyle'] as const;

export function Step2({ answers, setAnswer, onSubmit }: StepProps) {
  const { t } = useTranslation(QUIZ);
  const { spent, salary } = spendSummary(answers);
  let line: string;
  let lineA11y: string;
  if (salary === null) {
    line = t('step2.summaryNoSalary', { spent: inr(spent) });
    lineA11y = t('step2.summaryNoSalary', { spent: words(spent) });
  } else if (spent > salary) {
    // Over salary: plain ink text, no red alarm (PRD §4.3; plan §3 rule 5).
    const over = spent - salary;
    line = t('step2.summaryOver', { spent: inr(spent), salary: inr(salary), over: inr(over) });
    lineA11y = t('step2.summaryOver', {
      spent: words(spent),
      salary: words(salary),
      over: words(over),
    });
  } else {
    const left = salary - spent;
    line = t('step2.summary', { spent: inr(spent), salary: inr(salary), left: inr(left) });
    lineA11y = t('step2.summary', {
      spent: words(spent),
      salary: words(salary),
      left: words(left),
    });
  }
  useAnnounce(useSettled(lineA11y));
  return (
    <>
      {SPENDS.map((f) => (
        <Amount
          key={f}
          field={f}
          scale="spend"
          label={t(`step2.${f}.label`)}
          helper={t(`step2.${f}.helper`)}
          zeroChip="none"
          answers={answers}
          setAnswer={setAnswer}
          onSubmit={f === SPENDS.at(-1) ? onSubmit : undefined}
        />
      ))}
      <Text
        testID="quiz-spend-summary"
        variant="headline"
        accessibilityLabel={lineA11y}
        accessibilityLiveRegion="polite"
        style={styles.tabular}
      >
        {line}
      </Text>
    </>
  );
}

export function Step3({ answers, setAnswer, onSubmit }: StepProps) {
  const { t } = useTranslation(QUIZ);
  const yesNo = [
    { value: 'yes' as const, label: t('step3.yes') },
    { value: 'no' as const, label: t('step3.no') },
    { value: 'unknown' as const, label: t('notSure') },
  ];
  return (
    <>
      <ChoiceQuestion<OwnCover>
        field="selfHealth"
        testID="quiz-selfHealth"
        label={t('step3.selfHealth.label')}
        helper={t('step3.selfHealth.helper')}
        options={yesNo}
        value={answers.selfHealth}
        onChange={(v) => setAnswer('selfHealth', v)}
      />
      <ChoiceQuestion<OtherCover>
        field="familyHealth"
        testID="quiz-familyHealth"
        label={t('step3.familyHealth.label')}
        options={[...yesNo, { value: 'na', label: t('step3.familyHealth.na') }]}
        value={answers.familyHealth}
        onChange={(v) => setAnswer('familyHealth', v)}
      />
      <ChoiceQuestion<OtherCover>
        field="term"
        testID="quiz-term"
        label={t('step3.term.label')}
        helper={t('step3.term.helper')}
        options={[...yesNo, { value: 'na', label: t('step3.term.na') }]}
        value={answers.term}
        onChange={(v) => setAnswer('term', v)}
      />
      {/* Conflict-log 107 G1: shown once some cover is Yes, as paisaroll.com does; a premium
          counts only then (engine-spec §4.1 rule 2), so the field would otherwise be ignored. */}
      {[answers.selfHealth, answers.familyHealth, answers.term].includes('yes') ? (
        <Amount
          field="premium"
          scale="premium"
          label={t('step3.premium.label')}
          helper={t('step3.premium.helper')}
          optional
          answers={answers}
          setAnswer={setAnswer}
          onSubmit={onSubmit}
        />
      ) : null}
      <Disclaimer text={t('disInsurance')} />
    </>
  );
}

export function Step4({ answers, setAnswer, onSubmit }: StepProps) {
  const { t } = useTranslation(QUIZ);
  const target = emergencyTarget(answers);
  return (
    <>
      <Amount
        field="emergencyFund"
        scale="emergency"
        label={t('step4.label')}
        helper={t('step4.helper')}
        zeroChip="nothingYet"
        answers={answers}
        setAnswer={setAnswer}
        onSubmit={onSubmit}
      />
      <Text
        variant="body"
        color="text.2"
        style={styles.tabular}
        accessibilityLabel={
          target === null ? undefined : t('step4.targetA11y', { amount: words(target) })
        }
      >
        {target === null ? t('step4.targetNoSalary') : t('step4.target', { amount: inr(target) })}
      </Text>
    </>
  );
}

export function Step5({ answers, setAnswer, onSubmit }: StepProps) {
  const { t } = useTranslation(QUIZ);
  return (
    <Amount
      field="monthlyInvestments"
      scale="investments"
      label={t('step5.label')}
      helper={t('step5.helper')}
      zeroChip="nothingYet"
      answers={answers}
      setAnswer={setAnswer}
      onSubmit={onSubmit}
    />
  );
}

const styles = StyleSheet.create({
  question: { gap: 12 },
  text: { gap: 4 },
  tabular: { fontVariant: ['tabular-nums'] },
});
