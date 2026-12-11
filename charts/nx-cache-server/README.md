# nx-cache-server

nx-cache-server: self-hosted Nx remote cache that stores artifacts in S3 or S3-compatible storage.

Image: [`philiplehmann/nx-cache-server`](https://hub.docker.com/r/philiplehmann/nx-cache-server) · Source: [apps/nx-cache-server](https://github.com/philiplehmann/container/tree/main/apps/nx-cache-server) · Docs: https://philiplehmann.github.io/container/nx-cache-server/

## Install

```bash
helm repo add philiplehmann https://philiplehmann.github.io/container/charts
helm repo update
helm install nx-cache-server philiplehmann/nx-cache-server
helm test nx-cache-server
```

Or from the OCI registry, without adding a repository:

```bash
helm install nx-cache-server oci://ghcr.io/philiplehmann/charts/nx-cache-server
```

## Versions

`appVersion` is the image version the chart deploys, and the chart version follows it: every image
build publishes the chart as `1.2.3-<build>` (immutable) and moves `1.2.3` to it; the OCI registry
also has the tags `1` and `1.2`. A chart change without a new image version publishes a new build.
Every `-<build>` version stays available (`helm search repo philiplehmann/nx-cache-server --versions --devel`),
so pin one of those for reproducible installs.

## Ports

| Name | Port | Description |
| --- | --- | --- |
| `http` | 3000 | Nx remote cache API |

Health checks: `/health` (startup and liveness), `/health` (readiness).

## Environment

Everything is set in the configuration file; region and S3 timeout are per bucket (`region`,
`timeout` in seconds, default `30`). Besides the variables the config names (`…Env`), the server reads:

| Variable | Default | Description |
| --- | --- | --- |
| `DEBUG` | `false` | Debug logging (or `debug: true` in the config) |
| `SSL_CERT_FILE` | - | CA bundle for the S3 endpoint, unless a bucket sets `tlsCaFile` |
| `NX_CACHE_SERVER_INSECURE_TLS` | - | Skip TLS verification for S3, unless a bucket sets `insecureTls` |

Set them with `env` (name: value).

## Configuration file

The chart renders `config` into a ConfigMap mounted at `/nx-cache-server/config.yaml` (or uses
`existingConfigMap`). Secrets stay out of the ConfigMap: reference them by environment variable name
(`accessTokenEnv`, `accessKeyIdEnv`, `secretAccessKeyEnv`) and provide the values with `secretEnv`
or `existingSecret`.

Every bucket needs `endpointUrl` and a static access key, also on AWS. The server does not use the
AWS credential chain, so IAM roles for service accounts (IRSA), EKS Pod Identity or instance
profiles do not work: create an access key for the bucket and put it into the Secret.

```yaml
# values.yaml
config:
  buckets:
    - name: production
      bucketName: my-nx-cache
      region: eu-central-1
      endpointUrl: https://s3.eu-central-1.amazonaws.com
      accessKeyIdEnv: AWS_ACCESS_KEY_ID
      secretAccessKeyEnv: AWS_SECRET_ACCESS_KEY
      timeout: 30
  serviceAccessTokens:
    - name: ci
      bucket: production
      prefix: /ci
      accessTokenEnv: CI_ACCESS_TOKEN
existingSecret: nx-cache-secrets
```

```bash
kubectl create secret generic nx-cache-secrets \
  --from-literal=CI_ACCESS_TOKEN=… \
  --from-literal=AWS_ACCESS_KEY_ID=… \
  --from-literal=AWS_SECRET_ACCESS_KEY=…
```

For MinIO, Garage and other S3-compatible storage, set `endpointUrl` to their URL and
`forcePathStyle: true`.

## Values

| Key | Default | Description |
| --- | --- | --- |
| `replicaCount` | `1` | Pods, when autoscaling is off |
| `image.repository` | `philiplehmann/nx-cache-server` | Image |
| `image.tag` | appVersion | Image tag |
| `image.digest` | `""` | Pin by digest instead of tag |
| `ports` | see values.yaml | Container ports, all exposed by the Service |
| `service.type` | `ClusterIP` | Service type |
| `ingress.enabled` | `false` | Create an Ingress to `ingress.port` |
| `resources` | requests 50m / 64Mi, limit 512Mi | Container resources |
| `autoscaling.enabled` | `false` | HorizontalPodAutoscaler |
| `podDisruptionBudget.enabled` | `false` | PodDisruptionBudget |
| `env` | `{}` | Environment variables |
| `extraEnv`, `envFrom` | `[]` | More environment, from ConfigMaps or Secrets |
| `volumes`, `volumeMounts` | `[]` | Extra volumes |
| `podSecurityContext`, `securityContext` | non-root uid 1000, no capabilities | Security contexts |

All values with comments: [values.yaml](values.yaml).
