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

`appVersion` is the image version the chart deploys. A new patch version of the chart is published
whenever the chart or its image version changes, and every published version stays available
(`helm search repo philiplehmann/nx-cache-server --versions`), so `--version` pins are safe.

## Ports

| Name | Port | Description |
| --- | --- | --- |
| `http` | 3000 | Nx remote cache API |

Health checks: `/health` (startup and liveness), `/health` (readiness).

## Environment

Set with `env` (name: value); the image defaults are:

| Variable | Default | Description |
| --- | --- | --- |
| `AWS_REGION` | `auto-discovery` | AWS region, unless the bucket sets `region` |
| `S3_TIMEOUT` | `30` | S3 operation timeout in seconds |

## Configuration file

The chart renders `config` into a ConfigMap mounted at `/nx-cache-server/config.yaml` (or uses
`existingConfigMap`). Secrets stay out of the ConfigMap: reference them by environment variable name
(`accessTokenEnv`, `accessKeyIdEnv`, `secretAccessKeyEnv`) and provide the values with `secretEnv`
or `existingSecret`.

```yaml
# values.yaml
config:
  buckets:
    - name: production
      bucketName: my-nx-cache
      region: eu-central-1
  serviceAccessTokens:
    - name: ci
      bucket: production
      prefix: /ci
      accessTokenEnv: CI_ACCESS_TOKEN
existingSecret: nx-cache-tokens # kubectl create secret generic nx-cache-tokens --from-literal=CI_ACCESS_TOKEN=…
```

On EKS, use IAM roles for service accounts instead of keys:
`serviceAccount.annotations."eks.amazonaws.com/role-arn"`.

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
