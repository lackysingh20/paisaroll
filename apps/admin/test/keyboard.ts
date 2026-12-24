import { fireEvent, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

/**
 * A keyboard and nothing else, for the staff tasks in keyboard.test.tsx. jsdom sends key events but
 * doesn't act on them, so this does what a browser does: Tab moves in page order (inside an open
 * dialog only), Enter and Space press, arrows change a choice, Escape closes a dialog.
 *
 * As in a browser, a control that is switched off or removed loses the focus. Pressing a key while
 * nothing has it fails the test, because someone using a keyboard would be back at the page's top.
 */
export function keyboard() {
  let started = false;
  const focused = () => document.activeElement as HTMLElement;

  // jsdom keeps the focus on a control that has just been disabled; browsers don't.
  const watch = new MutationObserver(() => {
    if (focused().matches(':disabled')) focused().blur();
  });
  watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['disabled'] });

  // setup.ts opens and closes dialogs; a browser also moves the focus in and back.
  const { showModal, close } = HTMLDialogElement.prototype;
  const openers = new WeakMap<HTMLDialogElement, HTMLElement>();
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    openers.set(this, focused());
    showModal.call(this);
    stops()[0]?.focus();
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    const wasOpen = this.open;
    close.call(this);
    if (wasOpen) openers.get(this)?.focus();
  };

  /** Everything Tab stops at, in order. */
  function stops(): HTMLElement[] {
    const root = document.querySelector('dialog[open]') ?? document.body;
    const all = root.querySelectorAll<HTMLElement>(
      'a[href], button, input, select, textarea, summary, [tabindex]',
    );
    return [...all].filter(
      (el) =>
        el.tabIndex >= 0 &&
        !el.matches(':disabled') &&
        !(el instanceof HTMLInputElement && el.type === 'radio' && !el.checked) &&
        (el.tagName === 'SUMMARY' || !el.closest('details:not([open])')),
    );
  }

  function act(el: HTMLElement, key: string) {
    if (key === 'Tab') {
      const list = stops();
      const at = list.indexOf(el);
      const next = list[(at + 1) % list.length];
      expect(next, 'there is somewhere to Tab to').toBeDefined();
      next!.focus();
    } else if (key === 'Escape') {
      document.querySelector<HTMLDialogElement>('dialog[open]')?.close();
    } else if (key === 'Enter' && el instanceof HTMLInputElement) {
      const submit = el.form?.querySelector<HTMLButtonElement>('button[type=submit]');
      if (submit && !submit.disabled) fireEvent.click(submit);
    } else if (el.matches('button, a, summary')) {
      if (key === 'Enter' || (key === ' ' && !el.matches('a'))) fireEvent.click(el);
    } else if (key === ' ' && el instanceof HTMLInputElement && el.type === 'checkbox') {
      fireEvent.click(el);
    } else if (key.startsWith('Arrow') && el instanceof HTMLSelectElement) {
      const to = el.options[el.selectedIndex + (key === 'ArrowDown' ? 1 : -1)];
      if (to) fireEvent.change(el, { target: { value: to.value } });
    } else if (key.startsWith('Arrow') && el instanceof HTMLInputElement && el.type === 'radio') {
      const group = [...document.querySelectorAll<HTMLInputElement>(`input[name="${el.name}"]`)];
      const step = key === 'ArrowDown' ? 1 : -1;
      const to = group[(group.indexOf(el) + step + group.length) % group.length]!;
      to.focus();
      fireEvent.click(to);
    }
  }

  const press = (key: string) => {
    const el = focused();
    if (started) expect(el, `something has the focus before ${key}`).not.toBe(document.body);
    started = true;
    if (fireEvent.keyDown(el, { key })) act(el, key);
  };
  return {
    press,
    /** Tab until `el` has the focus. */
    tabTo(el: HTMLElement) {
      for (let i = 0; i <= stops().length + 1 && focused() !== el; i++) press('Tab');
      expect(focused()).toBe(el);
    },
    type(text: string) {
      const el = focused();
      expect(el.matches('input, textarea'), 'a field to type in').toBe(true);
      const field = el as HTMLInputElement;
      fireEvent.change(field, { target: { value: field.value + text } });
    },
    /** Waits until `el` has the focus. */
    lands: (el: () => HTMLElement) => waitFor(() => expect(focused()).toBe(el())),
    stop() {
      watch.disconnect();
      Object.assign(HTMLDialogElement.prototype, { showModal, close });
    },
  };
}
