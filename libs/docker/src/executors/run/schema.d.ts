export interface DockerRunExecutorSchema {
  image: string;
  file: string;
  port: string[] | string;
  platform?: 'arm64' | 'amd64';
  buildContexts?: Record<string, string>;
}
