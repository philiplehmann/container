export interface BunBuildExecutorSchema {
  entrypoints: string[];
  assets?: string[];
  outdir: string;
  target: 'bun' | 'node' | 'browser';
  format: 'esm' | 'cjs' | 'iife';
  packages: 'bundle' | 'external';
  tsConfig?: string;
  define?: Record<string, string>;
  generatePackageJson?: boolean;
}
