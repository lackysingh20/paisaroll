import { answers, journey, rs, unknown } from './lib/journey.mjs';

await journey('J3: "Not sure" answers', { startOn: 10 }, async (j) => {
  const { check } = j;
  const m = j.member();
  await m.signUp();

  let version = null;
  const save = async (change) => {
    const res = await m.takeQuiz(
      answers(change),
      version,
      version === null ? 'quiz' : 'plan_inputs',
    );
    version = res.profile.version;
    return res.assessment;
  };

  j.step('steps 1-4: family cover and the emergency fund are not known');
  const a = await save((x) => {
    x.insurance.familyHealth = unknown;
    x.emergencyFund = unknown;
  });
  check.equal('the result is provisional', a.provisional, true);
  check.ok('emergency_unknown is flagged', a.flags.includes('emergency_unknown'));
  check.ok(
    'a next step asks for the fund',
    a.steps.some((s) => s.key === 'emergency' && s.confirm),
    () => JSON.stringify(a.steps),
  );
  check.equal('the plan saves as if nothing is there yet', a.plan.emergencyPaise, rs(7_500));
  check.equal(
    'the answers come back as they were given',
    (await m.get('/profile/financial')).answers.emergencyFund,
    unknown,
  );

  j.step('step 4: an unknown expense is left out of the plan, never ₹0');
  const b = await save((x) => {
    x.expenses.family = unknown;
  });
  check.equal('provisional', b.provisional, true);
  check.ok('expenses_incomplete is flagged', b.flags.includes('expenses_incomplete'));
  check.equal('essentials without family', b.plan.essentialsPaise, rs(21_000));
  await m.setUp({ salaryDay: 1, balancePaise: rs(40_000) });
  check.equal(
    'the family bucket has no planned amount',
    (await m.get('/insights/summary')).buckets.find((x) => x.bucket === 'family').plannedPaise,
    null,
  );

  j.step('step 4: an unknown salary gives no plan');
  const c = await save((x) => {
    x.salary = unknown;
  });
  check.ok('salary_unknown is flagged', c.flags.includes('salary_unknown'));
  check.equal('the obstacle', c.bridge.obstacle, 'unplanned');
  check.equal(
    'no plan lines',
    [c.plan.emergencyPaise, c.plan.lifestylePaise, c.plan.rollPaise, c.plan.investmentPaise],
    [0, 0, 0, 0],
  );

  j.step('step 6: a city and an age the benchmarks do not cover');
  const d = await save((x, known) => {
    x.city = known('Other city');
    x.age = known(61);
  });
  check.equal('provisional', d.provisional, true);
  check.ok('city_unsupported is flagged', d.flags.includes('city_unsupported'));
  check.ok('age_unsupported is flagged', d.flags.includes('age_unsupported'));

  j.step('step 5: real answers settle it');
  const e = await save();
  check.equal('confirmed', [e.provisional, e.identity], [false, 'grinder']);
});
