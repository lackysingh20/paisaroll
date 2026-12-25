import { monthsOn } from './lib/dates.mjs';
import { journey, rs } from './lib/journey.mjs';

await journey('J17: bills', { startOn: 10 }, async (j) => {
  const { check, stack } = j;
  const m = j.member();
  await m.onboard();
  const money = async () => {
    const s = await m.get('/tracker/summary');
    return { balance: s.balancePaise, due: s.billsDuePaise, left: s.leftUntilSalaryPaise };
  };
  const bill = (name, rupees, dueDay, category) =>
    m.call('POST', '/bills', 201, { name, amountPaise: rs(rupees), dueDay, category });
  const left = 40_000 - 19_000; // the plan sets ₹19,000 aside

  j.step('steps 1 and 4: a bill due before salary comes off what is left');
  const rent = await bill('Rent', 12_000, 15, 'rent');
  check.equal('due on the 15th', rent.current, {
    dueDate: monthsOn(stack.today(), 0, 15),
    status: 'unpaid',
    settledOn: null,
  });
  check.equal('the money', await money(), {
    balance: rs(40_000),
    due: rs(12_000),
    left: rs(left - 12_000),
  });
  await bill('Water', 300, 5, 'bills');
  check.equal('one due after salary day does not', (await money()).due, rs(12_000));

  j.step('step 3: paid, as a spend in its category');
  const key = crypto.randomUUID();
  const paid = await m.once(`/bills/${rent.id}/paid`, {}, 200, key);
  check.equal(
    'the entry',
    [paid.entry.type, paid.entry.category, paid.entry.amountPaise],
    ['expense', 'rent', rs(12_000)],
  );
  check.equal('what is left does not move', await money(), {
    balance: rs(28_000),
    due: 0,
    left: rs(left - 12_000),
  });
  const twice = await m.once(`/bills/${rent.id}/paid`, {}, 200, key);
  check.equal('a retry pays once', twice.entry.id, paid.entry.id);

  j.step('step 3: a card bill whose spends are already in');
  const card = await bill('Credit card', 5_000, 20, 'other');
  const settled = await m.once(`/bills/${card.id}/paid`, { record: 'card_bill_payment' });
  check.equal('a record, not a spend', settled.entry.type, 'card_bill_payment');
  check.equal('the balance stays', (await money()).balance, rs(28_000));
  check.equal('and so does Spent', (await m.get('/insights/summary')).spentPaise, rs(12_000));

  j.step('skipping one');
  const gym = await bill('Gym', 1_000, 25, 'health');
  check.equal('due', (await money()).due, rs(1_000));
  check.equal(
    'skipped',
    (await m.call('POST', `/bills/${gym.id}/skip`, 200)).current.status,
    'skipped',
  );
  check.equal('nothing due', (await money()).due, 0);

  j.step('next month it is due again');
  await stack.moveTo(monthsOn(stack.today(), 1, 1));
  const list = (await m.get('/bills')).bills;
  check.equal('the rent', list.find((b) => b.id === rent.id).current, {
    dueDate: monthsOn(stack.today(), 0, 15),
    status: 'unpaid',
    settledOn: null,
  });
  await stack.jobs('bill-reminders');
  await m.call('DELETE', `/bills/${rent.id}`, 204);
  check.equal(
    'deleted',
    (await m.get('/bills')).bills.some((b) => b.id === rent.id),
    false,
  );
});
