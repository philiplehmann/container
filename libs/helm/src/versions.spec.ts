import { describe, expect, it } from 'bun:test';
import { chartVersions, isFullVersion } from './versions';

describe('chartVersions', () => {
  it('lists every prefix of the version and the build-numbered version', () => {
    expect(chartVersions('1.2.3', '42')).toEqual(['1', '1.2', '1.2.3', '1.2.3-42']);
  });

  it('keeps leading zeros of date-like versions', () => {
    expect(chartVersions('25.03.0', '7')).toEqual(['25', '25.03', '25.03.0', '25.03.0-7']);
  });

  it('rejects non-numeric versions and builds', () => {
    expect(() => chartVersions('1.2.3-rc1', '1')).toThrow();
    expect(() => chartVersions('1.2.3', 'local')).toThrow();
  });
});

describe('isFullVersion', () => {
  it('accepts MAJOR.MINOR.PATCH with an optional pre-release', () => {
    expect(['1.2.3', '1.2.3-42'].map(isFullVersion)).toEqual([true, true]);
    expect(['1', '1.2', 'latest', '1.2.3_42'].map(isFullVersion)).toEqual([false, false, false, false]);
  });
});
