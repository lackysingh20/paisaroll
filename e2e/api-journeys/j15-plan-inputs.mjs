import { addDays, monthsOn } from './lib/dates.mjs';
import { answers, journey, rs } from './lib/journey.mjs';

await journey('J15: changing plan inputs and the salary', { startOn: 1 }, async (j) => {
  const { check, stack } = j;
  const m = j.member();
  await m.onboard();
  const start = stack.today();
  const lines = (p) => [
    p.essentialsPaise,
    p.emergencyPaise,
    p.lifestylePaise,
    p.rollPaise,
    p.investmentPaise,
  ];

  j.step('step 2: the rent rises by ₹2,000');
  const rent = (a, known) => (a.expenses.homeBills = known(rs(17_000)));
  const one = await m.takeQuiz(answers(rent), 1, 'plan_inputs');
  check.equal('why', one.assessment.trigger, 'plan_inputs_saved');
  check.equal(
    'the money comes from investing',
    lines(one.assessment.plan),
    [25_500, 7_500, 5_000, 2_500, 9_500].map(rs),
  );
  await m.refused('PUT', '/profile/financial', 409, 'version_conflict', {
    answers: answers(),
    source: 'plan_inputs',
    baseVersion: 1,
  });

  j.step('step 3: the salary goes to ₹60,000: the level now, the plan and the credit next month');
  const plan = (await m.get('/plan/current')).planned;
  const two = await m.takeQuiz(
    answers((a, known) => {
      rent(a, known);
      a.salary = known(rs(60_000));
    }),
    2,
    'plan_inputs',
  );
  check.equal('why', two.assessment.trigger, 'salary_changed');
  check.equal(
    "this month's plan stays",
    lines((await m.get('/plan/current')).planned),
    lines(plan),
  );

  j.step('step 4: health cover ends, and the level goes down with a reason');
  const before = two.assessment.identity;
  const three = await m.takeQuiz(
    answers((a, known) => {
      rent(a, known);
      a.salary = known(rs(60_000));
      a.insurance.selfHealth = known(false);
    }),
    3,
    'plan_inputs',
  );
  check.equal('the level before is kept', three.assessment.previousIdentity, before);
  check.ok(
    'health is a next step',
    three.assessment.steps.some((s) => s.key === 'health'),
  );

  j.step('salary day: the new salary and its plan');
  await stack.moveTo(addDays(start, 20));
  await m.refresh();
  const next = monthsOn(start, 1);
  await stack.moveTo(addDays(next, -1));
  await m.log(m.spend(100, 'food'));
  await stack.moveTo(next);
  await stack.jobs('salary-credit', 'cycle-close', 'coins');
  check.equal(
    '₹60,000 is added',
    (await m.get('/tracker/summary')).balancePaise,
    rs(40_000 - 100 + 60_000),
  );
  check.equal(
    'the plan for ₹60,000 (engine-spec §4.2)',
    lines((await m.get('/plan/current')).planned),
    [25_500, 9_000, 6_000, 3_000, 16_500].map(rs),
  );
});
