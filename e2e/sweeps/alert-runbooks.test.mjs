import assert from 'node:assert/strict';
import test from 'node:test';

import { alerts, named, problems, repoProblems } from './alert-runbooks.mjs';

const RUNBOOK = 'docs/engineering/runbooks/a.md';
const policy = (
  name,
  title,
  content,
  extra = '',
) => `resource "google_monitoring_alert_policy" "${name}" {
${extra}  display_name = "${title}"

  documentation {
    content   = "${content}"
    mime_type = "text/markdown"
  }
}
`;
const uptime = policy('uptime', 'Uptime failing: ${each.key}', `See ${RUNBOOK}#1-uptime.`);
const good = { [RUNBOOK]: '# A\n\n## 1. Uptime\n\n**Alert:** `Uptime failing: api health`\n' };

test('an alert whose runbook section names it back is fine', () => {
  assert.deepEqual(problems({ 'm.tf': uptime }, good), []);
});

test('an alert with no link, no section, or a missing section or file', () => {
  const of = (content) =>
    problems({ 'm.tf': policy('uptime', 'Uptime failing: x', content) }, good);
  assert.match(of('Error budget is burning.')[0], /links to no runbook/);
  assert.match(of(`See ${RUNBOOK}.`)[0], /without a #section/);
  assert.match(of(`See ${RUNBOOK}#9-gone.`)[0], /no such section/);
  assert.match(of('See docs/engineering/runbooks/b.md#1-uptime.')[0], /is not a runbook/);
});

test('an alert with no documentation at all', () => {
  const bare =
    'resource "google_monitoring_alert_policy" "cpu" {\n  display_name = "CPU high"\n}\n';
  assert.match(problems({ 'm.tf': bare }, good).join('\n'), /cpu: links to no runbook/);
});

test('a section that doesn’t name the alert that links to it', () => {
  const docs = { [RUNBOOK]: '# A\n\n## 1. Uptime\n\nCall someone.\n' };
  assert.match(problems({ 'm.tf': uptime }, docs)[0], /doesn't name it/);
});

test('a runbook that names an alert nobody built, or one that links to another section', () => {
  const ghost = { [RUNBOOK]: `${good[RUNBOOK]}\n## 2. Codes\n\n**Alert:** \`Codes failing\`\n` };
  assert.match(
    problems({ 'm.tf': uptime }, ghost)[0],
    /a\.md:9: no alert is called "Codes failing"/,
  );
  const twice = {
    [RUNBOOK]: `${good[RUNBOOK]}\n## 2. Codes\n\n**Alert:** \`Uptime failing: b\`\n`,
  };
  assert.match(problems({ 'm.tf': uptime }, twice)[0], /which links elsewhere/);
});

test('"Alert wanted" is a gap the runbook owns up to, not a claim', () => {
  assert.deepEqual(named('## 2. Codes\n\n**Alert wanted:** `Codes failing`, needs a metric\n'), []);
});

test('runbook links set beside the policy, and passed in from envs/', () => {
  const own = policy(
    'sql',
    'SQL ${each.key} high',
    'See ${each.value.runbook}.',
    `  for_each = { cpu = { runbook = "${RUNBOOK}#1-uptime" } }\n`,
  );
  assert.deepEqual(alerts({ 'm.tf': own })[0].links, [`${RUNBOOK}#1-uptime`]);
  const passed = policy(
    'jobs',
    'Job failing: ${each.key}',
    'See ${each.value.runbook}.',
    '  for_each = var.job_alerts\n',
  );
  const env = `module "monitoring" {\n  job_alerts = {\n    (a.b["x"].name) = { runbook = "${RUNBOOK}#2-jobs" }\n  }\n}\n`;
  assert.deepEqual(alerts({ 'm.tf': passed, 'env.tf': env })[0].links, [`${RUNBOOK}#2-jobs`]);
});

test('the budget can’t carry a link, so a runbook has to name it', () => {
  const budget = 'resource "google_billing_budget" "this" {\n  display_name = "x monthly"\n}\n';
  assert.match(problems({ 'm.tf': budget }, good).join('\n'), /no runbook section names it/);
  assert.deepEqual(
    problems({ 'm.tf': budget }, { [RUNBOOK]: '## 5. Budget\n\n**Alert:** `Budget`\n' }),
    [],
  );
});

test('this repo: every alert has its runbook section, and every named alert exists', () => {
  const { count, found } = repoProblems();
  assert.ok(count >= 5, `only ${count} alerts found: has the Terraform moved?`);
  assert.deepEqual(found, []);
});
