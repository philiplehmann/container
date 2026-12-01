# Benchmark

The numbers on the [project page](https://philiplehmann.github.io/container/#benchmark), with the scripts that produced them.

| file                                                                        | what                                                                                                 |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [`convert.ts`](convert.ts)                                                  | office-pdf `/v1/convert` against unoserver `/convert` (LibreOffice running) and `/direct` (per file) |
| [`pdf-tools.ts`](pdf-tools.ts)                                              | office-pdf PDF tools against the poppler-server and pdftk images                                     |
| [`results-convert.json`](results-convert.json), [`.md`](results-convert.md) | raw results of `convert.ts`                                                                          |
| [`results-pdf-tools.json`](results-pdf-tools.json)                          | raw results of `pdf-tools.ts`                                                                        |

## Run it

Needs Docker and Bun; the test files are the fixtures under `apps/*/tests/assets` and `apps/unoserver/src/test/assets`.

```bash
docker pull philiplehmann/office-pdf philiplehmann/unoserver philiplehmann/pdftk philiplehmann/poppler-server
bun docs/benchmark/convert.ts     # ~10 minutes, mostly the LibreOffice-per-file runs
bun docs/benchmark/pdf-tools.ts   # ~1 minute
```

`OFFICE_IMAGE`, `UNO_IMAGE`, `SEQ` and `CONC_TOTAL` override the images and request counts of `convert.ts`. Each
container gets 4 CPUs and 4 GB of memory; the converted PDFs land in `tmp/bench/out` for comparison.

## Recorded run

1 December 2026, `:latest` images (unoserver with LibreOffice 26.8.3), Apple silicon (arm64), Docker Desktop.

The unoserver image's `/convert` (LibreOffice running) failed on `VorlageBusinessplan.doc`: the first request answered
200 with an empty body and the server stopped accepting connections, so that row of `results-convert.json` holds
connection errors, not timings.
