# atlas

Atlas: GeoIP HTTP server using MaxMind databases with automatic database updates.

Image: [`philiplehmann/atlas`](https://hub.docker.com/r/philiplehmann/atlas) · Source: [apps/atlas](https://github.com/philiplehmann/container/tree/main/apps/atlas) · Docs: https://github.com/philiplehmann/container/tree/main/apps/atlas#readme

## Install

Atlas downloads its MaxMind database on startup and needs a MaxMind account for that (GeoLite2 is
free: https://dev.maxmind.com/geoip/geolite2-free-geolocation-data).

```bash
kubectl create secret generic atlas-maxmind \
  --from-literal=MAXMIND_ACCOUNT_ID=… \
  --from-literal=MAXMIND_LICENSE_KEY=…

helm repo add philiplehmann https://philiplehmann.github.io/container/charts
helm repo update
helm install atlas philiplehmann/atlas --set existingSecret=atlas-maxmind
helm test atlas
```

Or from the OCI registry, without adding a repository:

```bash
helm install atlas oci://ghcr.io/philiplehmann/charts/atlas --set existingSecret=atlas-maxmind
```

## Versions

`appVersion` is the image version the chart deploys, and the chart version follows it: every image
build publishes the chart as `1.2.3-<build>` (immutable) and moves `1.2.3` to it; the OCI registry
also has the tags `1` and `1.2`. A chart change without a new image version publishes a new build.
Every `-<build>` version stays available (`helm search repo philiplehmann/atlas --versions --devel`),
so pin one of those for reproducible installs.

## Ports

| Name | Port | Description |
| --- | --- | --- |
| `http` | 8080 | GeoIP lookup API (`/geoip/lookup/{lookup_type}/{ip_addresses}`) |

Health checks: `/health` (startup, liveness and readiness). The startup probe allows 5 minutes for the
first database download.

## Environment

| Variable | Default | Description |
| --- | --- | --- |
| `MAXMIND_ACCOUNT_ID` | - | MaxMind account ID, **required** for downloads (`secretEnv` / `existingSecret`) |
| `MAXMIND_LICENSE_KEY` | - | MaxMind license key, **required** for downloads (`secretEnv` / `existingSecret`) |
| `MAXMIND_DB_VARIANT` | `GeoLite2-City` | Database edition, e.g. `GeoLite2-Country`, `GeoIP2-City`, `GeoIP2-ISP` |
| `MAXMIND_DB_DOWNLOAD_URL` | MaxMind | Download URL, `{VARIANT}` is replaced by the edition |
| `DB_UPDATE_INTERVAL_SECONDS` | `86400` | How often to check for updates |
| `SWAGGER_UI_ENABLED` | `false` | Serve the Swagger UI at `/swagger-ui/` |

Set them with `env` (name: value). `DB_PATH` and `PORT` are set by the image.

## Persistence

Without `persistence.enabled` the databases live in an `emptyDir`, so every new pod downloads the
database again (MaxMind limits daily downloads). With it, the chart creates a PersistentVolumeClaim
(or uses `persistence.existingClaim`) mounted at `/opt/atlas/db`:

```yaml
# values.yaml
existingSecret: atlas-maxmind
persistence:
  enabled: true
  size: 1Gi
strategy:
  type: Recreate # a ReadWriteOnce volume can only be mounted by one pod
```

More than one replica needs a `ReadWriteMany` volume, or keep `emptyDir` and let every pod download
its own copy.

## Values

| Key | Default | Description |
| --- | --- | --- |
| `replicaCount` | `1` | Pods, when autoscaling is off |
| `image.repository` | `philiplehmann/atlas` | Image |
| `image.tag` | appVersion | Image tag |
| `image.digest` | `""` | Pin by digest instead of tag |
| `ports` | see values.yaml | Container ports, all exposed by the Service |
| `service.type` | `ClusterIP` | Service type |
| `ingress.enabled` | `false` | Create an Ingress to `ingress.port` |
| `resources` | requests 10m / 128Mi, limit 512Mi | Container resources |
| `autoscaling.enabled` | `false` | HorizontalPodAutoscaler |
| `podDisruptionBudget.enabled` | `false` | PodDisruptionBudget |
| `secretEnv` | `{}` | Secret environment variables (MaxMind credentials) |
| `existingSecret` | `""` | Existing Secret with the MaxMind credentials |
| `persistence.enabled` | `false` | PersistentVolumeClaim for the databases |
| `persistence.existingClaim` | `""` | Use an existing claim |
| `persistence.size` | `1Gi` | Size of the claim |
| `env` | `{}` | Environment variables |
| `extraEnv`, `envFrom` | `[]` | More environment, from ConfigMaps or Secrets |
| `volumes`, `volumeMounts` | `[]` | Extra volumes |
| `podSecurityContext`, `securityContext` | non-root uid 1000, read-only root filesystem, no capabilities | Security contexts |

All values with comments: [values.yaml](values.yaml).
