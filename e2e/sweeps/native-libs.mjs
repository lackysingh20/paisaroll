/**
 * Reports the native libraries a build resolved, and the known vulnerabilities in them (MASVS-CODE-3;
 * docs/qa/masvs-l1-checklist.md, gap 10). The lockfile scans in security.yml can't see these: Gradle
 * and CocoaPods choose them during a native build. For the nightlies, right after it:
 *
 *   ./gradlew -q :app:dependencies --configuration releaseRuntimeClasspath > gradle.txt
 *   node e2e/sweeps/native-libs.mjs --gradle gradle.txt
 *   node e2e/sweeps/native-libs.mjs --pods apps/mobile/ios/Podfile.lock
 *
 * It asks osv.dev, sending library names and versions and nothing else. Reporting only: a finding
 * doesn't fail it. It exits 1 when it couldn't look (no libraries read, or no answer), so an empty
 * report never passes for a clean one.
 *
 * Limits: OSV has no CocoaPods data, so a pod is looked up by its source repository on GitHub, where
 * OSV lists Swift packages; one with another source is reported as not checked. Pods and Gradle
 * projects that come from node_modules are npm packages, which the lockfile scan covers. C and C++
 * code compiled into a library (Hermes, SQLCipher's SQLite) isn't seen by either.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const OSV = 'https://api.osv.dev/v1';
const PODSPECS = 'https://cdn.cocoapods.org/Specs';

/** `{ found, failed }`: the libraries in `gradle dependencies` output, as `group:name` and version. */
export function gradleLibraries(text) {
  const found = new Map();
  const failed = new Set();
  for (const line of text.split('\n')) {
    const dep = /^[|\s]*[+\\]--- (.+)$/.exec(line)?.[1];
    if (!dep || dep.startsWith('project ')) continue;
    const plain = dep.replace(/( \((?:\*|c|n)\)| FAILED)+$/, '');
    const [asked, chosen] = plain.split(' -> ');
    const [group, name, version] = asked.split(':');
    // `-> 1.2` is another version of the same library, `-> group:name:1.2` another library.
    const other = chosen?.split(':') ?? [];
    if (chosen?.startsWith('project ')) continue;
    const id = other.length === 3 ? `${other[0]}:${other[1]}` : `${group}:${name}`;
    const picked = other.length === 3 ? other[2] : (chosen ?? version);
    if (/ FAILED$/.test(dep) || !picked) failed.add(id);
    else found.set(`${id}@${picked}`, { name: id, version: picked });
  }
  return { found: [...found.values()], failed: [...failed].sort() };
}

/** `{ trunk, local }` from a Podfile.lock: pods from the public index, and those from a folder. */
export function pods(text) {
  const section = (name) => text.split(new RegExp(`^${name}:$`, 'm'))[1]?.split(/^\S/m)[0] ?? '';
  const versions = new Map(
    [...section('PODS').matchAll(/^ {2}- "?([^\s"/]+)(?:\/[^\s"]+)? \(([^)]+)\)/gm)].map((m) => [
      m[1],
      m[2],
    ]),
  );
  const outside = new Set(
    [...section('EXTERNAL SOURCES').matchAll(/^ {2}"?([^\s":/]+)[^:]*:$/gm)].map((m) => m[1]),
  );
  const all = [...versions].map(([name, version]) => ({ name, version }));
  return {
    trunk: all.filter((p) => !outside.has(p.name)),
    local: all.filter((p) => outside.has(p.name)),
  };
}

/** Where the public index keeps a pod's spec: three folders named by its name's MD5. */
export function podspecPath({ name, version }) {
  const [a, b, c] = createHash('md5').update(name).digest('hex');
  return `${a}/${b}/${c}/${name}/${version}/${name}.podspec.json`;
}

/** OSV's name for a pod's repository, `github.com/owner/repo`, or null for another source. */
export function swiftName(podspec) {
  const m = /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(podspec.source?.git ?? '');
  return m ? `github.com/${m[1]}/${m[2]}` : null;
}

async function json(get, url, body) {
  const res = await get(url, {
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}

/** Each library with the ids OSV has for it. */
export async function lookUp(libraries, ecosystem, get = fetch) {
  const out = [];
  for (let i = 0; i < libraries.length; i += 500) {
    const part = libraries.slice(i, i + 500);
    const { results } = await json(get, `${OSV}/querybatch`, {
      queries: part.map((l) => ({
        package: { ecosystem, name: l.osvName ?? l.name },
        version: l.version,
      })),
    });
    if (results?.length !== part.length) throw new Error('OSV answered for another list');
    part.forEach((l, n) => out.push({ ...l, vulns: (results[n].vulns ?? []).map((v) => v.id) }));
  }
  return out;
}

/** The report as Markdown, for a job summary. */
export async function report(platform, { checked, notChecked, fromNpm = 0 }, get = fetch) {
  const bad = checked.filter((l) => l.vulns.length > 0);
  const lines = [
    `### Native libraries: ${platform}`,
    '',
    `${checked.length} looked up, ${bad.length} with known vulnerabilities, ${notChecked.length} not checked` +
      (fromNpm ? `, ${fromNpm} from node_modules (covered by the lockfile scan).` : '.'),
  ];
  if (bad.length) {
    lines.push('', '| Library | Version | Advisory | Severity | What |', '|---|---|---|---|---|');
    for (const l of bad) {
      for (const id of l.vulns) {
        const v = await json(get, `${OSV}/vulns/${id}`);
        const what = (v.summary ?? '').replace(/[|\n]/g, ' ');
        lines.push(
          `| ${l.name} | ${l.version} | [${id}](https://osv.dev/${id}) | ${v.database_specific?.severity ?? 'not given'} | ${what} |`,
        );
      }
    }
  }
  if (notChecked.length) lines.push('', `Not checked: ${notChecked.join(', ')}.`);
  return lines.join('\n');
}

export async function scanGradle(text, get = fetch) {
  const { found, failed } = gradleLibraries(text);
  if (found.length === 0) throw new Error('no libraries in that Gradle output');
  return { checked: await lookUp(found, 'Maven', get), notChecked: failed };
}

export async function scanPods(text, get = fetch) {
  const { trunk, local } = pods(text);
  if (trunk.length + local.length === 0) throw new Error('no pods in that Podfile.lock');
  const known = [];
  const notChecked = [];
  for (const p of trunk) {
    // One pod without a spec or a GitHub source mustn't hide the rest, so it is named instead.
    const osvName = await json(get, `${PODSPECS}/${podspecPath(p)}`).then(swiftName, () => null);
    if (osvName) known.push({ ...p, osvName });
    else notChecked.push(`${p.name} ${p.version}`);
  }
  if (trunk.length > 0 && known.length === 0) throw new Error('no pod’s spec could be read');
  return { checked: await lookUp(known, 'SwiftURL', get), notChecked, fromNpm: local.length };
}

if (import.meta.filename === process.argv[1]) {
  const [kind, file] = process.argv.slice(2);
  const scan = { '--gradle': [scanGradle, 'Android'], '--pods': [scanPods, 'iOS'] }[kind];
  if (!scan || !file) {
    console.error(
      'Usage: node e2e/sweeps/native-libs.mjs --gradle <output> | --pods <Podfile.lock>',
    );
    process.exit(2);
  }
  try {
    console.log(await report(scan[1], await scan[0](readFileSync(file, 'utf8'))));
  } catch (err) {
    console.error(`native-libs: could not scan: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }
}
