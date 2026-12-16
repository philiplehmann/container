import { resolve } from 'node:path';
import type { ExecutorContext } from '@nx/devkit';
import { projectRoot as getProjectRoot } from './project-root.ts';

/**
 * Like replacePlaceholders, but returns absolute paths, as nx resolves its own
 * options: {workspaceRoot} is the workspace root, {projectRoot} the project's
 * root relative to it, and the result is taken from the workspace root. So it
 * doesn't depend on the directory nx was started from.
 */
export const resolvePlaceholders = (context: ExecutorContext) => {
  const workspaceRoot = context.root;
  const projectRoot = getProjectRoot(context);
  return (path: string) =>
    resolve(workspaceRoot, path.replaceAll('{workspaceRoot}', workspaceRoot).replaceAll('{projectRoot}', projectRoot));
};
