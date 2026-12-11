# mailhog

MailHog: development SMTP server with a web interface and an HTTP API for tests.

Image: [`philiplehmann/mailhog`](https://hub.docker.com/r/philiplehmann/mailhog) · Source: [apps/mailhog](https://github.com/philiplehmann/container/tree/main/apps/mailhog) · Docs: https://philiplehmann.github.io/container/mail/

## Install

```bash
helm repo add philiplehmann https://philiplehmann.github.io/container/charts
helm repo update
helm install mailhog philiplehmann/mailhog
helm test mailhog
```

Or from the OCI registry, without adding a repository:

```bash
helm install mailhog oci://ghcr.io/philiplehmann/charts/mailhog
```

## Versions

`appVersion` is the image version the chart deploys, and the chart version follows it: every image
build publishes the chart as `1.2.3-<build>` (immutable) and moves `1.2.3` to it; the OCI registry
also has the tags `1` and `1.2`. A chart change without a new image version publishes a new build.
Every `-<build>` version stays available (`helm search repo philiplehmann/mailhog --versions --devel`),
so pin one of those for reproducible installs.

## Ports

| Name | Port | Description |
| --- | --- | --- |
| `smtp` | 1025 | SMTP |
| `http` | 8025 | web interface and API |

Health checks: `/` (startup and liveness), `/` (readiness).

Run one replica: mail is kept in the memory of the pod.

## Values

| Key | Default | Description |
| --- | --- | --- |
| `replicaCount` | `1` | Pods, when autoscaling is off |
| `image.repository` | `philiplehmann/mailhog` | Image |
| `image.tag` | appVersion | Image tag |
| `image.digest` | `""` | Pin by digest instead of tag |
| `ports` | see values.yaml | Container ports, all exposed by the Service |
| `service.type` | `ClusterIP` | Service type |
| `ingress.enabled` | `false` | Create an Ingress to `ingress.port` |
| `resources` | requests 10m / 32Mi, limit 256Mi | Container resources |
| `autoscaling.enabled` | `false` | HorizontalPodAutoscaler |
| `podDisruptionBudget.enabled` | `false` | PodDisruptionBudget |
| `env` | `{}` | Environment variables |
| `extraEnv`, `envFrom` | `[]` | More environment, from ConfigMaps or Secrets |
| `volumes`, `volumeMounts` | `/tmp` emptyDir | Extra volumes |
| `podSecurityContext`, `securityContext` | non-root uid 1000, no capabilities | Security contexts |

All values with comments: [values.yaml](values.yaml).
