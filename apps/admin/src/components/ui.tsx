import { useEffect, useId, useRef } from 'react';
import { ApiError } from '../api/client';

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <p className="state" role="status" aria-live="polite">
      {label}
    </p>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="state">{children}</p>;
}

/** Plain words for the codes staff meet most; otherwise admin-api's own (plain, kind) message. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  switch (error.code) {
    case 'unauthorized':
      return 'Your sign-in has expired. Reload the page to sign in again.';
    case 'forbidden':
      return "You don't have access to this.";
    case 'not_found':
      return error.status === 404 ? 'Not found.' : error.message;
    case 'version_conflict':
      return 'Someone changed this after you opened it. Reload to see the latest version.';
    default:
      return error.message;
  }
}

/** An expired IAP session: asking again can't work, but a reload takes them to sign-in. */
const isSignedOut = (error: unknown) => error instanceof ApiError && error.status === 401;

/** Where the keyboard goes when an error is taken away: the line, dialog or area it was in. */
function placeOf(button: HTMLElement) {
  const area = button.closest<HTMLElement>('details, dialog, [tabindex="-1"]');
  return area?.matches('details, dialog') ? area.querySelector<HTMLElement>('summary, h2') : area;
}

/**
 * An error, with "Try again" where asking again can work. That button goes away once pressed, so
 * the area it was in takes the focus; otherwise it falls back to the top of the page.
 */
export function ErrorView({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const requestId = error instanceof ApiError ? error.requestId : undefined;
  const place = useRef<HTMLElement | null>(null);
  useEffect(
    () => () => {
      if (focusLost()) place.current?.focus({ preventScroll: true });
    },
    [],
  );
  return (
    <div className="error" role="alert">
      <p>{errorMessage(error)}</p>
      {requestId ? <p className="muted">Reference: {requestId}</p> : null}
      {onRetry ? (
        <button
          type="button"
          onClick={(e) => {
            place.current = placeOf(e.currentTarget);
            if (isSignedOut(error)) window.location.reload();
            else onRetry();
          }}
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

/**
 * Focuses the element when it appears (and again when `when` changes), for a view that replaces the
 * one the keyboard was on. Without it, focus falls back to the top of the page.
 */
export function useFocusOnShow<T extends HTMLElement>(when: unknown = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (when) ref.current?.focus();
  }, [when]);
  return ref;
}

/** Nothing has the keyboard: what it was on has been switched off or taken away. */
const focusLost = () => document.activeElement === document.body;

/**
 * For a button switched off while it works, which makes it lose focus. Once done it takes focus
 * back, so a refused form can be sent again at once. If the form was emptied for the next entry,
 * its first field takes focus instead.
 */
export function useKeepFocus(busy: boolean) {
  const ref = useRef<HTMLButtonElement>(null);
  const wasBusy = useRef(false);
  useEffect(() => {
    const button = ref.current;
    if (wasBusy.current && !busy && button && focusLost()) {
      if (button.disabled)
        button.form?.querySelector<HTMLElement>('input, select, textarea')?.focus();
      else button.focus();
    }
    wasBusy.current = busy;
  }, [busy]);
  return ref;
}

/**
 * For when an action takes away the row or button it was started from. Once something was done
 * (`notice`), this element takes the focus that went with it; `updatedAt` is when the page's data
 * was last loaded.
 */
export function useCatchFocus<T extends HTMLElement>(notice: string, updatedAt: number) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (notice && focusLost()) ref.current?.focus();
  }, [notice, updatedAt]);
  return ref;
}

/**
 * A modal on the native `<dialog>`: focus moves in and is trapped, Escape closes it, and focus
 * returns to the opener. Children mount only while open, so each opening starts fresh.
 */
export function Dialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={open ? titleId : undefined} onClose={onClose}>
      {open ? (
        <>
          <h2 id={titleId} tabIndex={-1}>
            {title}
          </h2>
          {children}
        </>
      ) : null}
    </dialog>
  );
}

export interface ReasonValue {
  kind: string;
  note: string;
}

export const REASON_KINDS = ['Support request', 'Privacy request', 'Fraud review', 'Other'];
const NOTE_MIN = 5;
const NOTE_MAX = 450;

/** The `reason` admin-api stores (10–500 characters), or null while the note is too short. */
export function reasonText({ kind, note }: ReasonValue): string | null {
  const trimmed = note.trim();
  return trimmed.length >= NOTE_MIN ? `${kind}: ${trimmed}` : null;
}

/** Reason picker plus a required note (PRD §13.3). Both go to the audit log. */
export function ReasonField({
  value,
  onChange,
  kinds = REASON_KINDS,
}: {
  value: ReasonValue;
  onChange: (value: ReasonValue) => void;
  kinds?: readonly string[];
}) {
  const id = useId();
  return (
    <fieldset className="reason">
      <legend>Reason</legend>
      <label htmlFor={`${id}-kind`}>Why is this needed?</label>
      <select
        id={`${id}-kind`}
        value={value.kind}
        onChange={(e) => onChange({ ...value, kind: e.target.value })}
      >
        {kinds.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      <label htmlFor={`${id}-note`}>Note (required, at least {NOTE_MIN} characters)</label>
      <textarea
        id={`${id}-note`}
        value={value.note}
        maxLength={NOTE_MAX}
        rows={3}
        required
        aria-describedby={`${id}-hint`}
        onChange={(e) => onChange({ ...value, note: e.target.value })}
      />
      <p id={`${id}-hint`} className="hint">
        For example a ticket number. Don&apos;t type phone numbers, names or other personal details:
        this note is kept in the audit log.
      </p>
    </fieldset>
  );
}

export function PageHeader({
  title,
  headingRef,
  children,
}: {
  title: string;
  /** For a screen that moves focus to its heading. */
  headingRef?: React.Ref<HTMLHeadingElement>;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-header">
      <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>
        {title}
      </h1>
      {children}
    </div>
  );
}
