# office-pdf

office-pdf: Word, PowerPoint and Excel to PDF and images, PDF tools and OCR in one Rust HTTP server, without LibreOffice.

Image: [`philiplehmann/office-pdf`](https://hub.docker.com/r/philiplehmann/office-pdf) · Source: [apps/office-pdf](https://github.com/philiplehmann/container/tree/main/apps/office-pdf) · Docs: https://philiplehmann.github.io/container/office-pdf/

## Install

```bash
helm repo add philiplehmann https://philiplehmann.github.io/container/charts
helm repo update
helm install office-pdf philiplehmann/office-pdf
helm test office-pdf
```

Or from the OCI registry, without adding a repository:

```bash
helm install office-pdf oci://ghcr.io/philiplehmann/charts/office-pdf
```

## Versions

`appVersion` is the image version the chart deploys, and the chart version follows it: every image
build publishes the chart as `1.2.3-<build>` (immutable) and moves `1.2.3` to it; the OCI registry
also has the tags `1` and `1.2`. A chart change without a new image version publishes a new build.
Every `-<build>` version stays available (`helm search repo philiplehmann/office-pdf --versions --devel`),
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
| `MAX_BODY_BYTES` | `104857600` | largest accepted document |
| `MAX_CONCURRENT_CONVERSIONS` | `CPU count` | conversions at once; further requests wait |
| `FS_INPUT_ROOT` | `/data/in` | `/v1/direct-fs` input root (mount a volume) |
| `FS_OUTPUT_ROOT` | `/data/out` | `/v1/direct-fs` output root (mount a volume) |
| `PROCESS_RETENTION_MS` | `3600000` | how long finished conversions stay listed |
| `PROCESS_MAX_COMPLETED` | `1000` | how many finished conversions stay listed |
| `OCR_THREADS` | `CPU count` | threads one OCR inference uses |
| `RUST_LOG` | `info` | log filter (`info,tower_http=debug` logs requests) |

## Values

| Key | Default | Description |
| --- | --- | --- |
| `replicaCount` | `1` | Pods, when autoscaling is off |
| `image.repository` | `philiplehmann/office-pdf` | Image |
| `image.tag` | appVersion | Image tag |
| `image.digest` | `""` | Pin by digest instead of tag |
| `ports` | see values.yaml | Container ports, all exposed by the Service |
| `service.type` | `ClusterIP` | Service type |
| `ingress.enabled` | `false` | Create an Ingress to `ingress.port` |
| `resources` | requests 100m / 128Mi, limit 1Gi | Container resources |
| `autoscaling.enabled` | `false` | HorizontalPodAutoscaler |
| `podDisruptionBudget.enabled` | `false` | PodDisruptionBudget |
| `env` | `{}` | Environment variables |
| `extraEnv`, `envFrom` | `[]` | More environment, from ConfigMaps or Secrets |
| `volumes`, `volumeMounts` | `/tmp` emptyDir | Extra volumes |
| `podSecurityContext`, `securityContext` | non-root uid 1000, no capabilities | Security contexts |

All values with comments: [values.yaml](values.yaml).
