import { journey, rs } from './lib/journey.mjs';

/** The phone reads the words (packages/engine); the api gets the entries and the corrections. */
await journey('J19: two spends from one line, and a correction', { startOn: 10 }, async (j) => {
  const { check } = j;
  const m = j.member();
  await m.onboard();

  j.step('step 4: "Lunch 250, auto 80"');
  await m.log(
    m.spend(250, 'food', { source: 'text', note: 'Lunch' }),
    m.spend(80, 'travel', { source: 'voice', note: 'auto' }),
  );
  check.equal('both came off', (await m.get('/tracker/summary')).balancePaise, rs(39_670));
  check.equal(
    'they keep how they were added',
    (await m.get('/entries')).changes.map((e) => `${e.source} ${e.category}`).sort(),
    ['text food', 'voice travel'],
  );

  j.step('step 3: a correction is taken only once it is allowed');
  const { engineVersion } = await m.get('/assessment');
  const correction = {
    corrections: [{ phrase: 'auto', category: 'travel', engineVersion }],
  };
  await m.refused('POST', '/parser/corrections', 403, 'consent_required', correction);
  const [{ documentVersion }] = await m.consents('parser_improvement');
  await m.call('PUT', '/consents/parser_improvement', 200, { status: 'granted', documentVersion });
  await m.call('PUT', '/me/moments/parser_prompt', 204);
  await m.call('POST', '/parser/corrections', 202, correction);
  await m.call('PUT', '/consents/parser_improvement', 200, {
    status: 'withdrawn',
    documentVersion,
  });
  await m.refused('POST', '/parser/corrections', 403, 'consent_required', correction);
});
