import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { currentArch } from '@riwi/docker';
import { testRequest } from '@riwi/test/request';
import { testContainer } from '@riwi/test/server';
import type { StartedTestContainer } from 'testcontainers';

const containerPort = 8080;
const image = (arch: string) => `philiplehmann/atlas:test-${arch}`;

// The MaxMind test databases of the cargo tests, so no MaxMind account is needed. They are mounted
// the way atlas stores downloaded databases: <DB_PATH>/<variant>_<date>/<variant>.mmdb.
const testsData = resolve(dirname(fileURLToPath(import.meta.url)), '../tests-data');
const variant = 'GeoIP2-City-Test';

const lookup = async (port: number, path: string) => {
  const [response, text] = await testRequest({ method: 'GET', host: 'localhost', port, path });
  return [response, JSON.parse(text)] as const;
};

describe('atlas', () => {
  [currentArch()].forEach((arch) => {
    describe(`arch: ${arch}`, () => {
      const setup = { port: 0 };
      let container: StartedTestContainer | undefined;

      beforeAll(
        async () => {
          [container, setup.port] = await testContainer({
            image: image(arch),
            containerPort,
            healthPath: '/health',
            env: {
              MAXMIND_DB_VARIANT: variant,
              // The test database is old; a long interval keeps the updater from trying to download.
              DB_UPDATE_INTERVAL_SECONDS: String(100 * 365 * 24 * 60 * 60),
              SWAGGER_UI_ENABLED: 'true',
            },
            hook: (container) =>
              container.withStartupTimeout(30_000).withBindMounts([
                {
                  source: resolve(testsData, `${variant}_1`),
                  target: `/opt/atlas/db/${variant}_1`,
                  mode: 'ro',
                },
              ]),
          });
        },
        { timeout: 60_000 },
      );

      afterAll(async () => {
        await container?.stop();
      });

      it('GET /health', async () => {
        const [response, text] = await testRequest({
          method: 'GET',
          host: 'localhost',
          port: setup.port,
          path: '/health',
        });
        expect(response.statusCode).toBe(200);
        expect(text).toBe('Ok');
      });

      it('atlas healthcheck exits 0 while the server is up', async () => {
        const result = await container?.exec(['/usr/local/bin/atlas', 'healthcheck']);
        expect(result?.exitCode).toBe(0);
      });

      it('atlas healthcheck exits 1 when nothing listens on PORT', async () => {
        const result = await container?.exec(['/usr/local/bin/atlas', 'healthcheck'], { env: { PORT: '1' } });
        expect(result?.exitCode).toBe(1);
      });

      it('looks up a city', async () => {
        const [response, body] = await lookup(setup.port, '/geoip/lookup/city/214.78.120.1');
        expect(response.statusCode).toBe(200);
        expect(response.headers['cache-control']).toContain('max-age=');
        expect(typeof body.database_build_epoch).toBe('number');
        expect(body.results['214.78.120.1'].city.names.en).toBe('San Diego');
      });

      it('looks up several addresses at once', async () => {
        const [response, body] = await lookup(setup.port, '/geoip/lookup/country/214.78.120.1,2001:218::1');
        expect(response.statusCode).toBe(200);
        expect(body.results['2001:218::1'].country.iso_code).toBe('JP');
      });

      it('rejects invalid addresses', async () => {
        const [response, body] = await lookup(setup.port, '/geoip/lookup/city/not-an-ip');
        expect(response.statusCode).toBe(400);
        expect(body.error.code).toBe('INVALID_IP');
      });

      it('rejects private addresses', async () => {
        const [response, body] = await lookup(setup.port, '/geoip/lookup/city/10.0.0.1');
        expect(response.statusCode).toBe(400);
        expect(body.error.code).toBe('SPECIAL_IP');
      });

      it('rejects unknown lookup types', async () => {
        const [response, body] = await lookup(setup.port, '/geoip/lookup/unknown/214.78.120.1');
        expect(response.statusCode).toBe(400);
        expect(body.error.code).toBe('INVALID_LOOKUP_TYPE');
      });

      it('serves the OpenAPI spec with SWAGGER_UI_ENABLED', async () => {
        const [response, body] = await lookup(setup.port, '/api-docs/openapi.json');
        expect(response.statusCode).toBe(200);
        expect(Object.keys(body.paths)).toContain('/geoip/lookup/{lookup_type}/{ip_addresses}');
      });
    });
  });
});
