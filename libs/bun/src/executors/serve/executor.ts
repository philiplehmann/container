import type { Executor } from '@nx/devkit';
import { promiseSpawn, resolvePlaceholders } from '../../../../nx/src/index.ts';
import type { BunServeExecutorSchema } from './schema';

const bunBuildExecutor: Executor<BunServeExecutorSchema> = async ({ entrypoint }, context) => {
  const resolvePath = resolvePlaceholders(context);

  const args = ['run', '--watch', resolvePath(entrypoint)];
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
  return { success: true };
};

export default bunBuildExecutor;
