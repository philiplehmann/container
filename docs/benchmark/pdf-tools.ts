// Benchmark office-pdf PDF tools vs the poppler-server and pdftk images.
// Usage: bun docs/benchmark/pdf-tools.ts

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { $ } from 'bun';

const ROOT = resolve(import.meta.dir, '../..');
const asset = (f: string) => new Uint8Array(readFileSync(resolve(ROOT, 'apps/office-pdf/tests/assets', f)));
const LIMITS = ['--cpus=4', '--memory=4g'];
const SEQ = 20;
const CONC_TOTAL = 40;
const CONC = 8;

const containers = {
  'office-pdf': { image: process.env.OFFICE_IMAGE ?? 'philiplehmann/office-pdf:latest', port: 3201, prefix: '/v1' },
  poppler: { image: 'philiplehmann/poppler-server:latest', port: 3202, prefix: '' },
  pdftk: { image: 'philiplehmann/pdftk:latest', port: 3203, prefix: '' },
} as const;
type Name = keyof typeof containers;

const ops: { op: string; path: string; file: string; vs: Name; check: (b: Uint8Array) => boolean }[] = [
  { op: 'pdf-to-text', path: '/pdf-to-text', file: 'dummy.pdf', vs: 'poppler', check: (b) => b.length > 10 },
  { op: 'pdf-to-html', path: '/pdf-to-html', file: 'dummy.pdf', vs: 'poppler', check: (b) => b.length > 10 },
  { op: 'compress', path: '/compress', file: 'uncompressed.pdf', vs: 'pdftk', check: isPdf },
  { op: 'uncompress', path: '/uncompress', file: 'compressed.pdf', vs: 'pdftk', check: isPdf },
  { op: 'data/fields', path: '/data/fields', file: 'form.pdf', vs: 'pdftk', check: (b) => b[0] === 0x5b },
  {
    op: 'form/fill',
    path: '/form/fill?Name=Jane%20Doe&Address=Main%20St%201',
    file: 'form.pdf',
    vs: 'pdftk',
    check: isPdf,
  },
  { op: 'encrypt', path: '/encrypt?password=secret', file: 'dummy.pdf', vs: 'pdftk', check: isPdf },
];

function isPdf(b: Uint8Array) {
  return new TextDecoder().decode(b.subarray(0, 5)) === '%PDF-';
}
const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
};

async function call(name: Name, path: string, body: Uint8Array<ArrayBuffer>) {
  const c = containers[name];
  const t0 = performance.now();
  const res = await fetch(`http://127.0.0.1:${c.port}${c.prefix}${path}`, {
    method: 'POST',
    body,
    headers: { 'content-type': 'application/pdf' },
  });
  const b = new Uint8Array(await res.arrayBuffer());
  return { ms: performance.now() - t0, status: res.status, body: b };
}

for (const [name, c] of Object.entries(containers)) {
  await $`docker rm -f bench-${name}`.quiet().nothrow();
  await $`docker run -d --name bench-${name} ${LIMITS} -p ${c.port}:3000 ${c.image}`.quiet();
}
for (const c of Object.values(containers)) {
  while (
    !(await fetch(`http://127.0.0.1:${c.port}/health/readiness`).then(
      (r) => r.ok,
      () => false,
    ))
  )
    await Bun.sleep(100);
}

type Timing = { p50: number; p95: number; rps: number } | { error: string };
type Row = { op: string; file: string; vs: Name } & Partial<Record<Name, Timing>>;
const rows: Row[] = [];
for (const o of ops) {
  const body = asset(o.file);
  const row: Row = { op: o.op, file: o.file, vs: o.vs };
  for (const name of ['office-pdf', o.vs] as Name[]) {
    const first = await call(name, o.path, body);
    if (first.status !== 200 || !o.check(first.body)) {
      row[name] = { error: `${first.status} ${new TextDecoder().decode(first.body.subarray(0, 120))}` };
      continue;
    }
    await call(name, o.path, body);
    const seq: number[] = [];
    for (let i = 0; i < SEQ; i++) seq.push((await call(name, o.path, body)).ms);
    let next = 0;
    const t0 = performance.now();
    await Promise.all(
      Array.from({ length: CONC }, async () => {
        while (next < CONC_TOTAL) {
          next++;
          await call(name, o.path, body);
        }
      }),
    );
    const wall = performance.now() - t0;
    row[name] = {
      p50: Math.round(pct(seq, 50) * 10) / 10,
      p95: Math.round(pct(seq, 95) * 10) / 10,
      rps: Math.round(CONC_TOTAL / (wall / 1000)),
    };
  }
  console.error(JSON.stringify(row));
  rows.push(row);
}

for (const name of Object.keys(containers)) await $`docker rm -f bench-${name}`.quiet().nothrow();
writeFileSync(resolve(import.meta.dir, 'results-pdf-tools.json'), JSON.stringify(rows, null, 2));
