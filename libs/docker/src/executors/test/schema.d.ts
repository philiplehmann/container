export interface DockerTestExecutorSchema {
  tag: string;
  file: string;
  exportStage?: string;
  exportDir?: string;
}
