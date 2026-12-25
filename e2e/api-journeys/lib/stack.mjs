/**
 * One journey's own stack: a fresh Postgres, the migrations and the api, from the same images and
 * Compose file as the local stack, under a project name of its own. Time moves by restarting the api
 * with TEST_CLOCK_OFFSET_DAYS, and the scheduled jobs run as Cloud Run runs them (`dist/jobs.js`).
 */
import { execFile } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { addDays, daysBetween, istDate } from './dates.mjs';

const run = promisify(execFile);
const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const DAY_MS = 24 * 60 * 60 * 1000;

/** Numbers no Indian phone has been given a code for: the stack's test adapter sends no SMS. */
export const NUMBERS = Array.from(
  { length: 20 },
  (_, i) => `+9190000001${String(i + 1).padStart(2, '0')}`,
);
export const CODE = '246810';

export class Stack {
  offset = 0;

  constructor(name, port) {
    this.project = `paisaroll-${name}`;
    this.port = port;
    this.url = `http://127.0.0.1:${port}`;
  }

  async compose(...args) {
    const files = ['../../../infra/docker/compose.yml', '../compose.yml'].flatMap((f) => [
      '-f',
      at(f),
    ]);
    const { stdout } = await run('docker', ['compose', '-p', this.project, ...files, ...args], {
      maxBuffer: 64 * 1024 * 1024,
      env: {
        ...process.env,
        JOURNEY_PORT: String(this.port),
        JOURNEY_NUMBERS: NUMBERS.join(','),
        TEST_CLOCK_OFFSET_DAYS: String(this.offset),
      },
    });
    return stdout;
  }

  /** The stack's time and IST date. */
  now = () => Date.now() + this.offset * DAY_MS;
  today = () => istDate(this.now());

  async start(services) {
    await this.compose('up', '-d', '--wait', 'postgres', ...services);
    await this.compose('run', '--rm', '--no-deps', 'migrate');
    await this.startApi();
  }

  async startApi() {
    await this.compose('up', '-d', '--no-deps', 'api');
    const deadline = Date.now() + 60_000;
    for (;;) {
      const ok = await fetch(`${this.url}/health`).then(
        (r) => r.ok,
        () => false,
      );
      if (ok) return;
      if (Date.now() > deadline) throw new Error(await this.compose('logs', '--tail', '20', 'api'));
      await sleep(100);
    }
  }

  /** Moves the api and the jobs to `day`. Time only goes forward. */
  async moveTo(day) {
    const days = daysBetween(this.today(), day);
    if (days < 0) throw new Error(`${day} is before ${this.today()}`);
    if (days === 0) return;
    this.offset += days;
    await this.startApi();
    if (this.today() !== day) throw new Error('IST midnight passed during the run: run it again');
  }

  tomorrow = () => this.moveTo(addDays(this.today(), 1));

  /** Runs scheduled jobs in order, at the stack's time. A job that fails fails the journey. */
  async jobs(...names) {
    for (const name of names) {
      await this.compose('run', '--rm', '--no-deps', 'jobs', 'dist/jobs.js', name);
    }
  }

  stop = () => this.compose('--profile', 'jobs', 'down', '-v', '--remove-orphans');
}
