// Benchmark office-pdf vs unoserver (daemon /convert, per-file /direct).
// Usage: bun docs/benchmark/convert.ts

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { PDF } from '@libpdf/core';
import { $ } from 'bun';

const ROOT = resolve(import.meta.dir, '../..');
const OUT = resolve(ROOT, 'tmp/bench/out');
mkdirSync(OUT, { recursive: true });

const OFFICE_IMAGE = process.env.OFFICE_IMAGE ?? 'philiplehmann/office-pdf:latest';
const UNO_IMAGE = process.env.UNO_IMAGE ?? 'philiplehmann/unoserver:latest';
const LIMITS = ['--cpus=4', '--memory=4g'];
const SEQ = Number(process.env.SEQ ?? 20);
const CONC_TOTAL = Number(process.env.CONC_TOTAL ?? 40);
const CONCURRENCY = [1, 4, 8];
const TIMEOUT_MS = 180_000;

type Target = { name: string; container: string; image: string; port: number; path: string; env: string[] };
const targets: Target[] = [
  { name: 'office-pdf', container: 'bench-office-pdf', image: OFFICE_IMAGE, port: 3101, path: '/v1/convert', env: [] },
  { name: 'uno-daemon', container: 'bench-uno-daemon', image: UNO_IMAGE, port: 3102, path: '/convert', env: [] },
  {
    name: 'uno-direct',
    container: 'bench-uno-direct',
    image: UNO_IMAGE,
    port: 3103,
    path: '/direct',
    env: ['-e', 'UNOSERVER_DIRECT_ONLY=true'],
  },
];

const files = ['dummy.docx', 'dummy.pptx', 'VorlageBusinessplan.doc'].map((f) => ({
  name: f,
  data: new Uint8Array(readFileSync(resolve(ROOT, 'apps/unoserver/src/test/assets', f))),
}));

// ---------- helpers ----------
const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
};
const stats = (xs: number[]) => ({
  n: xs.length,
  min: Math.min(...xs),
  p50: pct(xs, 50),
  p95: pct(xs, 95),
  max: Math.max(...xs),
  mean: xs.reduce((a, b) => a + b, 0) / xs.length,
});
const r = (n: number) => Math.round(n);

const parseMem = (s: string) => {
  const m = s.trim().match(/^([\d.]+)\s*([KMG]i?B|B)/);
  if (!m) return 0;
  const mult: Record<string, number> = {
    B: 1 / 1024 / 1024,
    KiB: 1 / 1024,
    MiB: 1,
    GiB: 1024,
    KB: 1 / 1000,
    MB: 1,
    GB: 1000,
  };
  return Number(m[1]) * (mult[m[2]] ?? 1);
};

// Background memory sampler: peak MiB per container while running.
class MemSampler {
  peak: Record<string, number> = {};
  private running = false;
  private loop?: Promise<void>;
  start(containers: string[]) {
    this.peak = Object.fromEntries(containers.map((c) => [c, 0]));
    this.running = true;
    this.loop = (async () => {
      while (this.running) {
        const out = await $`docker stats --no-stream --format ${'{{.Name}};{{.MemUsage}}'} ${containers}`
          .quiet()
          .nothrow()
          .text();
        for (const line of out.trim().split('\n')) {
          const [name, usage] = line.split(';');
          if (name && usage) this.peak[name] = Math.max(this.peak[name] ?? 0, parseMem(usage.split('/')[0]));
        }
        await Bun.sleep(300);
      }
    })();
  }
  async stop() {
    this.running = false;
    await this.loop;
    return this.peak;
  }
}

async function memNow(container: string) {
  const out = await $`docker stats --no-stream --format ${'{{.MemUsage}}'} ${container}`.quiet().text();
  return parseMem(out.split('/')[0]);
}

type Result = { ms: number; ok: boolean; status: number; bytes: number; body?: Uint8Array; error?: string };

