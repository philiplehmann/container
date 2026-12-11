# Nx Cache Server Node.js Wrapper

A containerized Node.js service that provides a remote cache endpoint for Nx builds, enabling faster CI and developer workflows by sharing cached artifacts across machines.

## Features

- ⚡ **Remote Caching** - Share Nx build cache across teams and CI
- 🐳 **Docker Ready** - Easy deployment with Docker
- 🔧 **Simple Setup** - Minimal configuration required
- 📦 **Nx Compatible** - Designed for Nx remote cache workflows
- 🌐 **HTTP Endpoint** - Works over standard HTTP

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

## Install with Helm

```bash
helm repo add philiplehmann https://philiplehmann.github.io/container/charts
helm repo update
helm install nx-cache philiplehmann/nx-cache-server -f values.yaml
```

Write `config` and the token Secret into `values.yaml` as shown in the chart README.

Values, probes and examples: [nx-cache-server chart README](../../charts/nx-cache-server/README.md) · all charts: https://philiplehmann.github.io/container/helm/

## Usage

1. Start the server (see Quick Start).
2. Configure Nx to use the remote cache server URL.

Refer to the official documentation for setup details and client configuration:

- https://philiplehmann.github.io/nx-cache-server/

## Ports

| Port | Service | Description         |
| ---- | ------- | ------------------- |
| 3000 | HTTP    | Remote cache server |

## Configuration

The server is configured with a config file, which the image reads from
`/nx-cache-server/config.yaml`. The listen port is set there (`port`, default `3000`).
There is no `PORT` env var. Secrets are not written into the file; each one names the env
var to read instead:

```yaml
port: 3000

buckets:
  - name: default
    bucketName: my-nx-cache
    region: us-east-1
    # endpointUrl: http://minio:9000   # for S3-compatible storage
    # forcePathStyle: true
    accessKeyIdEnv: AWS_ACCESS_KEY_ID
    secretAccessKeyEnv: AWS_SECRET_ACCESS_KEY

serviceAccessTokens:
  - name: ci
    bucket: default
    prefix: /
    accessTokenEnv: NX_CACHE_TOKEN
```

Full reference: https://philiplehmann.github.io/nx-cache-server/

## Environment Variables

Besides the variables named in the config file:

| Variable                       | Default | Description                                                      |
| ------------------------------ | ------- | ---------------------------------------------------------------- |
| `DEBUG`                        | `false` | Enable debug logging                                             |
| `SSL_CERT_FILE`                | -       | CA bundle for the S3 endpoint (if a bucket sets no `tlsCaFile`)  |
| `NX_CACHE_SERVER_INSECURE_TLS` | -       | Skip TLS verification for S3 (if a bucket sets no `insecureTls`) |
