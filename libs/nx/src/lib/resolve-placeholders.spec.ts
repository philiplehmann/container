import { describe, expect, it } from 'bun:test';
import type { ExecutorContext } from '@nx/devkit';
import { resolvePlaceholders } from './resolve-placeholders.ts';

const context = {
  root: '/workspace',
  projectName: 'app',
  projectGraph: { nodes: { app: { data: { root: 'apps/app' } } } },
} as unknown as ExecutorContext;

describe('resolvePlaceholders', () => {
  const resolvePath = resolvePlaceholders(context);

  it('resolves {projectRoot} inside the workspace', () => {
    expect(resolvePath('{projectRoot}/src/main.ts')).toBe('/workspace/apps/app/src/main.ts');
  });

  it('resolves {workspaceRoot}', () => {
    expect(resolvePath('{workspaceRoot}/dist/{projectRoot}')).toBe('/workspace/dist/apps/app');
    expect(resolvePath('{workspaceRoot}/dist/server')).toBe('/workspace/dist/server');
  });

  it('takes relative paths from the workspace root', () => {
    expect(resolvePath('dist/server')).toBe('/workspace/dist/server');
  });
});
