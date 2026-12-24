// Proves on the built bundles, not the source, that the production logger writes none of the fields
// it hides (observability.md §2.3). Each bundle is cut just before its entry file starts the service;
// a probe then logs marked values with that bundle's own logger. Part of `pnpm build`.
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));

const probe = `
const log = createLogger({ level: 'trace', service: 'probe', env: 'prod' });
const fields = SECRET_FIELDS;
const plant = (place) => Object.fromEntries(fields.map((f) => [f, 'leak~' + place + '~' + f]));
const { code: _outcome, ...top } = plant('top');
log.info(top, 'top level');
log.info({ body: plant('nested') }, 'one level down');
log.info({ req: { headers: { authorization: 'leak~header', cookie: 'leak~header' } } }, 'headers');
log.info({ amountPaise: 'leak~paise', a: { b: [{ salaryPaise: 'leak~paise' }] } }, 'money');
log.error(errorFields(new Error('leak~message', { cause: new Error('leak~cause') })), 'an error');
log.info({ code: 'probe_done', count: fields.length }, 'kept');
`;

let failed = false;
for (const name of ['server', 'admin', 'worker', 'jobs']) {
  const bundle = readFileSync(`${dist}${name}.js`, 'utf8');
  const entry = bundle.indexOf(`// src/entrypoints/${name}.ts`);
  const problems = [];
  // The api has no Sentry client. When one lands, check what its beforeSend lets through here too.
  if (/@sentry\/|beforeSend/.test(bundle)) problems.push('has a Sentry client nothing here checks');
  const file = `${dist}.probe-${name}.mjs`;
  writeFileSync(file, bundle.slice(0, entry) + probe);
  try {
    const out = execFileSync(process.execPath, [file], { encoding: 'utf8' });
    // Six lines, the last with the outcome code: a silent logger must not pass.
    if (out.trim().split('\n').length !== 6 || !out.includes('"code":"probe_done"')) {
      problems.push(`the probe didn't log what it should: ${out}`);
    }
    const leaks = [...new Set(out.match(/leak~[\w~]+/g))];
    if (leaks.length > 0) problems.push(`writes ${leaks.join(', ')}`);
  } finally {
    rmSync(file);
  }
  failed ||= problems.length > 0;
  console.warn(`bundle-logs: ${name}: ${problems.join('; ') || 'no hidden field is written'}`);
}
process.exitCode = failed ? 1 : 0;
