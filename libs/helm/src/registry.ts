// Minimal read-only OCI distribution client for Helm charts: tags, chart layer digests and blobs.

export const defaultOciRepository = 'oci://ghcr.io/philiplehmann/charts';
const chartLayer = 'application/vnd.cncf.helm.chart.content.v1.tar+gzip';

export const parseOciRepository = (repository: string) => {
  const match = /^oci:\/\/([^/]+)\/(.+?)\/?$/.exec(repository);
  if (!match) throw new Error(`${repository} is not an oci:// repository`);
  return { registry: match[1] as string, namespace: match[2] as string };
};

/** `Bearer realm="…",service="…"` → { realm, service } */
export const parseChallenge = (header: string) =>
  Object.fromEntries([...header.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1] as string, m[2] as string]));

const fetchOk = async (url: string, init?: RequestInit) => {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`GET ${url}: ${response.status}`);
  return response;
};

/** Pull token for `name` from the registry's WWW-Authenticate challenge, anonymous or with `password`. */
const pullHeaders = async (registry: string, name: string, password?: string): Promise<Record<string, string>> => {
  const probe = await fetch(`https://${registry}/v2/`);
  const challenge = probe.headers.get('www-authenticate');
  if (probe.ok || !challenge) return {};
  const { realm, service } = parseChallenge(challenge);
  if (!realm) throw new Error(`no realm in ${registry}'s challenge: ${challenge}`);
  const url = new URL(realm);
  if (service) url.searchParams.set('service', service);
  url.searchParams.set('scope', `repository:${name}:pull`);
  const headers: Record<string, string> = password
    ? { Authorization: `Basic ${Buffer.from(`token:${password}`).toString('base64')}` }
    : {};
  const body = (await (await fetchOk(url.toString(), { headers })).json()) as { token?: string; access_token?: string };
  const token = body.token ?? body.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export type ChartTag = { tag: string; digest: string };

/**
 * A chart's tags in the registry that `filter` accepts, with the digest of each one's chart .tgz
 * (the layer is the packaged file byte for byte). Empty when the chart was never pushed.
 */
export const chartTags = async (
  repository: string,
  chart: string,
  { filter = () => true, password }: { filter?: (tag: string) => boolean; password?: string } = {},
) => {
  const { registry, namespace } = parseOciRepository(repository);
  const name = `${namespace}/${chart}`;
  const headers = await pullHeaders(registry, name, password);

  const tagsResponse = await fetch(`https://${registry}/v2/${name}/tags/list?n=10000`, { headers });
  if (tagsResponse.status === 404) return { tags: [] as ChartTag[], download: async () => new ArrayBuffer(0) };
  if (!tagsResponse.ok) throw new Error(`GET ${name} tags: ${tagsResponse.status}`);
  const all = ((await tagsResponse.json()) as { tags?: string[] }).tags ?? [];

  const tags: ChartTag[] = [];
  for (const tag of all.filter(filter)) {
    const manifest = (await (
      await fetchOk(`https://${registry}/v2/${name}/manifests/${tag}`, {
        headers: { ...headers, Accept: 'application/vnd.oci.image.manifest.v1+json' },
      })
    ).json()) as { layers?: { mediaType: string; digest: string }[] };
    const layer = manifest.layers?.find((l) => l.mediaType === chartLayer);
    if (layer) tags.push({ tag, digest: layer.digest });
  }

  const download = async (digest: string) =>
    (await fetchOk(`https://${registry}/v2/${name}/blobs/${digest}`, { headers })).arrayBuffer();
  return { tags, download };
};
