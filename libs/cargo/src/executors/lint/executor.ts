import { resolve } from 'node:path';
import type { Executor } from '@nx/devkit';
import { projectRoot } from '@riwi/nx';
import { commonArgs, compileArgs, pathReplacer, runCargo } from '../../lib/cargo';
import { rustVersionMismatches } from '../../lib/rust-version';
import { formatArgs } from '../format/executor';
import type { CargoLintExecutorSchema } from './schema';

export const clippyArgs = ({ fix, allTargets = true }: CargoLintExecutorSchema): string[] => [
  ...(allTargets ? ['--all-targets'] : []),
  ...(fix ? ['--fix', '--allow-dirty', '--allow-staged'] : []),
];

/**
 * Checks the Rust version against the workspace's `mise.toml` / `.tool-versions`, then `cargo fmt --check` (or
 * `cargo fmt` with `fix`), then `cargo clippy`.
 */
const cargoLintExecutor: Executor<CargoLintExecutorSchema> = async (options, context) => {
  const { fix, denyWarnings = true, checkFormat = true, checkRustVersion = true } = options;
  const replace = pathReplacer(context);

  if (checkRustVersion) {
    const mismatches = rustVersionMismatches({
      workspaceRoot: context.root,
      projectDir: resolve(context.root, projectRoot(context)),
      toolchain: options.toolchain,
      env: { ...process.env, ...options.env },
    });
    if (mismatches.length > 0) {
      console.error(`Rust version mismatch:\n${mismatches.map((m) => `  - ${m}`).join('\n')}`);
      return { success: false };
    }
  }

  if (checkFormat) {
    const format = await runCargo(context, ['fmt'], formatArgs({ ...options, check: !fix }, replace), {
      toolchain: options.toolchain,
      env: options.env,
    });
    if (!format.success) {
      return format;
    }
  }

  return runCargo(
    context,
    ['clippy'],
    [...commonArgs(options, replace), ...compileArgs(options), ...clippyArgs(options)],
    options,
    denyWarnings && !fix ? ['-D', 'warnings'] : [],
  );
};

export default cargoLintExecutor;
