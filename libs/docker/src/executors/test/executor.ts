import type { PromiseExecutor } from '@nx/devkit';
import { dockerBuildxBuild } from '../../docker-buildx-build.ts';
import { currentArch } from '../../docker-helper.ts';
import { dockerImageRemove } from '../../docker-image-remove.ts';
import type { DockerTestExecutorSchema } from './schema';

const runExecutor: PromiseExecutor<DockerTestExecutorSchema> = async ({ file, tag }): Promise<{ success: boolean }> => {
  try {
    const platform = currentArch();
    const tagWithPlatform = `${tag}-${platform}`;
    await dockerImageRemove(tagWithPlatform);
    await dockerBuildxBuild({
      platforms: [platform],
      output: 'load',
      file,
      tags: [tagWithPlatform],
    });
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
