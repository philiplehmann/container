import type { DockerPlatform } from '../../docker-helper';

export interface DockerCargoExecutorSchema {
  file: string;
  tag: string;
  arch: DockerPlatform;
  bin: string[];
  outputPath: string;
  builderStage?: string;
  profile?: string;
  cargoArgs?: string[];
}
