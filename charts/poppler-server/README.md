# poppler-server

poppler-server: REST API for poppler (PDF to text and PDF to HTML).

Image: [`philiplehmann/poppler-server`](https://hub.docker.com/r/philiplehmann/poppler-server) · Source: [apps/poppler](https://github.com/philiplehmann/container/tree/main/apps/poppler) · Docs: https://philiplehmann.github.io/container/office-pdf/

## Install

```bash
helm repo add philiplehmann https://philiplehmann.github.io/container/charts
helm repo update
helm install poppler-server philiplehmann/poppler-server
helm test poppler-server
```

Or from the OCI registry, without adding a repository:

```bash
helm install poppler-server oci://ghcr.io/philiplehmann/charts/poppler-server
```

## Versions

`appVersion` is the image version the chart deploys, and the chart version follows it: every image
build publishes the chart as `1.2.3-<build>` (immutable) and moves `1.2.3` to it; the OCI registry
also has the tags `1` and `1.2`. A chart change without a new image version publishes a new build.
Every `-<build>` version stays available (`helm search repo philiplehmann/poppler-server --versions --devel`),
so pin one of those for reproducible installs.

## Ports

| Name | Port | Description |
| --- | --- | --- |
| `http` | 3000 | HTTP API |

Health checks: `/health/liveness` (startup and liveness), `/health/readiness` (readiness).

## Environment

Set with `env` (name: value); the image defaults are:

| Variable | Default | Description |
| --- | --- | --- |
| `POPPLER_PROCESS_ENABLED` | `false` | enables the `/processes` endpoints |
| `POPPLER_PROCESS_RETENTION_MS` | `3600000` | how long finished jobs stay listed |
| `POPPLER_PROCESS_MAX_COMPLETED` | `1000` | how many finished jobs stay listed |

## Values

| Key | Default | Description |
| --- | --- | --- |
| `replicaCount` | `1` | Pods, when autoscaling is off |
| `image.repository` | `philiplehmann/poppler-server` | Image |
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
