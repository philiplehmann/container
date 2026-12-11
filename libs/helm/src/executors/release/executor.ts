import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Executor } from '@nx/devkit';
import { resolveVersion } from '@riwi/docker';
import { helm } from '../../helm';
import { defaultOciRepository } from '../../registry';
import { chartVersions } from '../../versions';
import type { HelmReleaseExecutorSchema } from './schema';

type VersionOptions = Omit<Parameters<typeof resolveVersion>[0], 'root' | 'projectGraph' | 'projectName'>;

// Like the image tags of @riwi/docker:build, image version 1.2.3 and build 42 give the chart versions
// 1, 1.2, 1.2.3 and 1.2.3-42. Each is packaged with that version and pushed as the OCI tag of the same
// name: 1.2.3-42 is immutable, the others move to the latest build. appVersion is the image version.
const runExecutor: Executor<HelmReleaseExecutorSchema> = async (
  {
    app,
    versionTarget = 'docker-push',
    chart,
    build = process.env.GITHUB_RUN_NUMBER,
    push = false,
    repository = process.env.HELM_OCI_REPOSITORY || defaultOciRepository,
    outputPath = 'dist/charts-release',
  },
  { root, projectName, projectGraph, projectsConfigurations },
) => {
  try {
    const chartPath = chart ?? (projectName ? projectsConfigurations?.projects[projectName]?.root : undefined);
    if (!chartPath) throw new Error('chart is required outside of a project');
    if (push && !build) throw new Error('push needs a build number: build option or GITHUB_RUN_NUMBER');

    const versionOptions = projectsConfigurations?.projects[app]?.targets?.[versionTarget]?.options as
      | VersionOptions
      | undefined;
    if (!versionOptions) throw new Error(`${app}:${versionTarget} not found`);
    const appVersion = resolveVersion({ ...versionOptions, projectName: app, root, projectGraph });

    const name = /^name:\s*["']?([^"'\s]+)/m.exec(readFileSync(resolve(root, chartPath, 'Chart.yaml'), 'utf8'))?.[1];
    if (!name) throw new Error(`name missing in ${chartPath}/Chart.yaml`);
    const versions = chartVersions(appVersion, String(build ?? 0));
    const destination = resolve(root, outputPath, name);
    rmSync(destination, { recursive: true, force: true });
    mkdirSync(destination, { recursive: true });

    helm(['dependency', 'build', '--skip-refresh', chartPath], root);
    helm(['lint', '--strict', chartPath], root);
    for (const version of versions) {
      helm(
        ['package', chartPath, '--app-version', appVersion, '--version', version, '--destination', destination],
        root,
      );
    }

    if (push) {
      // The build-numbered version first: if a later push fails, the moving tags still point to a
      // complete earlier release.
      for (const version of versions.toReversed()) {
        helm(['push', join(destination, `${name}-${version}.tgz`), repository], root);
      }
    }
    console.info(
      `${name}: ${versions.join(', ')} (appVersion ${appVersion})${push ? `, pushed to ${repository}` : ''}`,
    );
    return { success: true };
  } catch (error) {
    console.error(error);
    return { success: false };
  }
};

export default runExecutor;
