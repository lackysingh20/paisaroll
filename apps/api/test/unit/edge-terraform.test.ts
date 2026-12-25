import { appRoutes } from '@paisaroll/contracts';
import type { RouteConfig } from '@hono/zod-openapi';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Threat-model controls that live only in Terraform (auth-sessions.md §11 T1, T10, T14; security.md
 * §8.1 A7), read from both environments' files.
 */
const tfFile = (path: string) =>
  readFileSync(
    fileURLToPath(new URL(`../../../../infra/terraform/${path}`, import.meta.url)),
    'utf8',
  );

describe.each(['staging', 'prod'] as const)('%s', (env) => {
  const tf = tfFile(`envs/${env}/main.tf`);
  const block = (name: string) =>
    tf.match(new RegExp(`module "${name}" \\{\\n([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
  /** An argument of a module block; Terraform pads names to line up the equals signs. */
  const arg = (name: string, key: string) =>
    block(name).match(new RegExp(`^ {2}${key}\\s+= (.*?)(?: #.*)?$`, 'm'))?.[1];

  it.each([
    ['api', 'LOAD_BALANCER'],
    ['admin_api', 'LOAD_BALANCER'],
    ['admin_web', 'LOAD_BALANCER'],
    ['worker', 'ONLY'],
    ['statement_parser', 'ONLY'],
  ])('%s takes no traffic straight from the internet', (service, from) => {
    expect(arg(service, 'ingress')).toBe(`"INGRESS_TRAFFIC_INTERNAL_${from}"`);
  });

  it('only the public api skips the Cloud Run invoker check', () => {
    const open = [...tf.matchAll(/^module "(\w+)" \{\n([\s\S]*?)\n\}/gm)]
      .filter(([, , body]) => /invoker_iam_disabled\s+= true/.test(body!))
      .map(([, name]) => name);
    expect(open).toEqual(['api']);
  });

  it('IAP is in front of both halves of the console (T10)', () => {
    for (const backend of ['admin-web', 'admin-api']) {
      expect(block('lb'), backend).toMatch(new RegExp(`"${backend}"\\s*= \\{[^}]*iap = true`));
    }
    // The console's host never falls through to the public api.
    expect(block('lb')).toMatch(/hosts\.admin\)\s*= \{ default_backend = "admin-web"/);
  });

  it.each(['jwt-signing-key', 'otp-hmac-key'])('only the api can read %s (T14)', (secret) => {
    const line = tf.match(new RegExp(`"${secret}"\\s*= \\{.*`))?.[0];
    expect(line).toMatch(/accessors = \[local\.sa\["run-api"\]\] \}/);
  });

  it('only the scheduler may run the scheduled jobs, the purges included (A7)', () => {
    expect(arg('jobs', 'invoker_members')).toBe('[local.sa["scheduler-invoker"]]');
  });
});

it('the edge gives every public route that sends or checks a code the tighter per-IP limit (T1)', () => {
  const variables = tfFile('modules/lb-armor/variables.tf');
  const list = variables.match(/"sensitive_path_prefixes" \{[\s\S]*?default\s+= \[(.*)\]/)?.[1];
  const prefixes = [...(list ?? '').matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
  const codeRoutes = (appRoutes as readonly RouteConfig[])
    .filter((r) => !r.security?.length && /otp|delete/.test(r.path))
    .map((r) => r.path);
  expect(codeRoutes).toHaveLength(4);
  expect(codeRoutes.filter((path) => !prefixes.some((p) => path.startsWith(p)))).toEqual([]);
});

it('plain HTTP is only ever sent on to HTTPS, so no page of ours loads or posts over it', () => {
  const lb = tfFile('modules/lb-armor/main.tf');
  const block = (type: string, name: string) =>
    new RegExp(`resource "${type}" "${name}" \\{[\\s\\S]*?\\n\\}`).exec(lb)?.[0] ?? '';
  expect(block('google_compute_global_forwarding_rule', 'http')).toMatch(
    /port_range\s*= "80"\s*target\s*= google_compute_target_http_proxy\.redirect\.id/,
  );
  expect(block('google_compute_target_http_proxy', 'redirect')).toContain(
    'url_map = google_compute_url_map.http_redirect.id',
  );
  expect(block('google_compute_url_map', 'http_redirect')).toMatch(/https_redirect\s*= true/);
  // Nothing else listens in the clear.
  expect(lb.match(/resource "google_compute_target_http_proxy"/g)).toHaveLength(1);
});
