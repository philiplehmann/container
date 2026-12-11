export interface HelmReleaseExecutorSchema {
  app: string;
  versionTarget?: string;
  chart?: string;
  build?: string | number;
  push?: boolean;
  repository?: string;
  outputPath?: string;
}
