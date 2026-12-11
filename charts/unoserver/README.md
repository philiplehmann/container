# unoserver

unoserver: office documents to PDF and images with LibreOffice, behind an HTTP API.

Image: [`philiplehmann/unoserver`](https://hub.docker.com/r/philiplehmann/unoserver) · Source: [apps/unoserver](https://github.com/philiplehmann/container/tree/main/apps/unoserver) · Docs: https://philiplehmann.github.io/container/office-pdf/

## Install

```bash
helm repo add philiplehmann https://philiplehmann.github.io/container/charts
helm repo update
helm install unoserver philiplehmann/unoserver
helm test unoserver
```

Or from the OCI registry, without adding a repository:

```bash
helm install unoserver oci://ghcr.io/philiplehmann/charts/unoserver
```

## Versions

`appVersion` is the image version the chart deploys, and the chart version follows it: every image
build publishes the chart as `1.2.3-<build>` (immutable) and moves `1.2.3` to it; the OCI registry
also has the tags `1` and `1.2`. A chart change without a new image version publishes a new build.
Every `-<build>` version stays available (`helm search repo philiplehmann/unoserver --versions --devel`),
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
| `UNOSERVER_DIRECT_ONLY` | `false` | start LibreOffice per file instead of keeping it running |
| `UNOSERVER_FS_ENABLE` | `false` | enables `POST /direct-fs` |
| `UNOSERVER_FS_INPUT_ROOT` | `/data/in` | `/direct-fs` input root (mount a volume) |
| `UNOSERVER_FS_OUTPUT_ROOT` | `/data/out` | `/direct-fs` output root (mount a volume) |
| `UNOSERVER_PROCESS_ENABLED` | `false` | enables the `/processes` endpoints |
| `UNOSERVER_PROCESS_RETENTION_MS` | `3600000` | how long finished jobs stay listed |
| `UNOSERVER_PROCESS_MAX_COMPLETED` | `1000` | how many finished jobs stay listed |

## Values

| Key | Default | Description |
| --- | --- | --- |
| `replicaCount` | `1` | Pods, when autoscaling is off |
| `image.repository` | `philiplehmann/unoserver` | Image |
| `image.tag` | appVersion | Image tag |
| `image.digest` | `""` | Pin by digest instead of tag |
| `ports` | see values.yaml | Container ports, all exposed by the Service |
| `service.type` | `ClusterIP` | Service type |
| `ingress.enabled` | `false` | Create an Ingress to `ingress.port` |
| `resources` | requests 250m / 512Mi, limit 2Gi | Container resources |
| `autoscaling.enabled` | `false` | HorizontalPodAutoscaler |
| `podDisruptionBudget.enabled` | `false` | PodDisruptionBudget |
| `env` | `{}` | Environment variables |
| `extraEnv`, `envFrom` | `[]` | More environment, from ConfigMaps or Secrets |
| `volumes`, `volumeMounts` | `[]` | Extra volumes |
| `podSecurityContext`, `securityContext` | non-root uid 1000, no capabilities | Security contexts |

All values with comments: [values.yaml](values.yaml).
