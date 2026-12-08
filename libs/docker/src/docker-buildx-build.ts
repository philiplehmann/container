import { promiseSpawn } from '../../nx/src/index.ts';
import { type DockerPlatform, dockerSpawn, envForDockerFile } from './docker-helper.ts';

export async function dockerBuildxBuild({
  platforms,
  output,
  file,
  tags,
  sbom = false,
  provenance = false,
  labels = {},
  metadataFile,
  target,
  buildContexts = {},
}: {
  platforms: DockerPlatform[];
  /** `load` into the local docker, `push` to the registry, or a directory to export the stage's files to */
  output: 'load' | 'push' | { dest: string };
  file: string;
  tags: string[];
  sbom?: boolean;
  provenance?: boolean;
  labels?: Record<string, string>;
  metadataFile?: string;
  /** build this stage instead of the last one */
  target?: string;
  /** `--build-context name=path`, replaces the Dockerfile stage of the same name */
  buildContexts?: Record<string, string>;
}) {
  const outputArgs = typeof output === 'string' ? [`--${output}`] : ['--output', `type=local,dest=${output.dest}`];
  const push = output === 'push';
  const builderName = `builder-${tags[0]?.split(':')?.[0]?.replaceAll('/', '-') ?? file.replaceAll('/', '-')}-${platforms.join('-')}`;
  try {
    try {
      await promiseSpawn('docker', [
        'buildx',
        'create',
        '--name',
        builderName,
        '--platform',
        'linux/amd64,linux/arm64',
      ]);
    } catch (error) {
      console.error('Failed to create builder:', error);
    }
    await new Promise<void>((resolve, reject) => {
      const processEnv = envForDockerFile(file);
      const docker = dockerSpawn([
        'buildx',
        'build',
        '--progress',
        'plain',
        '--builder',
        builderName,
        '--file',
        file,
        ...outputArgs,
        ...(target ? ['--target', target] : []),
        ...Object.entries(buildContexts).flatMap(([name, path]) => ['--build-context', `${name}=${path}`]),
        '--platform',
        platforms.map((platform) => `linux/${platform}`).join(','),
        '--cache-from',
        'type=gha',
        '--cache-to',
        'type=gha,mode=max',
        ...tags.flatMap((tag) => ['--tag', tag]),
        ...Object.entries(processEnv).flatMap(([key, value]) => ['--build-arg', `${key}=${value}`]),
        ...Object.entries(labels).flatMap(([key, value]) => ['--label', `${key}=${value}`]),
        // multi-platform pushes need the metadata on the index too, labels only end up in the image configs
        ...(push
          ? Object.entries(labels).flatMap(([key, value]) => ['--annotation', `index,manifest:${key}=${value}`])
          : []),
        ...(sbom && push ? ['--sbom=true'] : []),
        ...(provenance && push ? ['--provenance=mode=max'] : []),
        ...(metadataFile ? ['--metadata-file', metadataFile] : []),
        '.',
      ]);
      docker.on('exit', (code) => {
        if (code === 0) {
          console.log(
            `Image ${tags.join(',')} build and ${typeof output === 'string' ? output : `exported to ${output.dest}`}`,
          );
          return resolve();
        }
        return reject(new Error(`Image ${tags.join(',')} not built`));
      });
    });
  } finally {
  }
}
