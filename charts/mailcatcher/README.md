# mailcatcher

MailCatcher: development SMTP server that catches outgoing mail and shows it in a web interface.

Image: [`philiplehmann/mailcatcher`](https://hub.docker.com/r/philiplehmann/mailcatcher) · Source: [apps/mailcatcher](https://github.com/philiplehmann/container/tree/main/apps/mailcatcher) · Docs: https://philiplehmann.github.io/container/mail/

## Install

```bash
helm repo add philiplehmann https://philiplehmann.github.io/container/charts
helm repo update
helm install mailcatcher philiplehmann/mailcatcher
helm test mailcatcher
```

Or from the OCI registry, without adding a repository:

```bash
helm install mailcatcher oci://ghcr.io/philiplehmann/charts/mailcatcher
```

## Versions

`appVersion` is the image version the chart deploys, and the chart version follows it: every image
build publishes the chart as `1.2.3-<build>` (immutable) and moves `1.2.3` to it; the OCI registry
also has the tags `1` and `1.2`. A chart change without a new image version publishes a new build.
Every `-<build>` version stays available (`helm search repo philiplehmann/mailcatcher --versions --devel`),
so pin one of those for reproducible installs.

## Ports

| Name | Port | Description |
| --- | --- | --- |
| `smtp` | 1025 | SMTP |
| `http` | 1080 | web interface |

Health checks: `/` (startup and liveness), `/` (readiness).

Run one replica: mail is kept in the memory of the pod.

## Values

| Key | Default | Description |
| --- | --- | --- |
| `replicaCount` | `1` | Pods, when autoscaling is off |
| `image.repository` | `philiplehmann/mailcatcher` | Image |
| `image.tag` | appVersion | Image tag |
| `image.digest` | `""` | Pin by digest instead of tag |
| `ports` | see values.yaml | Container ports, all exposed by the Service |
| `service.type` | `ClusterIP` | Service type |
| `ingress.enabled` | `false` | Create an Ingress to `ingress.port` |
| `resources` | requests 10m / 64Mi, limit 256Mi | Container resources |
| `autoscaling.enabled` | `false` | HorizontalPodAutoscaler |
| `podDisruptionBudget.enabled` | `false` | PodDisruptionBudget |
| `env` | `{}` | Environment variables |
| `extraEnv`, `envFrom` | `[]` | More environment, from ConfigMaps or Secrets |
| `volumes`, `volumeMounts` | `[]` | Extra volumes |
| `podSecurityContext`, `securityContext` | non-root uid 1000, no capabilities | Security contexts |

All values with comments: [values.yaml](values.yaml).
