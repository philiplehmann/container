import { existsSync } from 'node:fs';
import { copyFile, glob, rm } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { type Executor, readJsonFile, writeJsonFile } from '@nx/devkit';
import { projectRoot as getProjectRoot, promiseSpawn, resolvePlaceholders } from '../../../../nx/src/index.ts';
import type { BunBuildExecutorSchema } from './schema';

type PackageJsonExports = {
  [key: string]: string | { types?: string; default?: string };
};

type PackageJson = {
  name?: string;
  version?: string;
  type?: 'module' | 'commonjs';
  main?: string;
  types?: string;
  typings?: string;
  exports?: PackageJsonExports;
};

const patchBuiltPackageJson = (
  packageJsonPath: string,
  sourcePackageJsonPath: string,
  projectName: string,
  format: BunBuildExecutorSchema['format'],
  projectRoot: string,
  mainEntrypoint: string,
): void => {
  let packageJson: PackageJson;
  const hasProjectPackageJson = existsSync(sourcePackageJsonPath);

  if (!hasProjectPackageJson) {
    packageJson = {
      name: projectName,
      version: '0.0.0',
      type: format === 'esm' ? 'module' : 'commonjs',
    };
  } else if (existsSync(packageJsonPath)) {
    packageJson = readJsonFile<PackageJson>(packageJsonPath);
  } else {
    packageJson = readJsonFile<PackageJson>(sourcePackageJsonPath);
  }

  const entryWithoutProjectRoot = mainEntrypoint.replace(`${projectRoot}/`, '');
  const entryBase = entryWithoutProjectRoot.replace(/\.[cm]?[jt]sx?$/, '');
  const mainPath = `./${entryBase}.js`;
  const typesPath = `./${entryBase}.d.ts`;

  packageJson.main = mainPath;

  if (hasProjectPackageJson) {
    packageJson.types = typesPath;
    packageJson.typings = typesPath;
  }

  packageJson.exports = {
    ...(packageJson.exports ?? {}),
    '.': {
      ...(hasProjectPackageJson ? { types: typesPath } : {}),
      default: mainPath,
    },
    './package.json': './package.json',
  };

  writeJsonFile(packageJsonPath, packageJson);
};

const bunBuildExecutor: Executor<BunBuildExecutorSchema> = async (
  { entrypoints, outdir, target, format, packages, assets, define = {}, generatePackageJson = true },
  context,
) => {
  const resolvePath = resolvePlaceholders(context);
  // Paths relative to the workspace root, wherever nx was started from.
  const replace = (path: string) => relative(context.root, resolvePath(path));
  const projectRoot = getProjectRoot(context);
  const globEntrypoints = await Array.fromAsync(glob(entrypoints.map(replace), { cwd: context.root }));
  const globAssets = await Array.fromAsync(glob((assets ?? []).map(replace), { cwd: context.root }));
  const outDir = resolvePath(outdir);

  await rm(outDir, { recursive: true, force: true });

  const args = [
    'build',
    '--target',
    target,
    '--outdir',
    outDir,
    '--format',
    format,
    '--packages',
    packages,
    '--root',
    resolve(context.root, projectRoot),
    ...Object.entries(define).map(([key, value]) => `--define=${key}=${value}`),
    ...globEntrypoints,
  ];
  try {
    await promiseSpawn('bun', args, {
      cwd: context.root,
      env: process.env,
    });
  } catch (e) {
    if (e instanceof Error) {
      console.error(e.message);
    }
    return { success: false };
  }

  try {
    await Promise.all(
      globAssets.map((asset) => {
        return copyFile(resolve(context.root, asset), resolve(outDir, asset.replace(`${projectRoot}/`, '')));
      }),
    );
  } catch (e) {
    if (e instanceof Error) {
      console.error(e.message);
    }
    return { success: false };
  }

  if (!generatePackageJson) {
    return { success: true };
  }

  try {
    const packageJsonPath = resolve(outDir, 'package.json');
    const sourcePackageJsonPath = resolve(context.root, projectRoot, 'package.json');
    const mainEntrypoint = replace(entrypoints[0] ?? `${projectRoot}/src/index.ts`);
    patchBuiltPackageJson(
      packageJsonPath,
      sourcePackageJsonPath,
      context.projectName ?? projectRoot,
      format,
      projectRoot,
      mainEntrypoint,
    );
  } catch (e) {
    if (e instanceof Error) {
      console.error(e.message);
    }
    return { success: false };
  }
  return { success: true };
};

export default bunBuildExecutor;
