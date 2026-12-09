// Packages every application chart in charts/ into a Helm repository (index.yaml + .tgz files).
//
//   bun charts/package.ts <out-dir> <repo-url>
//
// appVersion of each chart is set to the version its image is tagged with, read the same way the
// docker-push target does (apps/<app>/.env.docker or package.json), so Renovate bumps of an image
// reach the chart without editing Chart.yaml.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
const chartsDir = join(root, 'charts');
const [outArg = 'dist/charts', repoUrl = 'https://philiplehmann.github.io/container/charts'] = process.argv.slice(2);
const outDir = resolve(root, outArg);

const run = (cmd: string, args: string[]) => {
  console.info('$', cmd, ...args);
  const result = spawnSync(cmd, args, { stdio: 'inherit', cwd: root });
  if (result.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed`);
};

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
  versionSource?: 'env' | 'packageJson';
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
    throw new Error(`unsupported versionSource for apps/${app}`);
  }
  throw new Error(`no app publishes philiplehmann/${chart}`);
};

const charts = readdirSync(chartsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(chartsDir, entry.name, 'Chart.yaml')))
  .map((entry) => entry.name)
  .filter((name) => !/^type:\s*library/m.test(readFileSync(join(chartsDir, name, 'Chart.yaml'), 'utf8')));

mkdirSync(outDir, { recursive: true });
for (const chart of charts) {
  const appVersion = imageVersion(chart);
  const path = join('charts', chart);
  run('helm', ['dependency', 'build', '--skip-refresh', path]);
  run('helm', ['lint', '--strict', path]);
  run('helm', ['package', path, '--app-version', appVersion, '--destination', outDir]);
}
run('helm', ['repo', 'index', outDir, '--url', repoUrl]);
console.info(`packaged ${charts.length} charts into ${outDir}`);
