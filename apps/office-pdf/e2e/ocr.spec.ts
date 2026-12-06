// Port of apps/tesseract/src/test/tesseract.spec.ts to the versioned API, plus OCR of a scanned
// PDF. The images are the tesseract app's test assets.
import { describe, expect, it } from 'bun:test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { currentArch } from '@riwi/docker';
import { useTestContainer } from '@riwi/test/bun';
import { testRequest } from '@riwi/test/request';
import { asset, containerPort, image } from './helpers';

const tesseractAsset = (name: string) =>
  resolve(dirname(fileURLToPath(import.meta.url)), '../../tesseract/src/test/assets', name);

const expectText =
  "Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has been the industry's standard dummy text ever since the 1500s, when an unknown printer took a galley of type and scrambled it to make a type specimen book. It has survived not only five centuries, but also the leap into electronic typesetting, remaining essentially unchanged. It was popularised in the 1960s with the release of Letraset sheets containing Lorem Ipsum passages, and more recently with desktop publishing software like Aldus PageMaker including versions of Lorem Ipsum.";

/** Share of the expected words found at their place: OCR is allowed a few misreadings. */
function accuracy(text: string) {
  const got = text.split(/\s+/).filter(Boolean);
  const want = expectText.split(/\s+/);
  return want.filter((word, i) => got[i] === word).length / want.length;
}

describe('office-pdf', () => {
  [currentArch()].forEach((arch) => {
    describe(`arch: ${arch} - ocr`, () => {
      const setup = useTestContainer({
        image: image(arch),
        containerPort,
        hook: (container) => container.withStartupTimeout(30_000),
      });

      ['jpg', 'png', 'webp', 'gif', 'tiff'].forEach((type) => {
        it(`should convert ${type} to text`, async () => {
          const [response, text] = await testRequest({
            method: 'POST',
            host: 'localhost',
            port: setup.port,
            path: '/v1/image-to-text',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            file: tesseractAsset(`dummy_image.${type}`),
          });

          expect(response.statusCode).toBe(200);
          expect(accuracy(text)).toBeGreaterThan(0.9);
        });
      });

      it('should answer lines with boxes as JSON', async () => {
        const [response, text] = await testRequest({
          method: 'POST',
          host: 'localhost',
          port: setup.port,
          path: '/v1/image-to-text?format=json',
          file: tesseractAsset('dummy_image.png'),
        });

        expect(response.statusCode).toBe(200);
        const { lines } = JSON.parse(text);
        expect(lines.length).toBeGreaterThan(3);
        expect(lines[0].text.startsWith('Lorem')).toBeTruthy();
        expect(typeof lines[0].bbox.width).toBe('number');
      });

      it('should read a scanned PDF', async () => {
        const [response, text] = await testRequest({
          method: 'POST',
          host: 'localhost',
          port: setup.port,
          path: '/v1/pdf-ocr-to-text',
          headers: { 'Content-Type': 'application/pdf' },
          file: asset('scanned.pdf'),
        });

        expect(response.statusCode).toBe(200);
        expect(text.endsWith('\f')).toBeTruthy();
        expect(accuracy(text)).toBeGreaterThan(0.9);
      });
    });
  });
});
