import { DrizzleQueryError } from 'drizzle-orm/errors';
import { describe, expect, it } from 'vitest';
import { JOB_NAMES, type JobHandler, type JobName } from '../../src/jobs/registry';
import { runJob } from '../../src/jobs/run';

const handlers = (handler: JobHandler) =>
  Object.fromEntries(JOB_NAMES.map((name) => [name, handler])) as Record<JobName, JobHandler>;

function capture() {
  const lines: string[] = [];
  return { lines, write: (line: string) => lines.push(line) };
}

describe('runJob', () => {
  it('logs a failed job without its message, query or values, and returns 1', async () => {
    // Node's own print of an uncaught error carries the message, where Drizzle puts every value.
    const params = ['+919876543210', 'asha@example.in', 'Asha Rao', '198.51.100.23'];
    const cause = Object.assign(new Error('duplicate key value violates unique constraint'), {
      code: '23505',
      detail: 'Key (phone)=(+919876543210) already exists.',
    });
    const { lines, write } = capture();

    const code = await runJob(
      'privacy-requests',
      handlers(async () => {
        throw new DrizzleQueryError(
          'insert into "users" ("phone", "email", "name", "ip") values ($1, $2, $3, $4)',
          params,
          cause,
        );
      }),
      write,
    );

    expect(code).toBe(1);
    expect(lines).toHaveLength(1);
    for (const value of [...params, '9876543210', 'Failed query', 'insert into', 'Key (phone)']) {
      expect(lines[0]).not.toContain(value);
    }
    expect(JSON.parse(lines[0]!)).toMatchObject({
      severity: 'ERROR',
      code: 'job_failed',
      job: 'privacy-requests',
      err_cause_code: '23505',
    });
  });

  it('returns 0 and writes nothing when the job finishes', async () => {
    const { lines, write } = capture();
    expect(
      await runJob(
        'coins',
        handlers(async () => {}),
        write,
      ),
    ).toBe(0);
    expect(lines).toEqual([]);
  });

  it('refuses an unknown job with 2 and runs nothing', async () => {
    const { lines, write } = capture();
    let ran = false;
    const code = await runJob(
      'no-such-job',
      handlers(async () => {
        ran = true;
      }),
      write,
    );
    expect(code).toBe(2);
    expect(ran).toBe(false);
    expect(JSON.parse(lines[0]!)).toMatchObject({ message: 'unknown job', job: 'no-such-job' });
  });
});
