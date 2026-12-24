import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { journey, rs } from './lib/journey.mjs';

/** A made-up statement from the parser's own test generator, ending yesterday. Needs uv. */
function statement() {
  const dir = mkdtempSync(join(tmpdir(), 'paisaroll-j10-'));
  try {
    const at = (path) => fileURLToPath(new URL(path, import.meta.url));
    const out = join(dir, 'statement.pdf');
    execFileSync('uv', ['run', 'python', at('../fixtures/make-statement.py'), out], {
      cwd: at('../../apps/statement-parser'),
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    return readFileSync(out);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

const options = { services: ['statement-parser'] };
await journey('J10: a statement, from upload to deletion', options, async (j) => {
  const { check } = j;
  const m = j.member();
  await m.onboard();
  const before = await m.get('/plan/current');
  const [{ documentVersion }] = await m.consents('statement_processing');
  const upload = (bytes) => {
    const form = new FormData();
    form.set('file', new Blob([bytes], { type: 'application/pdf' }), 'statement.pdf');
    form.set('consentDocumentVersion', documentVersion);
    return form;
  };

  j.step('step 4: a file that is not a PDF is refused in words');
  await m.refused('POST', '/statements', 422, 'statement_not_pdf', upload('not a statement'));

  j.step('steps 3-5: the pattern');
  const preview = await m.call('POST', '/statements', 200, upload(statement()));
  const { pattern, found } = preview;
  check.equal('the bank', preview.bank, 'HDFC');
  check.equal('six months', preview.monthsCovered, 6);
  check.ok('at most 4 top categories', pattern.topCategories.length <= 4);
  check.ok('a salary was found', found.salary !== null);
  check.ok('bills were found', found.bills.length > 0);
  check.ok("the statement ended yesterday, so today's balance is offered", found.closingBalance);
  check.equal('nothing is applied yet', (await m.get('/bills')).bills, []);

  j.step('steps 6-7: apply the bills and the balance; spends stay off');
  const bills = found.bills.slice(0, 2);
  const body = { bills, balancePaise: found.closingBalance.amountPaise, spends: [] };
  const applied = await m.call('POST', `/statements/${preview.statementId}/apply`, 200, body);
  check.equal('what was applied', applied, {
    salary: false,
    bills: bills.length,
    balance: true,
    spends: 0,
  });
  check.equal(
    'the bills say where they came from',
    (await m.get('/bills')).bills.map((b) => b.source),
    bills.map(() => 'statement'),
  );
  check.equal(
    'the balance is the statement one',
    (await m.get('/tracker/summary')).balancePaise,
    found.closingBalance.amountPaise,
  );
  check.equal('the plan did not change', (await m.get('/plan/current')).planned, before.planned);
  check.equal('past transactions are not kept as entries', (await m.get('/entries')).changes, []);
  await m.refused(
    'POST',
    `/statements/${preview.statementId}/apply`,
    409,
    'statement_already_applied',
    body,
  );

  j.step('step 7: a salary from a statement changes the level now and the plan next month');
  const second = await m.call('POST', '/statements', 200, upload(statement()));
  await m.call('POST', `/statements/${second.statementId}/apply`, 200, {
    salary: { amountPaise: rs(60_000), dayOfMonth: 1 },
    bills: [],
    spends: [],
  });
  check.known(
    'R5',
    'why it was recalculated',
    (await m.get('/assessment')).trigger,
    'statement_salary_applied',
  );
  check.equal('the plan of this cycle', (await m.get('/plan/current')).planned, before.planned);

  j.step("step 8: delete a statement's data");
  await m.call('DELETE', `/statements/${preview.statementId}/data`, 204);
  check.equal('its bills are gone', (await m.get('/bills')).bills, []);
  check.equal(
    'the list says so',
    (await m.get('/statements')).statements.find((s) => s.id === preview.statementId).status,
    'data_deleted',
  );
});
