import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'smol-toml';

const readToml = (file: string) => parse(readFileSync(file, 'utf8')) as Record<string, unknown>;

/** `rust` of a mise `[tools]` table: `"1.100.1"`, `{ version = "1.100.1", … }` or a list of those (the first counts). */
const miseToolVersion = (tool: unknown): string | undefined => {
  const first = Array.isArray(tool) ? tool[0] : tool;
  if (typeof first === 'string') return first;
  const version = (first as { version?: unknown } | undefined)?.version;
  return typeof version === 'string' ? version : undefined;
};

/**
 * The workspace's Rust version and the file it comes from: `rust` in `[tools]` of `mise.toml`, or
 * else in `.tool-versions` (asdf / mise). Undefined when neither pins Rust.
 */
export const workspaceRustVersion = (workspaceRoot: string): { version: string; source: string } | undefined => {
  const miseToml = join(workspaceRoot, 'mise.toml');
  if (existsSync(miseToml)) {
    const version = miseToolVersion((readToml(miseToml).tools as Record<string, unknown> | undefined)?.rust);
    if (version) return { version, source: 'mise.toml' };
  }
  const toolVersions = join(workspaceRoot, '.tool-versions');
  if (existsSync(toolVersions)) {
    for (const line of readFileSync(toolVersions, 'utf8').split('\n')) {
      const [tool, version] = line.replace(/#.*/, '').trim().split(/\s+/);
      if (tool === 'rust' && version) return { version, source: '.tool-versions' };
    }
  }
  return undefined;
};

/** `rustc 1.100.1 (20ddd0171 2026-11-25)` → `1.100.1`. */
export const parseRustcVersion = (output: string): string | undefined => output.match(/^rustc (\S+)/)?.[1];

const activeRustcVersion = (cwd: string, env: NodeJS.ProcessEnv, toolchain?: string): string | undefined => {
  const result = spawnSync('rustc', [...(toolchain ? [`+${toolchain}`] : []), '--version'], {
    cwd,
    env,
    encoding: 'utf8',
  });
  return result.status === 0 ? parseRustcVersion(result.stdout) : undefined;
};

type Options = {
  workspaceRoot: string;
  projectDir: string;
  /** `rustc --version` of the toolchain cargo runs with; read from the project directory when omitted. */
  rustcVersion?: string | null;
  /** Toolchain cargo is run with (`cargo +<toolchain>`). */
  toolchain?: string;
  env?: NodeJS.ProcessEnv;
};

/**
 * Every place of a Rust project that names a Rust version, compared with the workspace's
 * `mise.toml` / `.tool-versions`: `rust-version` in Cargo.toml, the channel of rust-toolchain(.toml), the
 * `FROM rust:<version>` images of its Dockerfile and the rustc that is actually active.
 * Returns one message per mismatch; empty when the workspace pins no Rust version.
 */
export const rustVersionMismatches = ({
  workspaceRoot,
  projectDir,
  rustcVersion,
  toolchain,
  env = process.env,
}: Options): string[] => {
  const workspace = workspaceRustVersion(workspaceRoot);
  if (!workspace) {
    return [];
  }
  const { version: expected, source } = workspace;
  const mismatches: string[] = [];
  const check = (what: string, actual: string | undefined) => {
    if (actual !== expected) {
      mismatches.push(`${what} is ${actual ?? 'not set'}, ${source} pins rust ${expected}`);
    }
  };

  const cargoToml = join(projectDir, 'Cargo.toml');
  if (existsSync(cargoToml)) {
    const pkg = readToml(cargoToml).package as { 'rust-version'?: unknown } | undefined;
    if (pkg?.['rust-version'] !== undefined) {
      check('Cargo.toml rust-version', String(pkg['rust-version']));
    }
  }

  for (const name of ['rust-toolchain.toml', 'rust-toolchain']) {
    const file = join(projectDir, name);
    if (!existsSync(file)) continue;
    const content = readFileSync(file, 'utf8');
    const channel = content.includes('[toolchain]')
      ? (readToml(file).toolchain as { channel?: string } | undefined)?.channel
      : content.trim();
    check(`${name} channel`, channel);
  }

  const dockerfile = join(projectDir, 'Dockerfile');
  if (existsSync(dockerfile)) {
    for (const [, tag] of readFileSync(dockerfile, 'utf8').matchAll(/^FROM\s+(?:--\S+\s+)*rust:([^\s@]+)/gim)) {
      check(`Dockerfile image rust:${tag}`, tag?.split('-')[0]);
    }
  }

  const active =
    rustcVersion === undefined ? activeRustcVersion(projectDir, env, toolchain) : (rustcVersion ?? undefined);
  check('active rustc', active);

  return mismatches;
};
