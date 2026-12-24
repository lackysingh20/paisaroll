import { answers, journey, rs } from './lib/journey.mjs';

await journey('J9: inviting friends', { startOn: 10 }, async (j) => {
  const { check } = j;
  const inviter = j.member();
  await inviter.onboard();
  const mine = async () => (await inviter.get('/referrals')).counts;
  const start = await inviter.get('/referrals');
  check.equal('the link', start.link, `https://paisaroll.com/r/${start.code}`);
  check.equal('the reward', start.rewardCoins, 100);

  const join = async (n, change = () => {}) => {
    const friend = j.member(n);
    let extra = { referralCode: start.code };
    change(friend, (more) => (extra = { ...extra, ...more }));
    await friend.signUp(extra);
    return friend;
  };
  const finish = async (friend) => {
    await friend.takeQuiz(answers());
    await friend.setUp({ salaryDay: 1, balancePaise: rs(10_000) });
  };

  j.step('steps 5-8: a friend joins, then finishes setting up');
  const first = await join(1);
  check.equal('joined, finishing setup', await mine(), {
    joined: 1,
    finishingSetup: 1,
    rewarded: 0,
    notEligible: 0,
  });
  await finish(first);
  check.equal('rewarded', await mine(), {
    joined: 1,
    finishingSetup: 0,
    rewarded: 1,
    notEligible: 0,
  });
  check.equal('+100 coins', await inviter.coinRows(), ['tracker_setup 50', 'referral 100']);
  check.equal('the friend gets none', await first.coinRows(), ['tracker_setup 50']);

  j.step('step 6: a code that does not work never stops a sign-up');
  const stranger = j.member(2);
  const res = await stranger.signUp({ referralCode: 'ZZZZZZZZ' });
  check.equal('signed up', res.isNewUser, true);
  check.equal('the inviter has the one friend', (await mine()).joined, 1);

  j.step('step 10: a phone seen before is not eligible');
  await finish(await join(3, (f) => (f.deviceId = first.deviceId)));
  check.equal('not eligible at once', await mine(), {
    joined: 2,
    finishingSetup: 0,
    rewarded: 1,
    notEligible: 1,
  });

  j.step('step 10: a missing device check waits for support');
  const held = await join(4, (f, set) =>
    set({ device: { deviceId: f.deviceId, platform: 'android', appVersion: '1.0.0' } }),
  );
  await finish(held);
  check.equal('it counts as finishing setup', (await mine()).finishingSetup, 1);
  check.equal(
    'its coins are shown as waiting',
    (await inviter.get('/coins/pending')).items.map((i) => [i.reason, i.coins]),
    [['referral', 100]],
  );

  j.step('steps 8-9: 5 rewards a month, Squad Builder at 3, the 6th friend pays nothing');
  const badge = async () =>
    (await inviter.get('/badges')).badges.find((b) => b.badge === 'squad_builder')?.earnedAt !=
    null;
  await finish(await join(5));
  check.equal('no badge at 2', await badge(), false);
  await finish(await join(6));
  check.equal('the badge at 3', await badge(), true);
  await finish(await join(7));
  await finish(await join(8));
  await finish(await join(9));
  const end = await inviter.get('/referrals');
  check.equal('5 rewarded this month', end.rewardedThisMonth, 5);
  check.equal('the counts', end.counts, {
    joined: 8,
    finishingSetup: 1,
    rewarded: 5,
    notEligible: 2,
  });
  check.equal('500 coins and setup', await inviter.coins(), 550);
});
