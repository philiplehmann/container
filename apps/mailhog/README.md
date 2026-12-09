# MailHog

## Run Image

```
docker run -p 8025:8025 -p 1025:1025 --name mailhog-server philiplehmann/mailhog:latest
```

## Install with Helm

```bash
helm repo add philiplehmann https://philiplehmann.github.io/container/charts
helm repo update
helm install mail philiplehmann/mailhog
```

Values, probes and examples: [mailhog chart README](../../charts/mailhog/README.md) · all charts: https://philiplehmann.github.io/container/helm/

## Ports

- SMTP 1025
- HTTP 8025
