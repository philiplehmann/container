import type { DockerPlatform } from '../../docker-helper';

export interface DockerBuildExecutorSchema {
  platforms: DockerPlatform[];
  tags: string[];
  file: string;
  versionSource?: 'env' | 'packageJson' | 'cargoToml' | 'custom';
  versionSourceEnv?: string;
  versionSourcePackage?: string;
  versionFormat?: string;
  sbom?: boolean;
  provenance?: boolean;
  labels?: Record<string, string>;
  metadataFile?: string;
  buildContexts?: Record<string, string>;
}
