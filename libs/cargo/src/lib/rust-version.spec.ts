import { afterEach, describe, expect, it } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseRustcVersion, rustVersionMismatches, workspaceRustVersion } from './rust-version';

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const workspace = (files: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), 'cargo-rust-version-'));
  dirs.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), content, 'utf8');
  }
  return { workspaceRoot: root, projectDir: join(root, 'apps/app') };
};

const consistent = {
  'mise.toml': '[tools]\nnode = "26.15.0"\nrust = { version = "1.100.1", components = "clippy,rustfmt" }\n',
  'apps/app/Cargo.toml': '[package]\nname = "app"\nversion = "1.0.0"\nrust-version = "1.100.1"\n',
  'apps/app/Dockerfile':
    'FROM --platform=$BUILDPLATFORM rust:1.100.1-slim-trixie@sha256:abc AS build\nFROM debian:trixie-slim\n',
};

describe('workspaceRustVersion', () => {
  it('reads rust from mise.toml', () => {
    expect(workspaceRustVersion(workspace(consistent).workspaceRoot)).toEqual({
      version: '1.100.1',
      source: 'mise.toml',
    });
  });

  it('reads a plain version and the first of a list in mise.toml', () => {
    const plain = workspace({ 'mise.toml': '[tools]\nrust = "1.99.0"\n' });
    const list = workspace({ 'mise.toml': '[tools]\nrust = [{ version = "1.98.0" }, "nightly"]\n' });
    expect(workspaceRustVersion(plain.workspaceRoot)?.version).toBe('1.99.0');
    expect(workspaceRustVersion(list.workspaceRoot)?.version).toBe('1.98.0');
  });

  it('falls back to .tool-versions', () => {
    const paths = workspace({ '.tool-versions': 'nodejs 26.15.0\nrust 1.100.1 # toolchain\n' });
    expect(workspaceRustVersion(paths.workspaceRoot)).toEqual({ version: '1.100.1', source: '.tool-versions' });
  });

  it('is undefined without a rust entry', () => {
    const paths = workspace({ 'mise.toml': '[tools]\nbun = "1.4.5"\n', '.tool-versions': 'bun 1.4.5\n' });
    expect(workspaceRustVersion(paths.workspaceRoot)).toBeUndefined();
  });
});

describe('parseRustcVersion', () => {
  it('takes the version from rustc --version', () => {
    expect(parseRustcVersion('rustc 1.100.1 (20ddd0171 2026-11-25)\n')).toBe('1.100.1');
  });
});

describe('rustVersionMismatches', () => {
  it('passes when every place matches', () => {
    expect(rustVersionMismatches({ ...workspace(consistent), rustcVersion: '1.100.1' })).toEqual([]);
  });

  it('checks nothing when the workspace pins no rust', () => {
    const paths = workspace({ ...consistent, 'mise.toml': '[tools]\nbun = "1.4.5"\n' });
    expect(rustVersionMismatches({ ...paths, rustcVersion: '1.99.0' })).toEqual([]);
  });

  it('reports every mismatch', () => {
    const paths = workspace({
      ...consistent,
      'apps/app/Cargo.toml': '[package]\nname = "app"\nrust-version = "1.99"\n',
      'apps/app/Dockerfile': 'FROM rust:1.99.0-slim AS build\n',
      'apps/app/rust-toolchain.toml': '[toolchain]\nchannel = "1.98.0"\n',
    });
    expect(rustVersionMismatches({ ...paths, rustcVersion: '1.97.0' })).toEqual([
      'Cargo.toml rust-version is 1.99, mise.toml pins rust 1.100.1',
      'rust-toolchain.toml channel is 1.98.0, mise.toml pins rust 1.100.1',
      'Dockerfile image rust:1.99.0-slim is 1.99.0, mise.toml pins rust 1.100.1',
      'active rustc is 1.97.0, mise.toml pins rust 1.100.1',
    ]);
  });

  it('reads a plain rust-toolchain file', () => {
    const paths = workspace({ ...consistent, 'apps/app/rust-toolchain': 'stable\n' });
    expect(rustVersionMismatches({ ...paths, rustcVersion: '1.100.1' })).toEqual([
      'rust-toolchain channel is stable, mise.toml pins rust 1.100.1',
    ]);
  });

  it('reports a missing rustc', () => {
    expect(rustVersionMismatches({ ...workspace(consistent), rustcVersion: null })).toEqual([
      'active rustc is not set, mise.toml pins rust 1.100.1',
    ]);
  });
});
