import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExecutorContext } from '@nx/devkit';

const loadVersionFromPackageJson = async () => (await import('./version')).versionFromPackageJson;

const makeContext = (externalNodes: Record<string, { data?: { version?: string } }> = {}, root = '/workspace') =>
  ({ projectGraph: { externalNodes }, root }) as Pick<ExecutorContext, 'projectGraph' | 'root'>;

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

beforeEach(() => {
  mock.restore();
});

describe('versionFromPackageJson', () => {
  it('returns version from exact npm external node', async () => {
    const versionFromPackageJson = await loadVersionFromPackageJson();
    const version = versionFromPackageJson(
      'puppeteer-core',
      makeContext({
        'npm:puppeteer-core': { data: { version: '24.40.0' } },
      }),
    );

    expect(version).toBe('24.40.0');
  });

  it('returns version from versioned npm external node key', async () => {
    const versionFromPackageJson = await loadVersionFromPackageJson();
    const version = versionFromPackageJson(
      'puppeteer-core',
      makeContext({
        'npm:puppeteer-core@24.40.0': { data: { version: '24.40.0' } },
      }),
    );

    expect(version).toBe('24.40.0');
  });

  it('falls back to workspace package.json dependencies', async () => {
    const versionFromPackageJson = await loadVersionFromPackageJson();
    const root = mkdtempSync(join(tmpdir(), 'docker-version-'));
    tempDirs.push(root);

    writeFileSync(
      join(root, 'package.json'),
      JSON.stringify({ dependencies: { 'puppeteer-core': '^24.40.0' } }),
      'utf8',
    );

    const version = versionFromPackageJson('puppeteer-core', {
      ...makeContext(),
      root,
    });

    expect(version).toBe('^24.40.0');
  });

  it('throws when package version is not found in graph or manifest', async () => {
    const versionFromPackageJson = await loadVersionFromPackageJson();
    const root = mkdtempSync(join(tmpdir(), 'docker-version-'));
    tempDirs.push(root);

    expect(() =>
      versionFromPackageJson('puppeteer-core', {
        ...makeContext(),
        root,
      }),
    ).toThrow('can not find puppeteer-core version');
  });
});

describe('versionFromCargoToml', () => {
  const makeApp = (cargoToml?: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'docker-version-'));
    tempDirs.push(dir);
    if (cargoToml !== undefined) writeFileSync(join(dir, 'Cargo.toml'), cargoToml, 'utf8');
    return join(dir, 'Dockerfile');
  };

  it('returns [package] version of the Cargo.toml next to the Dockerfile', async () => {
    const { versionFromCargoToml } = await import('./version');
    const dockerFile = makeApp(
      '[package]\nname = "app"\nversion = "2.6.0"\n\n[dependencies]\nserde = { version = "1.0" }\n',
    );

    expect(versionFromCargoToml(dockerFile)).toBe('2.6.0');
  });

  it('throws when the Cargo.toml has no package version', async () => {
    const { versionFromCargoToml } = await import('./version');
    const dockerFile = makeApp('[package]\nname = "app"\nversion.workspace = true\n');

    expect(() => versionFromCargoToml(dockerFile)).toThrow('can not find [package] version');
  });

  it('throws when there is no Cargo.toml', async () => {
    const { versionFromCargoToml } = await import('./version');

    expect(() => versionFromCargoToml(makeApp())).toThrow('can not find');
  });
});

describe('envForDockerFile', () => {
  it('returns no build args without .env.docker', async () => {
    const { envForDockerFile } = await import('./docker-helper');
    const dir = mkdtempSync(join(tmpdir(), 'docker-version-'));
    tempDirs.push(dir);

    expect(envForDockerFile(join(dir, 'Dockerfile'))).toEqual({});
  });

  it('reads .env.docker next to the Dockerfile', async () => {
    const { envForDockerFile } = await import('./docker-helper');
    const dir = mkdtempSync(join(tmpdir(), 'docker-version-'));
    tempDirs.push(dir);
    writeFileSync(join(dir, '.env.docker'), 'APP_VERSION=1.2.3\n', 'utf8');

    expect(envForDockerFile(join(dir, 'Dockerfile'))).toEqual({ APP_VERSION: '1.2.3' });
  });
});
