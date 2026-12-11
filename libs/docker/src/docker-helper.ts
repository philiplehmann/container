import { type SpawnOptions, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { arch } from 'node:os';
import { dirname, resolve as pathResolve } from 'node:path';
import { config } from 'dotenv';

export type DockerPlatform = 'amd64' | 'arm64';

export function dockerSpawn(args: string[], options?: Omit<SpawnOptions, 'stdio'>) {
  console.info('spawn:', 'docker', ...args);
  return spawn('docker', args, { ...options, stdio: 'inherit' });
}

// Build args from the optional .env.docker next to the Dockerfile.
export function envForDockerFile(file: string) {
  const path = pathResolve(dirname(file), '.env.docker');
  if (!existsSync(path)) {
    return {};
  }
  const { error, parsed } = config({ path, processEnv: {} });
  if (error) {
    throw error;
  }
  return parsed ?? {};
}

export const archMapping = {
  x64: 'amd64',
  arm64: 'arm64',
} as const;

export const currentArch = () => {
  const myArch = arch();
  if (myArch !== 'x64' && myArch !== 'arm64') {
    throw new Error('Unsupported platform');
  }
  return archMapping[myArch];
};

export const isDockerPlatform = (platform: unknown): platform is DockerPlatform => {
  return Object.values<unknown>(archMapping).includes(platform);
};

/**
 * Resolve `--build-context` directories against the workspace root. A missing one is an error: the
 * Dockerfiles copy prebuilt files from these contexts and have no stage to build them instead.
 */
export const resolveBuildContexts = (root: string, buildContexts: Record<string, string> = {}) =>
  Object.fromEntries(
    Object.entries(buildContexts).map(([name, path]) => {
      const absolutePath = pathResolve(root, path);
      if (!existsSync(absolutePath)) {
        throw new Error(`build context ${name}: ${absolutePath} does not exist`);
      }
      return [name, absolutePath];
    }),
  );
