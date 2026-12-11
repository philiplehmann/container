import type { PromiseExecutor } from '@nx/devkit';
import { resolveBuildContexts } from '../../docker-helper.ts';
import { dockerRun } from '../../docker-run.ts';
import type { DockerRunExecutorSchema } from './schema';

const runExecutor: PromiseExecutor<DockerRunExecutorSchema> = async (options, { root }) => {
  try {
    await dockerRun({ ...options, buildContexts: resolveBuildContexts(root, options.buildContexts) });
    return {
      success: true,
    };
  } catch (error) {
    console.error(error);
    return {
      success: false,
    };
  }
};

export default runExecutor;
