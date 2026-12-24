import { daysBetween, monthsOn } from './lib/dates.mjs';
import { answers, journey, rs } from './lib/journey.mjs';

await journey('J1: first open, quiz, plan, setup, first spend', { startOn: 10 }, async (j) => {
  const { check, stack } = j;
  const m = j.member();

  j.step('steps 12-14: a new number needs the consents and the 18+ tick; the code stays good');
  const otpRequestId = await m.sendOtp();
  const verify = (status, code, extra) =>
    m.refused('POST', '/auth/otp/verify', status, code, m.verifyBody(otpRequestId, extra));
  await verify(400, 'consents_required');
  const consents = await m.consents('terms_privacy', 'account_updates');
  await verify(400, 'age_confirmation_required', { consents });
  const account = m.keep(
    await m.call(
      'POST',
      '/auth/otp/verify',
      200,
      m.verifyBody(otpRequestId, { consents, ageConfirmed: true }),
    ),
  );
  check.equal('the account is new', account.isNewUser, true);
  check.equal('nothing is done yet', account.user.onboarding, {
    quizCompleted: false,
    trackerSetUp: false,
  });
  check.equal('the invite code has 8 characters', account.user.referralCode.length, 8);
  check.equal(
    'both consents are kept',
    (await m.get('/consents')).consents.map((c) => `${c.type} ${c.status}`).sort(),
    ['account_updates granted', 'terms_privacy granted'],
  );

  j.step("step 15: the name, and the quiz answers of the master plan's example");
  check.equal(
    'the name',
    (await m.call('PATCH', '/me', 200, { name: 'Asha Rao' })).name,
    'Asha Rao',
  );
  const { assessment } = await m.takeQuiz(answers());
  check.equal('the identity is The Grinder', assessment.identity, 'grinder');
  check.equal('the result is confirmed', assessment.provisional, false);
  check.equal('the quiz caused it', assessment.trigger, 'quiz_completed');
  const { essentialsPaise, emergencyPaise, lifestylePaise, rollPaise, investmentPaise } =
    assessment.plan;
  check.equal(
    'the plan: essentials, emergency, lifestyle, Roll, investing',
    [essentialsPaise, emergencyPaise, lifestylePaise, rollPaise, investmentPaise],
    [rs(23_500), rs(7_500), rs(5_000), rs(2_500), rs(11_500)],
  );
  check.equal('the next identity', assessment.next.next, 'strategist');
  check.equal(
    'the milestone: ₹50,000 in about 7 months',
    assessment.next.actions.map((a) => [a.cap, a.amountPaise, a.etaMonths]),
    [['ef1', rs(50_000), 7]],
  );

  j.step('step 16: the tracker, +50 coins');
  const tracker = await m.setUp({ salaryDay: 1, balancePaise: rs(40_000) });
  check.equal('the salary comes from the quiz', tracker.salaryPaise, rs(50_000));
  check.equal('the tracking start', tracker.trackingSince, stack.today());
  check.equal('coins', await m.coinRows(), ['tracker_setup 50']);

  j.step('step 17: the suggested goal, +25 coins');
  const goal = await m.call('POST', '/goals', 201, { kind: 'emergency' });
  check.equal('its target is the milestone', goal.targetPaise, rs(50_000));
  check.equal('its monthly saving is the plan line', goal.monthlyTargetPaise, rs(7_500));
  check.equal('coins', await m.coinRows(), ['tracker_setup 50', 'first_goal 25']);

  j.step('step 18: analytics allowed');
  const [analytics] = await m.consents('analytics');
  await m.call('PUT', '/consents/analytics', 200, {
    status: 'granted',
    documentVersion: analytics.documentVersion,
  });
  await m.call('PUT', '/me/moments/analytics_card', 204);
  check.equal('the card is not shown again', (await m.get('/me/moments')).seen, ['analytics_card']);

  j.step('step 20: "Aaj 240 ka lunch"');
  const pushed = await m.log(m.spend(240, 'food', { source: 'text', note: 'lunch' }));
  check.equal('streak day 1', pushed.authoritative.streak.current, 1);
  const s = await m.get('/tracker/summary');
  const nextSalary = monthsOn(stack.today(), 1, 1);
  const days = daysBetween(stack.today(), nextSalary);
  // ₹40,000 less the spend, and the ₹7,500 and ₹11,500 the plan sets aside (PRD §6.18 rules 5-7).
  const left = rs(40_000 - 240 - 7_500 - 11_500);
  check.equal('the balance', s.balancePaise, rs(39_760));
  check.equal('the next salary day', s.cycle.nextSalaryDate, nextSalary);
  check.equal('days to salary, today included', s.daysToSalary, days);
  check.equal('left until salary', s.leftUntilSalaryPaise, left);
  check.equal('₹ a day', s.perDayPaise, Math.floor(left / days));
  check.known('R2', 'setup and quiz are done', (await m.get('/me')).onboarding, {
    quizCompleted: true,
    trackerSetUp: true,
  });

  j.step('step 21: reminders on');
  const [reminders] = await m.consents('reminders');
  await m.call('PUT', '/consents/reminders', 200, {
    status: 'granted',
    documentVersion: reminders.documentVersion,
  });
  check.equal('the 9 pm nudge', (await m.get('/notification-prefs')).dailyTime, '21:00');
});
