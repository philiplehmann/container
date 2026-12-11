# Nx Cache Server

A lightweight, high-performance Nx cache server that bridges Nx CLI clients with S3 and S3-compatible storage for caching build artifacts. Built in Rust with a focus on maximum performance and minimal memory usage - less than 4MB during regular operation.

## Features

- **AWS S3 Integration**: Direct streaming integration with AWS S3 and S3-compatible services
- **Multiple Backends**: Support for multiple S3 buckets with flexible YAML/TOML configuration
- **Prefix-Based Isolation**: Logical isolation within buckets using prefixes (e.g., `/ci`, `/team1`)
- **Multiple Service Tokens**: Independent tokens with different bucket and prefix assignments
- **Memory Efficient**: Direct streaming with less than 4MB RAM usage during typical operation
- **High Performance**: Built with Rust and Axum for maximum throughput
- **Minimal Image**: Single binary on a distroless base image, running as a non-root user
- **Nx API Compliant**: Full implementation of the [Nx custom remote cache OpenAPI specification](https://nx.dev/recipes/running-tasks/self-hosted-caching#build-your-own-caching-server)
- **Security First**: Bearer token authentication with constant-time comparison
- **Self-Hosted & Private**: Full control over your data with zero telemetry

## Quick Start

### Run with Docker

```bash
docker run --rm -p 3000:3000 --name nx-cache-server \
  -v "$PWD/config.yaml:/nx-cache-server/config.yaml:ro" \
  -e AWS_ACCESS_KEY_ID=... -e AWS_SECRET_ACCESS_KEY=... -e NX_CACHE_TOKEN=... \
  philiplehmann/nx-cache-server:latest
```

### Run with Docker Compose

```yaml
services:
  nx-cache-server:
    image: philiplehmann/nx-cache-server:latest
    ports:
      - "3000:3000"
    container_name: nx-cache-server
    volumes:
      - ./config.yaml:/nx-cache-server/config.yaml:ro
    environment:
      AWS_ACCESS_KEY_ID: ...
      AWS_SECRET_ACCESS_KEY: ...
      NX_CACHE_TOKEN: ...
```

### Verify the service is up and running

```bash
curl http://localhost:3000/health
```

You should receive an "OK" response. The image also has a built-in Docker `HEALTHCHECK`
(`nx-cache-server --healthcheck --config config.yaml`).

## Install with Helm

```bash
helm repo add philiplehmann https://philiplehmann.github.io/container/charts
helm repo update
helm install nx-cache philiplehmann/nx-cache-server -f values.yaml
```

Write `config` and the token Secret into `values.yaml` as shown in the chart README.

Values, probes and examples: [nx-cache-server chart README](../../charts/nx-cache-server/README.md) · all charts: https://philiplehmann.github.io/container/helm/

## Ports

| Port | Service | Description         |
| ---- | ------- | ------------------- |
| 3000 | HTTP    | Remote cache server |

## Configuration

The server is configured with a YAML or TOML config file (`--config <path>` or the `CONFIG_FILE`
env var), which the image reads from `/nx-cache-server/config.yaml`. The listen port is set there
(`port`, default `3000`). There is no `PORT` env var. Secrets are not written into the file; each
one names the env var to read instead.

**Features:**
- ✅ Multiple S3 buckets as backends
- ✅ Multiple service tokens with independent bucket assignments
- ✅ Prefix-based isolation (e.g., `/ci`, `/team1`)
- ✅ Environment variable substitution for secrets
- ✅ Flexible credential management

Create a `config.yaml` file:

```yaml
port: 3000

buckets:
  - name: default
    bucketName: my-nx-cache
    region: us-east-1
    # Required, also for AWS S3
    endpointUrl: https://s3.us-east-1.amazonaws.com
    # forcePathStyle: true   # for MinIO, Garage and most S3-compatible storage
    accessKeyIdEnv: AWS_ACCESS_KEY_ID
    secretAccessKeyEnv: AWS_SECRET_ACCESS_KEY

serviceAccessTokens:
  - name: ci
    bucket: default
    prefix: /
    accessTokenEnv: NX_CACHE_TOKEN
```

Set environment variables and run:

```bash
export NX_CACHE_TOKEN=your-secret-token
nx-cache-server --config config.yaml
```

TOML works the same way, using snake_case keys. Create a `config.toml` file:

```toml
port = 3000

[[buckets]]
name = "default"
bucket_name = "my-nx-cache"
region = "us-east-1"
endpoint_url = "https://s3.us-east-1.amazonaws.com"
access_key_id_env = "AWS_ACCESS_KEY_ID"
secret_access_key_env = "AWS_SECRET_ACCESS_KEY"

[[service_access_tokens]]
name = "ci"
bucket = "default"
prefix = "/"
access_token_env = "NX_CACHE_TOKEN"
```

```bash
export NX_CACHE_TOKEN=your-secret-token
nx-cache-server --config config.toml
```

**📋 [Example Configurations](examples/)** - Ready-to-use configuration files:
- [`config.minimal.yaml`](examples/config.minimal.yaml) - Simplest setup for quick start
- [`config.example.yaml`](examples/config.example.yaml) - Comprehensive example with all options
- [`config.example.toml`](examples/config.example.toml) - Comprehensive example with all options (TOML)
- [`docker-compose.yaml`](examples/docker-compose.yaml) - Docker Compose with a single-node [Garage](https://garagehq.deuxfleurs.fr/) as storage ([`config.docker.yaml`](examples/config.docker.yaml), [`garage.toml`](examples/garage.toml))
- [`kustomize.yaml`](examples/kustomize.yaml) - Kubernetes example with all options

### Environment Variables

Besides the variables named in the config file:

| Variable                       | Default | Description                                                      |
| ------------------------------ | ------- | ---------------------------------------------------------------- |
| `CONFIG_FILE`                  | -       | Path to the config file (alternative to `--config`)              |
| `DEBUG`                        | `false` | Enable debug logging                                             |
| `SSL_CERT_FILE`                | -       | CA bundle for the S3 endpoint (if a bucket sets no `tlsCaFile`)  |
| `NX_CACHE_SERVER_INSECURE_TLS` | -       | Skip TLS verification for S3 (if a bucket sets no `insecureTls`) |

### TLS (custom CA / insecure)

You can control TLS behavior for S3-compatible endpoints with the following environment variables:

- `SSL_CERT_FILE` — Absolute path to a PEM-encoded CA bundle. When set, it is used as the trusted root certificates for the S3 client. Useful for certificate pinning with self-hosted MinIO or private PKI.
- `NX_CACHE_SERVER_INSECURE_TLS` — Set to `1`, `true`, `yes`, or `y` to disable TLS certificate verification. Set to `0`, `false`, `no`, or `n` to explicitly enable verification. Only use this for development or controlled environments.

These values act as defaults for per-bucket `tlsCaFile`/`tlsCaFileEnv` and `insecureTls`/`insecureTlsEnv` settings; if a bucket sets its own values, the bucket configuration takes precedence.

### Server-side encryption (SSE)

You can enable SSE per bucket with the `sse` block:

- `type: sseS3` – AES256 managed by S3.
- `type: sseKms` – AWS/MinIO KMS; requires `kmsKeyId` or `kmsKeyIdEnv`. Optional `kmsContext`/`kmsContextEnv` can be a map/object of string pairs or a JSON object string.
- `type: sseC` – customer-provided key; requires `customerKeyBase64` or `customerKeyBase64Env` (must decode to 32 bytes). SSE-C requires HTTPS and the same key for reads.

SSE-C keys are sensitive; store them in environment variables or a secrets manager and never log or commit them.
Note: Garage does not support SSE-C in our integration tests; use a different backend if you need SSE-C.
SSE-KMS support depends on backend configuration; the Garage SSE-KMS integration test is ignored.
Note: SeaweedFS does not support SSE-KMS in our integration tests.

SSE support matrix (integration test coverage):

| Service    | SSE-S3 | SSE-KMS | SSE-C |
|------------|--------|---------|-------|
| MinIO      | ✅     | ✅      | ✅    |
| SeaweedFS  | ✅     | ❌      | ✅    |
| Garage     | ✅     | ❌      | ❌    |
| RustFS     | ❌     | ❓      | ✅    |

Note: RustFS SSE-KMS is not covered by integration tests because the test container does not configure a KMS key.

#### SSE examples (YAML)

```yaml
# SSE-S3
buckets:
  - name: production
    bucketName: my-nx-cache
    region: us-west-2
    sse:
      type: sseS3
```

```yaml
# SSE-KMS
buckets:
  - name: production
    bucketName: my-nx-cache
    region: us-west-2
    sse:
      type: sseKms
      kmsKeyId: arn:aws:kms:us-west-2:123456789012:key/abcd-efgh
      kmsContext:
        project: nx-cache
```

```yaml
# SSE-C
buckets:
  - name: production
    bucketName: my-nx-cache
    region: us-west-2
    sse:
      type: sseC
      customerKeyBase64Env: NX_SSE_C_KEY
```

#### SSE examples (TOML)

```toml
# SSE-S3
[[buckets]]
name = "production"
bucket_name = "my-nx-cache"
region = "us-west-2"
sse = { type = "sse_s3" }
```

```toml
# SSE-KMS
[[buckets]]
name = "production"
bucket_name = "my-nx-cache"
region = "us-west-2"
sse = { type = "sse_kms", kms_key_id = "arn:aws:kms:us-west-2:123456789012:key/abcd-efgh", kms_context = { project = "nx-cache" } }
```

```toml
# SSE-C
[[buckets]]
name = "production"
bucket_name = "my-nx-cache"
region = "us-west-2"
sse = { type = "sse_c", customer_key_base64_env = "NX_SSE_C_KEY" }
```

TOML uses snake_case keys and types: `sse_s3`, `sse_kms`, `sse_c`, `kms_key_id`, `kms_context`, `customer_key_base64`, etc.

## Client Configuration

To configure your Nx workspace to use this cache server, set the following environment variables:

```bash
# Point Nx to your cache server
export NX_SELF_HOSTED_REMOTE_CACHE_SERVER="http://localhost:3000"

# Authentication token (must match one of the serviceAccessTokens on the server)
export NX_SELF_HOSTED_REMOTE_CACHE_ACCESS_TOKEN="your-secret-token"

# Optional: Disable TLS certificate validation (e.g. for development/testing environment)
export NODE_TLS_REJECT_UNAUTHORIZED="0"
```

Once configured, Nx will automatically use your cache server for storing and retrieving build artifacts.

More: https://philiplehmann.github.io/container/nx-cache-server/

## Development

The server is an Nx project of this workspace; the Rust toolchain is `rust` in the root `mise.toml`
(installed by [mise](https://mise.jdx.dev/)).

```bash
bun nx build nx-cache-server          # cargo build --release
bun nx serve nx-cache-server          # cargo run -- --config config.yaml
bun nx lint nx-cache-server           # clippy
bun nx test nx-cache-server           # Rust unit and integration tests (Docker required, testcontainers)
bun nx docker-test nx-cache-server    # build the image and run the e2e tests against MinIO, Garage, RustFS, SeaweedFS
```

`serve` reads `config.yaml` from this directory (gitignored). Copy one of the [examples](examples/)
and point it at a reachable S3 endpoint, e.g. a local MinIO with `endpointUrl: http://localhost:9000`
and `forcePathStyle: true`.

See [tests/README.md](tests/README.md) for the integration tests.
