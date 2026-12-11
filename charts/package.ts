// Packages every application chart in charts/ into a Helm repository (index.yaml + .tgz files).
//
//   bun charts/package.ts [--out dist/charts] [--repo-url <url>] [--offline]
//
// - appVersion is the version the chart's image is tagged with, read the same way the docker-push
//   target does (apps/<app>/.env.docker, package.json or apps/<app>/Cargo.toml), so Renovate bumps reach
//   the chart.
// - The chart version is derived: the published repository (repo-url) is downloaded, and when a
//   chart's content differs from its latest published version, the patch number is increased.
//   The version in Chart.yaml is the minimum, so bump major or minor there by hand.
// - Every published version is kept: old .tgz files are downloaded and the old index is merged.
// - The files of new versions are listed in <out>/../charts-new.txt for `helm push` (OCI).
//
// --offline skips the download and packages every chart at its Chart.yaml version.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { parse as parseToml } from 'smol-toml';

const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
const chartsDir = join(root, 'charts');

const args = process.argv.slice(2);
const flag = (name: string, fallback: string) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const outDir = resolve(root, flag('--out', 'dist/charts'));
const repoUrl = flag('--repo-url', 'https://philiplehmann.github.io/container/charts').replace(/\/$/, '');
const offline = args.includes('--offline');
const newListFile = join(dirname(outDir), 'charts-new.txt');

const run = (cmd: string, cmdArgs: string[]) => {
  console.info('$', cmd, ...cmdArgs);
  const result = spawnSync(cmd, cmdArgs, { stdio: 'inherit', cwd: root });
  if (result.status !== 0) throw new Error(`${cmd} ${cmdArgs.join(' ')} failed`);
};

// --- image versions -------------------------------------------------------------------------------

// Same normalisation as libs/docker/src/autoTagFormat.ts (formatVersion), so appVersion is an existing tag.
const formatVersion = (version: string) =>
  version
    .replace(/^v/, '')
    .replace(/^[~^<>=\s]+/, '')
    .split('-')
    .shift() ?? '';

