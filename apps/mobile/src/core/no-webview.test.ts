/** MASVS-PLATFORM-2 (docs/qa/masvs-l1-checklist.md): the app shows no web page inside itself. */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const mobile = resolve(__dirname, '../..');
const sources = readdirSync(join(mobile, 'src'), { recursive: true, encoding: 'utf8' }).filter(
  (file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file),
);

it('asks for no WebView library', () => {
  const { dependencies } = JSON.parse(readFileSync(join(mobile, 'package.json'), 'utf8')) as {
    dependencies: Record<string, string>;
  };
  expect(Object.keys(dependencies).filter((name) => /web-?view/i.test(name))).toEqual([]);
});

// Expo links a WebView module of its own into the native build. Only these two would use it.
it('no source file shows a WebView or is an Expo DOM component', () => {
  expect(sources.length).toBeGreaterThan(100);
  const found = sources.filter((file) =>
    /web-?view|['"]use dom['"]/i.test(readFileSync(join(mobile, 'src', file), 'utf8')),
  );
  expect(found).toEqual([]);
});
