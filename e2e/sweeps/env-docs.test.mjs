import assert from 'node:assert/strict';
import test from 'node:test';

import { documented, problems, reads } from './env-docs.mjs';

const names = (path, source) => [...reads(path, source)].sort();
const doc = (...rows) =>
  ['| Variable | Services | Meaning | Default |', '|---|---|---|---|', ...rows].join('\n');

test('finds process.env and env reads in JavaScript and TypeScript', () => {
  assert.deepEqual(
    names(
      'a.ts',
      "const a = process.env.API_URL ?? 'x';\nPort.parse(env.PORT);\nenv['LOG_DIR'];\n" +
        'const { REGION, ZONE = 1, HOST: host } = process.env;',
    ),
    ['API_URL', 'HOST', 'LOG_DIR', 'PORT', 'REGION', 'ZONE'],
  );
});

test('finds the keys of a schema that parses the environment', () => {
  const source = `
    const Env = z.object({
      APP_ENV: AppEnv,
      /** NOT_A_KEY: only a comment */
      DB_HOST: z.string().min(1),
    });
    parse(z.object({ FIRST_ADMIN_EMAIL: z.email() }), env);
    export function read(env: NodeJS.ProcessEnv = process.env) {}`;
  assert.deepEqual(names('env.ts', source), ['APP_ENV', 'DB_HOST', 'FIRST_ADMIN_EMAIL']);
});

test('leaves constants alone in a file that takes no environment', () => {
  assert.deepEqual(names('a.ts', 'const x = { MAX_SIZE: 1 };\n// process.env.OLD_NAME\n'), []);
});

test('finds Python reads, also through a helper', () => {
  const source = `
import os


def _int(name: str, default: int) -> int:
    return int(os.environ.get(name, default))


PAGES = _int("PARSER_MAX_PAGES", 50)  # os.environ.get("OLD_NAME")
A = os.environ["A_PATH"]
B = os.getenv("B_PATH")
C = os.environ.get("C_PATH")
D = other("NOT_READ")
`;
  assert.deepEqual(names('config.py', source), ['A_PATH', 'B_PATH', 'C_PATH', 'PARSER_MAX_PAGES']);
});

test('reads the first cell of "Variable" tables only', () => {
  const md = `${doc('| `DB_HOST`, `DB_PORT` | api | Where the database is | None |')}

| Secret | Meaning |
|---|---|
| \`OTHER\` | x |
`;
  assert.deepEqual(
    documented(md).map((d) => d.name),
    ['DB_HOST', 'DB_PORT'],
  );
});

test('passes when the code and the doc name the same variables', () => {
  const read = new Map([['PORT', ['a.ts']]]);
  assert.deepEqual(problems(read, doc('| `PORT` | api | The port | `8080` |')), []);
});

test('fails a variable the doc lacks and one the code no longer reads', () => {
  const read = new Map([['PORT', ['a.ts', 'b.ts']]]);
  assert.deepEqual(problems(read, doc('| `OLD` | api | Gone | None |')), [
    'PORT: read in a.ts, b.ts, not documented',
    'OLD: documented on line 3, read by nothing',
  ]);
});

test('fails an empty meaning or default, and a second row for the same name', () => {
  const read = new Map([['PORT', ['a.ts']]]);
  assert.deepEqual(problems(read, doc('| `PORT` | api | | |', '| `PORT` | api | Port | 1 |')), [
    'PORT: no meaning on line 3',
    'PORT: no default on line 3',
    'PORT: documented twice, on lines 3 and 4',
  ]);
});

test('fails a table without a Meaning or a Default column', () => {
  const read = new Map([['PORT', ['a.ts']]]);
  assert.deepEqual(problems(read, '| Variable | Value |\n|---|---|\n| `PORT` | 8080 |'), [
    'PORT: no meaning on line 3',
    'PORT: no default on line 3',
  ]);
});
