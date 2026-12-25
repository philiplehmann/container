# MailHog

## Run Image

```
docker run -p 8025:8025 -p 1025:1025 --name mailhog-server philiplehmann/mailhog:latest
```

## Install with Helm

```bash
helm install mail oci://ghcr.io/philiplehmann/charts/mailhog
```

Values, probes and examples: [mailhog chart README](../../charts/mailhog/README.md) · all charts: https://philiplehmann.github.io/container/helm/

## Ports

- SMTP 1025
- HTTP 8025

## Debugging

The image is distroless: it has no shell or package manager, so `docker exec ... sh` does not work.
Use `docker debug <container>` or `kubectl debug` with a debug image instead.
