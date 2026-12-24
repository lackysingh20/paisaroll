/** MASVS-PLATFORM-2 (docs/qa/masvs-l1-checklist.md): the app shows no web page inside itself. */

// The app has no Node types; these are the two functions the test reads files with.
declare function require(id: 'node:fs'): {
  readdirSync(path: string, options: { recursive: true }): string[];
  readFileSync(path: string, encoding: 'utf8'): string;
};
declare const __dirname: string;

const { readdirSync, readFileSync } = require('node:fs');
const mobile = `${__dirname}/../..`;
const sources = readdirSync(`${mobile}/src`, { recursive: true }).filter(
  (file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file),
);

it('asks for no WebView library', () => {
  const { dependencies } = JSON.parse(readFileSync(`${mobile}/package.json`, 'utf8')) as {
    dependencies: Record<string, string>;
  };
  expect(Object.keys(dependencies).filter((name) => /web-?view/i.test(name))).toEqual([]);
});

// Expo links a WebView module of its own into the native build. Only these two would use it.
it('no source file shows a WebView or is an Expo DOM component', () => {
  expect(sources.length).toBeGreaterThan(100);
  const found = sources.filter((file) =>
    /web-?view|['"]use dom['"]/i.test(readFileSync(`${mobile}/src/${file}`, 'utf8')),
  );
  expect(found).toEqual([]);
});
