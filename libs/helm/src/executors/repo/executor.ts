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
import { basename, join, resolve } from 'node:path';
import type { Executor } from '@nx/devkit';
import { parse, stringify } from 'yaml';
import { helm } from '../../helm';
import { chartTags, defaultOciRepository } from '../../registry';
import { isFullVersion } from '../../versions';
import type { HelmRepoExecutorSchema } from './schema';

type IndexEntry = { name: string; version: string; digest: string; urls: string[] };
type RepoIndex = { apiVersion?: string; entries?: Record<string, IndexEntry[]>; generated?: string };

const fetchOk = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GET ${url}: ${response.status}`);
  return response;
};

// Downloads the published index and every chart file into outDir.
const downloadPublished = async (repoUrl: string, outDir: string): Promise<RepoIndex> => {
  const response = await fetch(`${repoUrl}/index.yaml`);
  if (response.status === 404) {
    console.info(`no published repository at ${repoUrl}, starting a new one`);
    return { apiVersion: 'v1', entries: {} };
  }
  if (!response.ok) throw new Error(`GET ${repoUrl}/index.yaml: ${response.status}`);
  const index = parse(await response.text()) as RepoIndex;

  const entries = Object.values(index.entries ?? {}).flat();
  console.info(`downloading ${entries.length} published chart versions`);
  for (const entry of entries) {
    const url = new URL(entry.urls[0] as string, `${repoUrl}/`).toString();
    const file = join(outDir, basename(new URL(url).pathname));
    if (!existsSync(file)) writeFileSync(file, Buffer.from(await (await fetchOk(url)).arrayBuffer()));
  }
  return index;
};

// - Every version published at repoUrl is kept.
// - Every OCI tag that is a full version (1.2.3, 1.2.3-42) is added; the short tags (1, 1.2) are OCI
//   only. A version whose content moved in the registry (1.2.3 points to the latest build) replaces
//   the published one: the index digest is compared with the chart layer digest.
const runExecutor: Executor<HelmRepoExecutorSchema> = async (
  { repoUrl, repository = process.env.HELM_OCI_REPOSITORY || defaultOciRepository, outputPath = 'dist/charts' },
  { root, projectsConfigurations },
) => {
  const scratch = mkdtempSync(join(tmpdir(), 'charts-'));
  try {
    repoUrl = repoUrl.replace(/\/$/, '');
    const outDir = resolve(root, outputPath);
    rmSync(outDir, { recursive: true, force: true });
    mkdirSync(outDir, { recursive: true });
    const published = await downloadPublished(repoUrl, outDir);

    // The charts released by @riwi/helm:release targets.
    const charts = Object.values(projectsConfigurations?.projects ?? {}).flatMap((project) =>
      Object.values(project.targets ?? {})
        .filter((target) => target.executor === '@riwi/helm:release')
        .map((target) => {
          const chartYaml = readFileSync(resolve(root, target.options?.chart ?? project.root, 'Chart.yaml'), 'utf8');
          return /^name:\s*["']?([^"'\s]+)/m.exec(chartYaml)?.[1] as string;
        }),
    );

    // New and moved versions are indexed apart from the published ones, so the merged index keeps
    // the published entries (and their created dates) as they are.
    const newDir = join(scratch, 'new');
    mkdirSync(newDir, { recursive: true });
    let added = 0;
    for (const chart of [...new Set(charts)].sort()) {
      const { tags, download } = await chartTags(repository, chart, {
        filter: isFullVersion,
        password: process.env.GITHUB_TOKEN,
      });
      const entries = published.entries?.[chart] ?? [];
      for (const { tag, digest } of tags) {
        const existing = entries.find((entry) => entry.version === tag);
        if (existing && `sha256:${existing.digest}` === digest) continue;
        writeFileSync(join(newDir, `${chart}-${tag}.tgz`), Buffer.from(await download(digest)));
        console.info(`${chart}: ${existing ? 'moved' : 'new'} version ${tag}`);
        if (existing) entries.splice(entries.indexOf(existing), 1);
        added++;
      }
    }

    const mergeIndex = join(scratch, 'published-index.yaml');
    writeFileSync(mergeIndex, stringify(published));
    helm(['repo', 'index', newDir, '--url', repoUrl, '--merge', mergeIndex], root);
    for (const file of readdirSync(newDir)) copyFileSync(join(newDir, file), join(outDir, file));
    console.info(`${added} new or moved chart versions in ${outDir}`);
    return { success: true };
  } catch (error) {
    console.error(error);
    return { success: false };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
};

export default runExecutor;
