import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { api, unwrap, type Schemas } from '../api/client';
import {
  Dialog,
  ErrorView,
  ReasonField,
  reasonText,
  useKeepFocus,
  type ReasonValue,
} from '../components/ui';
import { formatCount } from '../format';

type Contact = Schemas['AdminRevealedContact'];

function Actions({
  onCancel,
  confirmLabel,
  disabled,
  pending,
  danger,
}: {
  onCancel: () => void;
  confirmLabel: string;
  disabled: boolean;
  pending: boolean;
  danger?: boolean;
}) {
  const submit = useKeepFocus(pending);
  return (
    <div className="dialog-actions">
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
      <button
        ref={submit}
        type="submit"
        className={danger ? 'danger' : 'primary'}
        disabled={disabled || pending}
        aria-disabled={disabled || pending}
      >
        {pending ? 'Working…' : confirmLabel}
      </button>
    </div>
  );
}

export type RevealField = Schemas['AdminRevealField'];

export const REVEAL_FIELD_LABEL: Record<RevealField, string> = {
  phone: 'mobile number',
  email: 'email',
  name: 'name',
};

/** The reason picker's words → the contract's `AdminRevealReasonCode` (PRD §13.3). */
const REVEAL_REASON_CODE: Record<string, Schemas['AdminRevealReasonCode']> = {
  'Support request': 'support_request',
  'Privacy request': 'privacy_request',
  'Fraud review': 'fraud_review',
  Other: 'other',
};

/**
 * A-03 (PRD §13.3): a reason first, then one contact field. Only that field is revealed (data
 * minimisation); the reveal is audited with the field and the reason code.
 */
export function RevealDialog({
  userId,
  field,
  onClose,
  onRevealed,
}: {
  userId: string;
  field: RevealField | null;
  onClose: () => void;
  onRevealed: (field: RevealField, contact: Contact) => void;
}) {
  return (
    <Dialog
      open={field !== null}
      title={`Reveal ${field ? REVEAL_FIELD_LABEL[field] : ''}`}
      onClose={onClose}
    >
      {field ? (
        <RevealForm userId={userId} field={field} onClose={onClose} onRevealed={onRevealed} />
      ) : null}
    </Dialog>
  );
}

function RevealForm({
  userId,
  field,
  onClose,
  onRevealed,
}: {
  userId: string;
  field: RevealField;
  onClose: () => void;
  onRevealed: (field: RevealField, contact: Contact) => void;
}) {
  const [reason, setReason] = useState<ReasonValue>({ kind: 'Support request', note: '' });
  const text = reasonText(reason);
  const reveal = useMutation({
    mutationFn: (r: string) =>
      unwrap(
        api.POST('/admin/users/{id}/reveal', {
          params: { path: { id: userId } },
          body: { field, reasonCode: REVEAL_REASON_CODE[reason.kind] ?? 'other', reason: r },
        }),
      ),
    // Revealed values live only in the screen's state, never in the query cache.
    gcTime: 0,
    onSuccess: (contact) => {
      onRevealed(field, contact);
      onClose();
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text) reveal.mutate(text);
      }}
    >
      <p>
        Only the {REVEAL_FIELD_LABEL[field]} is shown, for 5 minutes. Your name, the field and your
        reason are recorded in the audit log.
      </p>
      <ReasonField value={reason} onChange={setReason} />
      {reveal.isError ? <ErrorView error={reveal.error} /> : null}
      <Actions
        onCancel={onClose}
        confirmLabel="Reveal"
        disabled={!text}
        pending={reveal.isPending}
      />
    </form>
  );
}

/** A-04 (PRD §13.4): an action that needs only a reason, such as revoke sessions or unlock OTP. */
export function ReasonActionDialog({
  title,
  description,
  confirmLabel,
  open,
  onClose,
  onDone,
  run,
  danger,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
  run: (reason: string) => Promise<unknown>;
  danger?: boolean;
}) {
  return (
    <Dialog open={open} title={title} onClose={onClose}>
      <ReasonActionForm
        description={description}
        confirmLabel={confirmLabel}
        onClose={onClose}
        onDone={onDone}
        run={run}
        danger={danger ?? false}
      />
    </Dialog>
  );
}

function ReasonActionForm({
  description,
  confirmLabel,
  onClose,
  onDone,
  run,
  danger,
}: {
  description: string;
  confirmLabel: string;
  onClose: () => void;
  onDone: () => void;
  run: (reason: string) => Promise<unknown>;
  danger: boolean;
}) {
  const [reason, setReason] = useState<ReasonValue>({ kind: 'Support request', note: '' });
  const text = reasonText(reason);
  const action = useMutation({
    mutationFn: run,
    onSuccess: () => {
      onDone();
      onClose();
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text) action.mutate(text);
      }}
    >
      <p>{description}</p>
      <ReasonField value={reason} onChange={setReason} />
      {action.isError ? <ErrorView error={action.error} /> : null}
      <Actions
        onCancel={onClose}
        confirmLabel={confirmLabel}
        disabled={!text}
        pending={action.isPending}
        danger={danger}
      />
    </form>
  );
}

export const COIN_REASONS = ['Goodwill', 'Bug fix', 'Fraud reversal', 'Other'];

/** The contract's reason code for each picker label (PRD §13.6). */
const COIN_REASON_CODE = {
  Goodwill: 'goodwill',
  'Bug fix': 'bug_fix',
  'Fraud reversal': 'fraud_reversal',
  Other: 'other',
} as const;

