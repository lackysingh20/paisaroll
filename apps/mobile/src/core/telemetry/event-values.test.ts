import { track } from './analytics';

// Owner decision E28 (conflict-log 107): a value events.md doesn't list fails `pnpm typecheck`.
// These calls are never run; the @ts-expect-error lines fail typecheck if the value is accepted.
function typeChecks() {
  track('freeze_purchase_failed', { reason: 'max_held' });
  // @ts-expect-error the raw API code isn't an events.md value (drift audit, analytics row 8)
  track('freeze_purchase_failed', { reason: 'max_freezes_held' });
  track('freeze_offer_viewed', { from: 'home_card' });
  // @ts-expect-error "home" isn't an events.md value (drift audit, analytics row 9)
  track('freeze_offer_viewed', { from: 'home' });
}

it('event values are checked at compile time', () => {
  expect(typeof typeChecks).toBe('function');
});
