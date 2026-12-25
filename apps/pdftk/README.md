# PDFTK Node.js Wrapper

A containerized Node.js service that provides a REST API for common PDF operations using PDFTK.

## Features

- 🗜️ **Compress/Uncompress** - Optimize PDF file size
- 🔐 **Encrypt/Decrypt** - Secure PDFs with passwords and permissions
- 🧾 **Form Data** - Extract or fill PDF form fields
- 🐳 **Docker Ready** - Easy deployment with Docker
- 🔧 **REST API** - Simple HTTP interface

## Quick Start

### Run with Docker

```bash
docker run -p 3000:3000 --rm --name pdftk philiplehmann/pdftk:latest
```

### Run with Docker Compose

```yaml
services:
  pdftk:
    image: philiplehmann/pdftk:latest
    ports:
      - "3000:3000"
    container_name: pdftk
```

## Install with Helm

```bash
helm install pdftk oci://ghcr.io/philiplehmann/charts/pdftk
```

Values, probes and examples: [pdftk chart README](../../charts/pdftk/README.md) · all charts: https://philiplehmann.github.io/container/helm/

## API Endpoints

### Compress PDF

```bash
curl -X POST \
  -H 'content-type: application/x-www-form-urlencoded' \
  --data-binary "@path/to/my/uncompressed.pdf" \
  'http://localhost:3000/compress'
```

### Uncompress PDF

```bash
curl -X POST \
  -H 'content-type: application/x-www-form-urlencoded' \
  --data-binary "@path/to/my/compressed.pdf" \
  'http://localhost:3000/uncompress'
```

### Encrypt PDF

```bash
curl -X POST \
  -H 'content-type: application/x-www-form-urlencoded' \
  --data-binary "@path/to/my/file.pdf" \
  'http://localhost:3000/encrypt?password=1234&userPassword=asdf&allow=Printing'
```

**Options:**

- `password` (required) - Owner password
- `userPassword` - User password
- `allow` - Permission enum:
  - `Printing`
  - `DegradedPrinting`
  - `ModifyContents`
  - `Assembly`
  - `CopyContents`
  - `ScreenReaders`
  - `ModifyAnnotations`
  - `FillIn`
  - `AllFeatures`

### Decrypt PDF

```bash
curl -X POST \
  -H 'content-type: application/x-www-form-urlencoded' \
  --data-binary "@path/to/my/encrypted.pdf" \
  'http://localhost:3000/decrypt?password=1234'
```

### Get Form Fields (JSON)

Returns PDF form fields as JSON.

```bash
curl -X POST \
  -H 'content-type: application/x-www-form-urlencoded' \
  --data-binary "@path/to/my/pdf-form.pdf" \
  'http://localhost:3000/data/fields'
```

### Get Document Info (JSON)

Returns PDF file information as JSON.

```bash
curl -X POST \
  -H 'content-type: application/x-www-form-urlencoded' \
  --data-binary "@path/to/my/file.pdf" \
  'http://localhost:3000/data/dump'
```

### Get Form Fields (FDF)

Returns PDF form fields in FDF format.

```bash
curl -X POST \
  -H 'content-type: application/x-www-form-urlencoded' \
  --data-binary "@path/to/my/pdf-form.pdf" \
  'http://localhost:3000/data/fdf'
```

### Fill PDF Form

Fills a PDF with the provided field values.

```bash
curl -X POST \
  -H 'content-type: application/x-www-form-urlencoded' \
  --data-binary "@path/to/my/pdf-form.pdf" \
  'http://localhost:3000/form/fill?field1=value1&field2=value2'
```

**Arguments:**

- `flag` - Enum:
  - `need_appearances` (default)
  - `flatten`
  - `replacement_font` (requires `fontName`)
- `fontName` - Additional font name (when using `replacement_font`)
- All form fields are passed as query parameters by name

## Ports

| Port | Service | Description     |
| ---- | ------- | --------------- |
| 3000 | HTTP    | REST API server |

## Process Management

The service includes endpoints for monitoring and managing running child processes. In the Docker image their
`command` is `java`, as pdftk runs without a wrapper script there.

### Environment Variables

| Variable                      | Default   | Description                                       |
| ----------------------------- | --------- | ------------------------------------------------- |
| `PORT`                        | `3000`    | HTTP service port                                 |
| `PDFTK_PROCESS_ENABLED`       | `false`   | Enables `/processes` endpoints when set to `true` |
| `PDFTK_PROCESS_RETENTION_MS`  | `3600000` | How long to keep completed processes (1 hour)     |
| `PDFTK_PROCESS_MAX_COMPLETED` | `1000`    | Maximum number of completed processes to retain   |

### List Processes

```bash
# List all processes
curl 'http://localhost:3000/processes'

# Filter by status (running, completed, failed, killed)
curl 'http://localhost:3000/processes?status=running'
```

### Get Process Details

```bash
curl 'http://localhost:3000/processes/{process-uuid}'
```

### Kill a Process

```bash
# Kill with SIGTERM (default)
curl -X DELETE 'http://localhost:3000/processes/{process-uuid}'

# Kill with specific signal
curl -X DELETE 'http://localhost:3000/processes/{process-uuid}?signal=SIGKILL'
```

### Clear Completed Processes

```bash
# Clear all completed processes
curl -X DELETE 'http://localhost:3000/processes'

# Clear processes older than 1 minute
curl -X DELETE 'http://localhost:3000/processes?olderThan=60000'
```

## Debugging

The image is distroless: it has no shell or package manager, so `docker exec ... sh` does not work.
Use `docker debug <container>` or `kubectl debug` with a debug image instead.

## online test

[![pdftk.api.datage.ch](https://uptime.riwi.dev/api/badge/34/status)](https://pdftk.api.datage.ch/)
