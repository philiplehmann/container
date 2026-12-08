import { resolve } from 'node:path';
import type { PromiseExecutor } from '@nx/devkit';
import { dockerBuildxBuild } from '../../docker-buildx-build.ts';
import { currentArch } from '../../docker-helper.ts';
import { dockerImageRemove } from '../../docker-image-remove.ts';
import type { DockerTestExecutorSchema } from './schema';

const runExecutor: PromiseExecutor<DockerTestExecutorSchema> = async (
  { file, tag, exportStage, exportDir },
  { root },
): Promise<{ success: boolean }> => {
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
    if (exportStage && exportDir) {
      // Same builder as above, so the stage comes from its cache instead of being rebuilt.
      await dockerBuildxBuild({
        platforms: [platform],
        output: { dest: resolve(root, exportDir) },
        target: exportStage,
        file,
        tags: [tagWithPlatform],
      });
    }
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
