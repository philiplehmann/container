import { describe, expect, it } from 'bun:test';
import { cargoRunArgs, profileDir } from './executor';

describe('DockerCargo Executor', () => {
  it('compiles in the builder image with the project mounted', () => {
    expect(
      cargoRunArgs({
        image: 'philiplehmann/atlas:builder-arm64',
        arch: 'arm64',
        projectDir: '/repo/apps/atlas',
        bin: ['atlas'],
        cargoArgs: ['--features', 'x'],
        user: '1001:118',
      }),
    ).toEqual([
      'run',
      '--rm',
      '--platform',
      'linux/arm64',
      '--user',
      '1001:118',
      '--volume',
      '/repo/apps/atlas:/build',
      '--volume',
      '/repo/apps/atlas/target/cargo-home/registry:/usr/local/cargo/registry',
      '--volume',
      '/repo/apps/atlas/target/cargo-home/git:/usr/local/cargo/git',
      '--workdir',
      '/build',
      '--env',
      'CARGO_TARGET_DIR=/build/target/linux-arm64',
      '--env',
      'HOME=/tmp',
      'philiplehmann/atlas:builder-arm64',
      'cargo',
      'build',
      '--profile',
      'release',
      '--locked',
      '--bin',
      'atlas',
      '--features',
      'x',
    ]);
  });

  it('omits --user when the platform has no uid', () => {
    expect(cargoRunArgs({ image: 'i', arch: 'amd64', projectDir: '/p', bin: ['a'] }).includes('--user')).toBe(false);
  });

  it('maps the dev profile to the debug directory', () => {
    expect(profileDir('dev')).toBe('debug');
    expect(profileDir('release')).toBe('release');
  });
});