async function convert(t: Target, file: { name: string; data: Uint8Array<ArrayBuffer> }): Promise<Result> {
  const start = performance.now();
  try {
    const res = await fetch(`http://127.0.0.1:${t.port}${t.path}`, {
      method: 'POST',
      body: file.data,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = new Uint8Array(await res.arrayBuffer());
    const ms = performance.now() - start;
    const ok = res.status === 200 && new TextDecoder().decode(body.subarray(0, 5)) === '%PDF-';
    return {
      ms,
      ok,
      status: res.status,
      bytes: body.length,
      body,
      error: ok ? undefined : new TextDecoder().decode(body.subarray(0, 200)),
    };
  } catch (e) {
    return { ms: performance.now() - start, ok: false, status: 0, bytes: 0, error: String(e) };
  }
}

async function startContainer(t: Target) {
  await $`docker rm -f ${t.container}`.quiet().nothrow();
  const t0 = performance.now();
  await $`docker run -d --name ${t.container} ${LIMITS} -p ${t.port}:3000 ${t.env} ${t.image}`.quiet();
  while (true) {
    try {
      const res = await fetch(`http://127.0.0.1:${t.port}/health/readiness`, { signal: AbortSignal.timeout(1000) });
      if (res.ok) break;
    } catch {}
    if (performance.now() - t0 > 180_000) throw new Error(`${t.name} not ready after 180s`);
    await Bun.sleep(50);
  }
  return performance.now() - t0;
}

// ---------- run ----------
type Concurrent = { wallMs: number; rps: number; p50: number; p95: number; failures: number; errors: string[] };
type FileResult = {
  firstMs: number;
  pages?: number | string;
  outKiB?: number;
  firstError?: string;
  sequential: ReturnType<typeof stats> & { failures: number };
  concurrent: Record<number, Concurrent>;
  peakMiB: number;
};
type TargetResult = {
  image: string;
  imageMiB: number;
  coldStartMs: number;
  idleMiB: number;
  /** Memory 15 s after the last request (allocator trims, idle threads exit), `null` if the container died. */
  idleAfterMiB: number | null;
  files: Record<string, FileResult>;
};
const results: { meta: Record<string, unknown>; targets: Record<string, TargetResult> } = {
  meta: { OFFICE_IMAGE, UNO_IMAGE, LIMITS, SEQ, CONC_TOTAL, date: new Date().toISOString() },
  targets: {},
};

for (const t of targets) {
  const size = Number((await $`docker image inspect -f ${'{{.Size}}'} ${t.image}`.text()).trim()) / 1024 / 1024;
  console.error(`\n=== ${t.name} (${t.image}) ===`);
  const coldStartMs = await startContainer(t);
  await Bun.sleep(2000);
  const idleMem = await memNow(t.container);
  console.error(`ready in ${r(coldStartMs)} ms, idle ${r(idleMem)} MiB`);
  const tr: TargetResult = {
    image: t.image,
    imageMiB: r(size),
    coldStartMs: r(coldStartMs),
    idleMiB: r(idleMem),
    idleAfterMiB: null,
    files: {},
  };
  results.targets[t.name] = tr;

  for (const file of files) {
    const fr: FileResult = {
      firstMs: 0,
      sequential: { n: 0, min: 0, p50: 0, p95: 0, max: 0, mean: 0, failures: 0 },
      concurrent: {},
      peakMiB: 0,
    };
    tr.files[file.name] = fr;
    const sampler = new MemSampler();
    sampler.start([t.container]);

    // first request + warm-up
    const first = await convert(t, file);
    fr.firstMs = r(first.ms);
    if (first.ok && first.body) {
      writeFileSync(resolve(OUT, `${t.name}-${basename(file.name)}.pdf`), first.body);
      try {
        fr.pages = (await PDF.load(first.body)).getPages().length;
      } catch (e) {
        fr.pages = `err: ${e}`;
      }
      fr.outKiB = r(first.bytes / 1024);
    } else {
      fr.firstError = `${first.status} ${first.error}`;
    }
    await convert(t, file);

    // sequential
    const seq: Result[] = [];
    for (let i = 0; i < SEQ; i++) seq.push(await convert(t, file));
    fr.sequential = { ...stats(seq.map((x) => x.ms)), failures: seq.filter((x) => !x.ok).length };
    console.error(
      `${file.name}: seq p50 ${r(fr.sequential.p50)} ms, p95 ${r(fr.sequential.p95)} ms, fail ${fr.sequential.failures}`,
    );

    // concurrent
    for (const c of CONCURRENCY) {
      let next = 0;
      const lat: Result[] = [];
      const t0 = performance.now();
      await Promise.all(
        Array.from({ length: c }, async () => {
          while (next < CONC_TOTAL) {
            next++;
            lat.push(await convert(t, file));
          }
        }),
      );
      const wall = performance.now() - t0;
      const s = stats(lat.map((x) => x.ms));
      fr.concurrent[c] = {
        wallMs: r(wall),
        rps: Number((CONC_TOTAL / (wall / 1000)).toFixed(2)),
        p50: r(s.p50),
        p95: r(s.p95),
        failures: lat.filter((x) => !x.ok).length,
        errors: [...new Set(lat.filter((x) => !x.ok).map((x) => `${x.status} ${x.error?.slice(0, 120)}`))].slice(0, 3),
      };
      console.error(
        `  c=${c}: ${fr.concurrent[c].rps} req/s, p50 ${fr.concurrent[c].p50} ms, fail ${fr.concurrent[c].failures}`,
      );
    }
    fr.peakMiB = r((await sampler.stop())[t.container]);
  }

  await Bun.sleep(15_000);
  // A stopped container reports 0 B.
  const idleAfter = await memNow(t.container).catch(() => 0);
  tr.idleAfterMiB = idleAfter > 0 ? r(idleAfter) : null;
  console.error(`idle 15 s after the load: ${tr.idleAfterMiB ?? 'n/a'} MiB`);

  await $`docker rm -f ${t.container}`.quiet().nothrow();
}

writeFileSync(resolve(import.meta.dir, 'results-convert.json'), JSON.stringify(results, null, 2));

// ---------- markdown ----------
const names = targets.map((t) => t.name);
const lines: string[] = [];
lines.push('## Container', '', `| | ${names.join(' | ')} |`, `|---|${names.map(() => '---:').join('|')}|`);
for (const [label, key] of [
  ['image size (MiB)', 'imageMiB'],
  ['cold start → ready (ms)', 'coldStartMs'],
  ['idle memory (MiB)', 'idleMiB'],
  ['idle memory 15 s after the load (MiB)', 'idleAfterMiB'],
] as const) {
  lines.push(`| ${label} | ${names.map((n) => results.targets[n][key] ?? 'n/a').join(' | ')} |`);
}
for (const file of files) {
  lines.push('', `## ${file.name}`, '', `| | ${names.join(' | ')} |`, `|---|${names.map(() => '---:').join('|')}|`);
  const f = (n: string) => results.targets[n].files[file.name];
  const row = (label: string, fn: (x: FileResult) => string | number | undefined) =>
    lines.push(`| ${label} | ${names.map((n) => fn(f(n))).join(' | ')} |`);
  row('first request (ms)', (x) => x.firstMs);
  row(`sequential p50 (ms, n=${SEQ})`, (x) => r(x.sequential.p50));
  row('sequential p95 (ms)', (x) => r(x.sequential.p95));
  row('sequential min / max (ms)', (x) => `${r(x.sequential.min)} / ${r(x.sequential.max)}`);
  for (const c of CONCURRENCY) {
    row(`c=${c} throughput (req/s)`, (x) => x.concurrent[c].rps);
    row(`c=${c} p50 / p95 (ms)`, (x) => `${x.concurrent[c].p50} / ${x.concurrent[c].p95}`);
  }
  row(
    'failures (seq + conc)',
    (x) => x.sequential.failures + CONCURRENCY.reduce((a, c) => a + x.concurrent[c].failures, 0),
  );
  row('peak memory (MiB)', (x) => x.peakMiB);
  row('output pages / KiB', (x) => `${x.pages} / ${x.outKiB}`);
}
const md = lines.join('\n');
writeFileSync(resolve(import.meta.dir, 'results-convert.md'), md);
console.log(md);