/**
 * A-06 (PRD §13.6): add or remove coins with a reason code and a note, previewing the new
 * balance. Admin only in V1 (conflict log 87). The balance
 * may not go below zero (PROPOSED).
 */
export function CoinAdjustDialog({
  userId,
  balance,
  open,
  onClose,
  onDone,
}: {
  userId: string;
  balance: number;
  open: boolean;
  onClose: () => void;
  onDone: (newBalance: number) => void;
}) {
  return (
    <Dialog open={open} title="Adjust coins" onClose={onClose}>
      <CoinAdjustForm userId={userId} balance={balance} onClose={onClose} onDone={onDone} />
    </Dialog>
  );
}

function CoinAdjustForm({
  userId,
  balance,
  onClose,
  onDone,
}: {
  userId: string;
  balance: number;
  onClose: () => void;
  onDone: (newBalance: number) => void;
}) {
  const id = useId();
  const [direction, setDirection] = useState<'add' | 'remove'>('add');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState<ReasonValue>({ kind: 'Goodwill', note: '' });
  // One key per dialog: a retried submit is the same action (security §8).
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const coins = /^\d{1,5}$/.test(amount) ? Number(amount) * (direction === 'add' ? 1 : -1) : 0;
  const next = balance + coins;
  const text = reasonText(reason);
  const valid = coins !== 0 && next >= 0 && text !== null;
  const adjust = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/admin/coins/adjust', {
          params: { header: { 'idempotency-key': idempotencyKey } },
          body: {
            userId,
            coins,
            reasonCode: COIN_REASON_CODE[reason.kind as keyof typeof COIN_REASON_CODE],
            reason: text!,
          },
        }),
      ),
    onSuccess: (res) => {
      onDone(res.coinBalance);
      onClose();
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) adjust.mutate();
      }}
    >
      <p>Coins have no cash value. The change is written to the coin ledger and the audit log.</p>
      <fieldset className="inline">
        <legend>Change</legend>
        <label>
          <input
            type="radio"
            name={`${id}-dir`}
            checked={direction === 'add'}
            onChange={() => setDirection('add')}
          />
          Add
        </label>
        <label>
          <input
            type="radio"
            name={`${id}-dir`}
            checked={direction === 'remove'}
            onChange={() => setDirection('remove')}
          />
          Remove
        </label>
      </fieldset>
      <label htmlFor={`${id}-amount`}>Coins</label>
      <input
        id={`${id}-amount`}
        inputMode="numeric"
        value={amount}
        onChange={(e) => setAmount(e.target.value.trim())}
        aria-describedby={`${id}-preview`}
      />
      <p id={`${id}-preview`} className={next < 0 ? 'field-error' : 'hint'} aria-live="polite">
        {next < 0
          ? `That would take the balance below zero (now ${formatCount(balance)}).`
          : `Balance: ${formatCount(balance)} → ${formatCount(next)} coins`}
      </p>
      <ReasonField value={reason} onChange={setReason} kinds={COIN_REASONS} />
      {adjust.isError ? <ErrorView error={adjust.error} /> : null}
      <Actions
        onCancel={onClose}
        confirmLabel="Adjust coins"
        disabled={!valid}
        pending={adjust.isPending}
      />
    </form>
  );
}

type ConsentType = Schemas['ConsentType'];

/**
 * A support-recorded withdrawal (consents §6, §8): a verified user asked support to withdraw one
 * consent. It needs a reason and the ticket it came from. Staff never give consent.
 */
export function WithdrawConsentDialog({
  userId,
  type,
  label,
  onClose,
  onDone,
}: {
  userId: string;
  type: ConsentType | null;
  label: string;
  onClose: () => void;
  onDone: () => void;
}) {
  return (
    <Dialog open={type !== null} title={`Record withdrawal: ${label}`} onClose={onClose}>
      {type ? (
        <WithdrawConsentForm userId={userId} type={type} onClose={onClose} onDone={onDone} />
      ) : null}
    </Dialog>
  );
}

function WithdrawConsentForm({
  userId,
  type,
  onClose,
  onDone,
}: {
  userId: string;
  type: ConsentType;
  onClose: () => void;
  onDone: () => void;
}) {
  const id = useId();
  const [reason, setReason] = useState<ReasonValue>({ kind: 'Support request', note: '' });
  const [ticketRef, setTicketRef] = useState('');
  const text = reasonText(reason);
  const ticket = ticketRef.trim();
  const withdraw = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/admin/users/{id}/consents/{type}/withdraw', {
          params: { path: { id: userId, type } },
          body: { reason: text!, ticketRef: ticket },
        }),
      ),
    onSuccess: () => {
      onDone();
      onClose();
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text && ticket) withdraw.mutate();
      }}
    >
      <p>Only when the user asked for it. The change takes effect at once and is recorded.</p>
      <label htmlFor={`${id}-ticket`}>Ticket or chat reference</label>
      <input
        id={`${id}-ticket`}
        maxLength={64}
        autoComplete="off"
        value={ticketRef}
        onChange={(e) => setTicketRef(e.target.value)}
      />
      <ReasonField value={reason} onChange={setReason} kinds={['Support request', 'Other']} />
      {withdraw.isError ? <ErrorView error={withdraw.error} /> : null}
      <Actions
        onCancel={onClose}
        confirmLabel="Record withdrawal"
        disabled={!text || !ticket}
        pending={withdraw.isPending}
      />
    </form>
  );
}
