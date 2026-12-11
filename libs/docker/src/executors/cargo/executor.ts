import { chmodSync, copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getgid, getuid } from 'node:process';
import type { PromiseExecutor } from '@nx/devkit';
import { projectRoot, promiseSpawn } from '../../../../nx/src/index.ts';
import { dockerBuildxBuild } from '../../docker-buildx-build.ts';
import { currentArch } from '../../docker-helper.ts';
import type { DockerCargoExecutorSchema } from './schema';

/**
 * `docker run` arguments that compile the binaries in the builder image. The project directory is
 * mounted at /build; the target dir and the cargo registry live in its `target/` directory, so they
 * persist between runs and stay apart from the host's own (e.g. macOS) builds.
 */
export const cargoRunArgs = ({
  image,
  arch,
  projectDir,
  bin,
  profile = 'release',
  cargoArgs = [],
  user,
}: {
  image: string;
  arch: string;
  projectDir: string;
  bin: string[];
  profile?: string;
  cargoArgs?: string[];
  /** `uid:gid`, so the files written to the mounted directory belong to the calling user */
  user?: string;
}): string[] => [
  'run',
  '--rm',
  '--platform',
  `linux/${arch}`,
  ...(user ? ['--user', user] : []),
  '--volume',
  `${projectDir}:/build`,
  '--volume',
  `${join(projectDir, 'target', 'cargo-home', 'registry')}:/usr/local/cargo/registry`,
  '--volume',
  `${join(projectDir, 'target', 'cargo-home', 'git')}:/usr/local/cargo/git`,
  '--workdir',
  '/build',
  '--env',
  `CARGO_TARGET_DIR=/build/target/linux-${arch}`,
  '--env',
  'HOME=/tmp',
  image,
  'cargo',
  'build',
  '--profile',
  profile,
  '--locked',
  ...bin.flatMap((name) => ['--bin', name]),
  ...cargoArgs,
];

/** Cargo's output directory of a profile (`dev` builds land in `debug`). */
export const profileDir = (profile: string) => (profile === 'dev' ? 'debug' : profile);

const runExecutor: PromiseExecutor<DockerCargoExecutorSchema> = async (
  { file, tag, arch, bin, outputPath, builderStage = 'builder', profile = 'release', cargoArgs = [] },
  context,
): Promise<{ success: boolean }> => {
  try {
    const host = currentArch();
    if (arch !== host) {
      // Compiling for the other architecture would need QEMU; CI builds each one on a native runner
      // and other jobs restore it from the Nx cache.
      throw new Error(
        `the ${arch} binaries are not in the Nx cache and can't be compiled on this ${host} host; build them on a host of that architecture first`,
      );
    }
    const projectDir = resolve(context.root, projectRoot(context));
    const image = `${tag}-${arch}`;
    await dockerBuildxBuild({
      platforms: [arch],
      output: 'load',
      file,
      target: builderStage,
      tags: [image],
    });

    for (const dir of ['registry', 'git']) {
      mkdirSync(join(projectDir, 'target', 'cargo-home', dir), { recursive: true });
    }
    const uid = getuid?.();
    const gid = getgid?.();
    await promiseSpawn(
      'docker',
      cargoRunArgs({
        image,
        arch,
        projectDir,
        bin,
        profile,
        cargoArgs,
        user: uid !== undefined && gid !== undefined ? `${uid}:${gid}` : undefined,
      }),
    );

    // Laid out as <outputPath>/<arch>/<bin>, the `--build-context` the Dockerfiles copy from.
    const outDir = resolve(context.root, outputPath, arch);
    rmSync(outDir, { recursive: true, force: true });
    mkdirSync(outDir, { recursive: true });
    for (const name of bin) {
      const dest = join(outDir, name);
      copyFileSync(join(projectDir, 'target', `linux-${arch}`, profileDir(profile), name), dest);
      chmodSync(dest, 0o755);
    }
    return { success: true };
  } catch (error) {
    console.error(error);
    return { success: false };
  }
};

export default runExecutor;
