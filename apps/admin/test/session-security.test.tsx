import { screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build, type Rollup } from 'vite';
import { describe, expect, it, vi } from 'vitest';
import { api, unwrap } from '../src/api/client';
import { renderApp } from './support';

/** The console's sign-in is IAP's cookie; it has no token of its own (auth-sessions §8). */
describe('the IAP session', () => {
  it('marks every call as AJAX, so IAP answers an expired session with 401, not a redirect', async () => {
    const seen: Request[] = [];
    vi.stubGlobal('fetch', async (request: Request) => {
      seen.push(request);
      return Response.json({});
    });
    await unwrap(api.GET('/admin/me'));
    await unwrap(
      api.POST('/admin/users/{id}/otp/unlock', {
        params: { path: { id: 'u1' } },
        body: { reason: 'Support request: locked out' },
      }),
    );
    expect(seen.map((r) => r.headers.get('x-requested-with'))).toEqual([
      'XMLHttpRequest',
      'XMLHttpRequest',
    ]);
  });

  it("asks for a reload on IAP's own 401, which has no error code of ours", async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response('Invalid IAP credentials: empty token', {
          status: 401,
          headers: { 'content-type': 'text/html' },
        }),
    );
    renderApp('/users');
    expect(await screen.findByText(/sign-in has expired/)).toBeDefined();
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});

/** security.md §8, "Admin web headers". nginx serves them; nothing else checks the file. */
describe("admin-web's security headers", () => {
  const repo = resolve(import.meta.dirname, '../../..');
  const conf = readFileSync(resolve(repo, 'infra/docker/admin-web/nginx.conf'), 'utf8');
  const [server, ...locations] = conf.split(/^\s*location /m) as [string, ...string[]];
  const headers: Record<string, string> = Object.fromEntries(
    [...server.matchAll(/^\s*add_header (\S+) "([^"]*)" always;$/gm)].map((m) => [m[1]!, m[2]!]),
  );

  it('are HSTS, nosniff, no referrer and a strict Content-Security-Policy', () => {
    expect(headers).toMatchObject({
      'Strict-Transport-Security': expect.stringMatching(/^max-age=31536000\b/),
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    const csp = Object.fromEntries(
      headers['Content-Security-Policy']!.split(';').map((d) => {
        const [name, ...values] = d.trim().split(/\s+/);
        return [name, values.join(' ')];
      }),
    );
    expect(csp).toEqual({
      'default-src': "'self'",
      'img-src': "'self' data:",
      'object-src': "'none'",
      'base-uri': "'none'",
      'form-action': "'self'",
      'frame-ancestors': "'none'",
    });
  });

  it('reach every path: a location with its own add_header would drop them all', () => {
    expect(locations.length).toBeGreaterThan(0);
    for (const location of locations) expect(location).not.toContain('add_header');
  });

  it('fit the page: no inline script or style, which the policy would block', () => {
    const html = readFileSync(resolve(repo, 'apps/admin/index.html'), 'utf8');
    expect(html).not.toMatch(/<style|\sstyle=|\son\w+=/);
    for (const [, attrs] of html.matchAll(/<script([^>]*)>/g)) expect(attrs).toContain('src=');
  });

  it('fit the page as built: Vite adds no inline script, style or outside address', async () => {
    const built = (await build({
      root: resolve(repo, 'apps/admin'),
      logLevel: 'silent',
      build: { write: false },
    })) as Rollup.RollupOutput;
    const page = built.output.find((f) => f.fileName === 'index.html') as Rollup.OutputAsset;
    const html = String(page.source);
    expect(html).not.toMatch(/<style|\sstyle=|\son\w+=/);
    const scripts = [...html.matchAll(/<script([^>]*)>([^<]*)<\/script>/g)];
    expect(scripts.length).toBeGreaterThan(0);
    for (const [, attrs, code] of scripts) {
      expect(attrs).toMatch(/src="\/assets\//);
      expect(code).toBe('');
    }
    for (const [, url] of html.matchAll(/(?:src|href)="([^"]*)"/g)) expect(url).toMatch(/^\/[^/]/);
    // The policy blocks eval too, so a bundle that needs it would break only in production.
    for (const file of built.output) {
      if (file.type === 'chunk') expect(file.code).not.toMatch(/\beval\(|new Function\(/);
    }
  }, 60_000);
});
