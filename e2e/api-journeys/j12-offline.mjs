import { randomUUID } from 'node:crypto';
import { addDays, monthsOn } from './lib/dates.mjs';
import { journey, rs } from './lib/journey.mjs';

await journey('J12: entries that arrive late, twice or not at all', { startOn: 10 }, async (j) => {
  const { check, stack } = j;
  const m = j.member();
  await m.onboard();
  const balance = async () => (await m.get('/tracker/summary')).balancePaise;

  j.step('steps 4-6: an outbox of three, sent again after a lost answer');
  const events = [m.spend(240, 'food'), m.spend(80, 'travel'), m.spend(1_000, 'shopping')];
  await m.log(...events);
  const replay = await m.push(...events);
  check.equal(
    'the replay',
    replay.results.map((r) => r.status),
    ['duplicate', 'duplicate', 'duplicate'],
  );
  check.equal('counted once', await balance(), rs(40_000 - 1_320));

  j.step('an edit, a delete and a stale edit');
  const [lunch, auto] = events;
  const edit = (baseVersion, rupees) =>
    m.event('entry.update', { amountPaise: rs(rupees) }, { entityId: lunch.entityId, baseVersion });
  const edited = await m.log(edit(1, 300));
  check.equal('the next version', edited.results[0].entity.version, 2);
  await m.log(m.event('entry.delete', undefined, { entityId: auto.entityId, baseVersion: 1 }));
  check.equal('both show in the balance', await balance(), rs(40_000 - 1_300));
  check.equal(
    'editing what is gone',
    (
      await m.push(
        m.event(
          'entry.update',
          { amountPaise: rs(90) },
          { entityId: auto.entityId, baseVersion: 2 },
        ),
      )
    ).results[0].status,
    'gone',
  );
  const pulled = await m.get('/entries');
  check.equal(
    'the pull has two entries and a tombstone',
    pulled.changes.map((c) => c.deleted).sort(),
    [false, false, true],
  );
  check.equal(
    'nothing new after the cursor',
    (await m.get(`/entries?cursor=${encodeURIComponent(pulled.nextCursor)}`)).changes,
    [],
  );

  j.step('what the server refuses, one by one, without losing the rest');
  const today = stack.today();
  const mixed = await m.push(
    m.spend(50, 'food', { entryDate: addDays(today, 1) }),
    m.spend(50, 'food', { entryDate: monthsOn(today, -2) }),
    m.spend(50, 'food'),
  );
  check.equal(
    'results',
    mixed.results.map((r) => r.code ?? r.status),
    ['entry_date_in_future', 'cycle_closed', 'applied'],
  );

  j.step('step 2: a goal deposit made offline goes in once');
  const goal = await m.call('POST', '/goals', 201, { kind: 'emergency' });
  const key = randomUUID();
  const deposit = { direction: 'deposit', amountPaise: rs(500), depositDate: today };
  const one = await m.once(`/goals/${goal.id}/deposits`, deposit, 201, key);
  const two = await m.once(`/goals/${goal.id}/deposits`, deposit, 201, key);
  check.equal('the same deposit', two.deposit.id, one.deposit.id);
  check.equal('saved', (await m.get('/goals')).goals[0].savedPaise, rs(500));
  await m.refused(
    'POST',
    `/goals/${goal.id}/deposits`,
    409,
    'idempotency_key_reused',
    { ...deposit, amountPaise: rs(600) },
    { 'idempotency-key': key },
  );

  j.step('step 7: saved 47 hours ago counts on its day; saved 3 days ago counts today');
  const HOUR = 3_600_000;
  const saved = (hours) => new Date(stack.now() - hours * HOUR).toISOString();
  await stack.moveTo(addDays(today, 4));
  const old = await m.log(
    m.spend(10, 'food', { entryDate: addDays(today, 1) }, { occurredAt: saved(72) }),
  );
  check.equal('it counts today', old.authoritative.streak, {
    current: 1,
    best: 1,
    freezesHeld: 0,
    todayLogged: true,
    lastLoggedDay: stack.today(),
  });
  const recent = await m.log(
    m.spend(10, 'food', { entryDate: addDays(today, 3) }, { occurredAt: saved(24) }),
  );
  check.equal('yesterday and today', recent.authoritative.streak.current, 2);

  j.step('step 7: the cycle that just closed takes entries for 7 days');
  const next = monthsOn(today, 1, 1);
  await stack.moveTo(next);
  await stack.jobs('salary-credit', 'cycle-close', 'coins');
  await stack.moveTo(addDays(next, 6));
  const inOld = (rupees) => m.spend(rupees, 'food', { entryDate: addDays(next, -1) });
  const cycle = monthsOn(today, 0, 1);
  const read = async () => m.get(`/insights/monthly-read?cycle=${cycle}`);
  const spent = (r) => r.cards.find((c) => c.kind === 'numbers').spentPaise;
  const before = await read();
  await m.log(inOld(500));
  const after = await read();
  check.equal('the read has it', spent(after) - spent(before), rs(500));
  check.equal('and says so', after.updatedWithLateEntries, true);
  await stack.tomorrow();
  check.equal(
    'the 8th day is too late',
    (await m.push(inOld(500))).results[0].code,
    'cycle_closed',
  );
});