const readEnvFile = (file: string) =>
  Object.fromEntries(
    readFileSync(file, 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#') && line.includes('='))
      .map((line) => {
        const index = line.indexOf('=');
        return [
          line.slice(0, index).trim(),
          line
            .slice(index + 1)
            .trim()
            .replace(/^["']|["']$/g, ''),
        ];
      }),
  );

type DockerPushOptions = {
  tags: string[];
  versionSource?: 'env' | 'packageJson' | 'cargoToml';
  versionSourceEnv?: string;
  versionSourcePackage?: string;
};

// The app whose docker-push target publishes the chart's image (philiplehmann/<chart>).
const imageVersion = (chart: string) => {
  for (const app of readdirSync(join(root, 'apps'))) {
    const projectFile = join(root, 'apps', app, 'project.json');
    if (!existsSync(projectFile)) continue;
    const project = JSON.parse(readFileSync(projectFile, 'utf8'));
    const options: DockerPushOptions | undefined = project.targets?.['docker-push']?.options;
    if (!options?.tags.some((tag) => tag.startsWith(`philiplehmann/${chart}:`))) continue;

    if (options.versionSource === 'env' && options.versionSourceEnv) {
      const value = readEnvFile(join(root, 'apps', app, '.env.docker'))[options.versionSourceEnv];
      if (!value) throw new Error(`${options.versionSourceEnv} missing in apps/${app}/.env.docker`);
      return formatVersion(value);
    }
    if (options.versionSource === 'packageJson' && options.versionSourcePackage) {
      const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
      const value =
        pkg.dependencies?.[options.versionSourcePackage] ?? pkg.devDependencies?.[options.versionSourcePackage];
      if (!value) throw new Error(`${options.versionSourcePackage} missing in package.json`);
      return formatVersion(value);
    }
    if (options.versionSource === 'cargoToml') {
      const manifest = parseToml(readFileSync(join(root, 'apps', app, 'Cargo.toml'), 'utf8')) as {
        package?: { version?: unknown };
      };
      const value = manifest.package?.version;
      if (typeof value !== 'string') throw new Error(`[package] version missing in apps/${app}/Cargo.toml`);
      return formatVersion(value);
    }
    throw new Error(`unsupported versionSource for apps/${app}`);
  }
  throw new Error(`no app publishes philiplehmann/${chart}`);
};

// --- versions and fingerprints --------------------------------------------------------------------

type Semver = [number, number, number];
const parseSemver = (version: string): Semver => {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) throw new Error(`chart version ${version} is not MAJOR.MINOR.PATCH`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
};
const compareSemver = (a: Semver, b: Semver) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const formatSemver = (v: Semver) => v.join('.');

// The files of a .tgz (ustar, as written by helm), nested .tgz files (dependencies) expanded.
const tarFiles = (gz: Uint8Array, prefix = ''): Map<string, Buffer> => {
  const tar = gunzipSync(gz);
  const files = new Map<string, Buffer>();
  let offset = 0;
  let longName: string | undefined;
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const field = (start: number, length: number) =>
      header
        .subarray(start, start + length)
        .toString('utf8')
        .replace(/\0.*$/s, '');
    const size = Number.parseInt(field(124, 12).trim() || '0', 8);
    const type = field(156, 1);
    const tarPrefix = field(345, 155);
    const name = longName ?? (tarPrefix ? `${tarPrefix}/${field(0, 100)}` : field(0, 100));
    longName = undefined;
    const body = tar.subarray(offset + 512, offset + 512 + size);
    if (type === 'L') longName = body.toString('utf8').replace(/\0.*$/s, '');
    else if (type === '0' || type === '') {
      if (name.endsWith('.tgz')) for (const [k, v] of tarFiles(body, `${prefix}${name}/`)) files.set(k, v);
      else files.set(`${prefix}${name}`, Buffer.from(body));
    }
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
};

// Hash of a packaged chart's content without its own version, so the same content at another
// version (or re-packaged with other timestamps) has the same fingerprint.
const fingerprint = (tgzFile: string, chart: string) => {
  const hash = createHash('sha256');
  const files = tarFiles(readFileSync(tgzFile));
  for (const name of [...files.keys()].sort()) {
    let content = files.get(name) as Buffer;
    if (name === `${chart}/Chart.yaml`) {
      content = Buffer.from(content.toString('utf8').replace(/^version:.*$/m, ''));
    }
    hash.update(name).update('\0').update(content).update('\0');
  }
  return hash.digest('hex');
};

// --- published repository ------------------------------------------------------------------------

type IndexEntry = { name: string; version: string; urls: string[] };
type RepoIndex = { entries?: Record<string, IndexEntry[]> };

const fetchOk = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GET ${url}: ${response.status}`);
  return response;
};

// Downloads the published index and every chart file into outDir. Returns the index (or undefined
// when nothing is published yet).
const downloadPublished = async (): Promise<RepoIndex | undefined> => {
  const response = await fetch(`${repoUrl}/index.yaml`);
  if (response.status === 404) {
    console.info(`no published repository at ${repoUrl}, starting a new one`);
    return undefined;
  }
  if (!response.ok) throw new Error(`GET ${repoUrl}/index.yaml: ${response.status}`);
  const text = await response.text();
  writeFileSync(join(outDir, '..', 'charts-published-index.yaml'), text);
  const index = Bun.YAML.parse(text) as RepoIndex;

  const entries = Object.values(index.entries ?? {}).flat();
  console.info(`downloading ${entries.length} published chart versions`);
  for (const entry of entries) {
    const url = new URL(entry.urls[0] as string, `${repoUrl}/`).toString();
    const file = join(outDir, basename(new URL(url).pathname));
    if (!existsSync(file)) writeFileSync(file, Buffer.from(await (await fetchOk(url)).arrayBuffer()));
  }
  return index;
};

// --- main ----------------------------------------------------------------------------------------

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const published = offline ? undefined : await downloadPublished();

const charts = readdirSync(chartsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(chartsDir, entry.name, 'Chart.yaml')))
  .map((entry) => entry.name)
  .filter((name) => !/^type:\s*library/m.test(readFileSync(join(chartsDir, name, 'Chart.yaml'), 'utf8')));

const scratch = mkdtempSync(join(tmpdir(), 'charts-'));
const created: string[] = [];
// New versions are packaged and indexed apart from the downloaded ones, so the merged index keeps
// the published entries (and their created dates) as they are.
const newDir = join(scratch, 'new');
try {
  for (const chart of charts) {
    const path = join('charts', chart);
    const appVersion = imageVersion(chart);
    const baseVersion = parseSemver(
      /^version:\s*["']?([^"'\s]+)/m.exec(readFileSync(join(chartsDir, chart, 'Chart.yaml'), 'utf8'))?.[1] ?? '',
    );

    run('helm', ['dependency', 'build', '--skip-refresh', path]);
    run('helm', ['lint', '--strict', path]);

    // Package once at the base version to fingerprint the content.
    const candidateDir = join(scratch, chart);
    run('helm', [
      'package',
      path,
      '--app-version',
      appVersion,
      '--version',
      formatSemver(baseVersion),
      '--destination',
      candidateDir,
    ]);
    const candidate = join(candidateDir, `${chart}-${formatSemver(baseVersion)}.tgz`);
    const print = fingerprint(candidate, chart);

    const latest = (published?.entries?.[chart] ?? [])
      .map((entry) => ({ entry, semver: parseSemver(entry.version) }))
      .sort((a, b) => compareSemver(b.semver, a.semver))[0];

    let version = baseVersion;
    if (latest) {
      const latestFile = join(outDir, basename(new URL(latest.entry.urls[0] as string, `${repoUrl}/`).pathname));
      if (fingerprint(latestFile, chart) === print && compareSemver(latest.semver, baseVersion) >= 0) {
        console.info(`${chart}: unchanged, ${latest.entry.version} (appVersion ${appVersion})`);
        continue;
      }
      if (compareSemver(latest.semver, baseVersion) >= 0) {
        version = [latest.semver[0], latest.semver[1], latest.semver[2] + 1];
      }
    }

    const versionString = formatSemver(version);
    const target = join(newDir, `${chart}-${versionString}.tgz`);
    if (existsSync(join(outDir, basename(target))))
      throw new Error(`${chart} ${versionString} is already published with other content`);
    run('helm', ['package', path, '--app-version', appVersion, '--version', versionString, '--destination', newDir]);
    console.info(`${chart}: new version ${versionString} (appVersion ${appVersion})`);
    created.push(basename(target));
  }

  mkdirSync(newDir, { recursive: true });
  const mergeIndex = join(outDir, '..', 'charts-published-index.yaml');
  run('helm', ['repo', 'index', newDir, '--url', repoUrl, ...(published ? ['--merge', mergeIndex] : [])]);
  for (const file of readdirSync(newDir)) copyFileSync(join(newDir, file), join(outDir, file));
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

writeFileSync(newListFile, created.map((file) => `${join(outDir, file)}\n`).join(''));
console.info(`${created.length} new chart versions, listed in ${newListFile}`);
