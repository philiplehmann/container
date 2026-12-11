import { describe, expect, it } from 'bun:test';
import { parseChallenge, parseOciRepository } from './registry';

describe('parseOciRepository', () => {
  it('splits registry and namespace', () => {
    expect(parseOciRepository('oci://ghcr.io/philiplehmann/charts/')).toEqual({
      registry: 'ghcr.io',
      namespace: 'philiplehmann/charts',
    });
  });

  it('rejects other schemes', () => {
    expect(() => parseOciRepository('https://ghcr.io/philiplehmann/charts')).toThrow();
  });
});

describe('parseChallenge', () => {
  it('reads realm and service', () => {
    expect(
      parseChallenge('Bearer realm="https://ghcr.io/token",service="ghcr.io",scope="repository:user/image:pull"'),
    ).toEqual({
      realm: 'https://ghcr.io/token',
      service: 'ghcr.io',
      scope: 'repository:user/image:pull',
    });
  });
});
