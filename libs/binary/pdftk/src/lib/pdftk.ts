import { spawn } from 'node:child_process';

export interface PdftkOptions {
  binary?: string;
}

export function pdftk(args: string[], { binary = 'pdftk' }: PdftkOptions = {}) {
  // The distroless Docker image has no shell for a `pdftk` wrapper script, so it sets the jar to run.
  if (process.env.PDFTK_JAR && binary === 'pdftk') {
    return spawn('java', ['-jar', process.env.PDFTK_JAR, ...args]);
  }
  return spawn(binary, args);
}
