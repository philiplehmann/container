/**
 * The chart versions of a release, like the image tags of @riwi/docker (createTags) without the
 * -<build> variants of the short ones: 1.2.3 and build 42 → 1, 1.2, 1.2.3, 1.2.3-42.
 */
export const chartVersions = (version: string, build: string) => {
  if (!/^\d+(\.\d+)*$/.test(version)) throw new Error(`image version ${version} is not numeric (1.2.3)`);
  if (!/^\d+$/.test(build)) throw new Error(`build number ${build} is not numeric`);
  const parts = version.split('.');
  return [...parts.map((_, index) => parts.slice(0, index + 1).join('.')), `${version}-${build}`];
};

/** MAJOR.MINOR.PATCH with an optional pre-release: the versions a Helm HTTP repository index lists. */
export const isFullVersion = (version: string) => /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version);
