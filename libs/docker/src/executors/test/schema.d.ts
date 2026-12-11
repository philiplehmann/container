export interface DockerTestExecutorSchema {
  tag: string;
  file: string;
  buildContexts?: Record<string, string>;
}
