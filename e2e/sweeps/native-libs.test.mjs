import assert from 'node:assert/strict';
import test from 'node:test';

import {
  gradleLibraries,
  lookUp,
  pods,
  podspecPath,
  report,
  scanGradle,
  scanPods,
  swiftName,
} from './native-libs.mjs';

// The first lines are as Gradle printed them for a real project; the last four are forms an Android
// build adds.
const GRADLE = `
------------------------------------------------------------
Root project 'x'
------------------------------------------------------------

runtimeClasspath - Runtime classpath of source set 'main'.
+--- com.squareup.okhttp3:okhttp:3.12.0
|    \\--- com.squareup.okio:okio:1.15.0 -> 1.17.0
+--- com.squareup.okio:okio:1.17.0
+--- com.fasterxml.jackson.core:jackson-databind FAILED
+--- com.google.guava:guava:28.0-jre
|    \\--- com.google.guava:failureaccess:1.0.1 FAILED
+--- project :expo-sqlite
|    \\--- org.old:thing:1.0 -> org.new:thing:2.0 (*)
+--- androidx.core:core:{strictly 1.13.1} -> 1.13.1 (c)
\\--- com.facebook.react:react-android -> 0.86.0

(*) - Indicates repeated occurrences of a transitive dependency subtree.
`;
const LOCK = `PODS:
  - EXConstants (18.0.0):
    - ExpoModulesCore
  - GoogleUtilities/Environment (8.0.2):
    - PromisesObjC (>= 1.9.2, < 3.0)
  - PromisesObjC (2.4.0)
  - "React-Core/Default (0.86.0)":
    - glog
  - "Sentry/HybridSDK (8.55.0)"

DEPENDENCIES:
  - EXConstants (from \`../node_modules/expo-constants/ios\`)

SPEC REPOS:
  trunk:
    - GoogleUtilities

EXTERNAL SOURCES:
  EXConstants:
    :path: "../node_modules/expo-constants/ios"
  React-Core:
    :path: "../node_modules/react-native/"

SPEC CHECKSUMS:
  EXConstants: abc
`;
/** Answers by URL, and keeps what was sent. */
function server(routes) {
  const sent = [];
  const get = async (url, init = {}) => {
    sent.push({ url, body: init.body ? JSON.parse(init.body) : null });
    const hit = Object.entries(routes).find(([part]) => url.includes(part));
    if (!hit) return new Response('', { status: 404 });
    const answer = typeof hit[1] === 'function' ? hit[1](JSON.parse(init.body)) : hit[1];
    return Response.json(answer);
  };
  return { get, sent };
}
const clean = (body) => ({ results: body.queries.map(() => ({})) });

test('Gradle: the version that won, substitutions, and what it could not resolve', () => {
  const { found, failed } = gradleLibraries(GRADLE);
  assert.deepEqual(
    found.map((l) => `${l.name} ${l.version}`),
    [
      'com.squareup.okhttp3:okhttp 3.12.0',
      'com.squareup.okio:okio 1.17.0',
      'com.google.guava:guava 28.0-jre',
      'org.new:thing 2.0',
      'androidx.core:core 1.13.1',
      'com.facebook.react:react-android 0.86.0',
    ],
  );
  assert.deepEqual(failed, [
    'com.fasterxml.jackson.core:jackson-databind',
    'com.google.guava:failureaccess',
  ]);
});

test('Podfile.lock: one entry per pod, apart from those in node_modules', () => {
  const { trunk, local } = pods(LOCK);
  assert.deepEqual(trunk, [
    { name: 'GoogleUtilities', version: '8.0.2' },
    { name: 'PromisesObjC', version: '2.4.0' },
    { name: 'Sentry', version: '8.55.0' },
  ]);
  assert.deepEqual(
    local.map((p) => p.name),
    ['EXConstants', 'React-Core'],
  );
});

test('a pod’s spec and its repository', () => {
  assert.equal(
    podspecPath({ name: 'GoogleUtilities', version: '8.0.2' }),
    '0/8/4/GoogleUtilities/8.0.2/GoogleUtilities.podspec.json',
  );
  const from = (git) => swiftName({ source: { git } });
  assert.equal(
    from('https://github.com/google/GoogleUtilities.git'),
    'github.com/google/GoogleUtilities',
  );
  assert.equal(from('git@github.com:a/b.git'), 'github.com/a/b');
  assert.equal(from('https://gitlab.com/a/b.git'), null);
  assert.equal(swiftName({ source: { http: 'https://x.example/lib.zip' } }), null);
});

test('a finding is reported with its advisory, and nothing but names and versions is sent', async () => {
  const { get, sent } = server({
    querybatch: (b) => ({
      results: b.queries.map((q) =>
        q.package.name.endsWith(':okio') ? { vulns: [{ id: 'GHSA-1' }] } : {},
      ),
    }),
    'vulns/GHSA-1': { summary: 'Bad | sum', database_specific: { severity: 'MODERATE' } },
  });
  const text = await report('Android', await scanGradle(GRADLE, get), get);
  assert.match(text, /6 looked up, 1 with known vulnerabilities, 2 not checked/);
  assert.match(
    text,
    /\| com\.squareup\.okio:okio \| 1\.17\.0 \| \[GHSA-1\]\(.*\) \| MODERATE \| Bad {3}sum \|/,
  );
  assert.match(text, /Not checked: com\.fasterxml\.jackson\.core:jackson-databind/);
  assert.deepEqual(sent[0].body.queries[0], {
    package: { ecosystem: 'Maven', name: 'com.squareup.okhttp3:okhttp' },
    version: '3.12.0',
  });
});

test('iOS: pods are looked up by repository; one without a spec is named, not dropped', async () => {
  const { get, sent } = server({
    'GoogleUtilities.podspec.json': {
      source: { git: 'https://github.com/google/GoogleUtilities.git' },
    },
    'Sentry.podspec.json': { source: { git: 'https://github.com/getsentry/sentry-cocoa.git' } },
    querybatch: clean,
  });
  const text = await report('iOS', await scanPods(LOCK, get), get);
  assert.match(
    text,
    /2 looked up, 0 with known vulnerabilities, 1 not checked, 2 from node_modules/,
  );
  assert.match(text, /Not checked: PromisesObjC 2\.4\.0/);
  assert.deepEqual(
    sent.at(-1).body.queries.map((q) => [q.package.ecosystem, q.package.name]),
    [
      ['SwiftURL', 'github.com/google/GoogleUtilities'],
      ['SwiftURL', 'github.com/getsentry/sentry-cocoa'],
    ],
  );
});

test('not being able to look is an error, never a clean report', async () => {
  await assert.rejects(scanGradle('BUILD FAILED', server({}).get), /no libraries/);
  await assert.rejects(scanPods('', server({}).get), /no pods/);
  await assert.rejects(scanPods(LOCK, server({ querybatch: clean }).get), /no pod’s spec/);
  await assert.rejects(scanGradle(GRADLE, server({}).get), /answered 404/);
  const short = server({ querybatch: { results: [] } });
  await assert.rejects(lookUp([{ name: 'a:b', version: '1' }], 'Maven', short.get), /another list/);
});
