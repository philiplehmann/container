#
# MailHog Dockerfile
#

FROM golang:1.27-trixie@sha256:9e90ede802d84ae4c908cea5ebd9751386bd5c925d94e51c45b38844341e4e50 AS builder

ARG MAILHOG_VERSION
ARG BUILDKIT_SBOM_SCAN_STAGE=true

# Install MailHog:
RUN mkdir -p /root/gocode && \
    CGO_ENABLED=0 GOSUMDB=off GOPATH=/root/gocode GOPROXY=https://proxy.golang.org/cached-only go install github.com/mailhog/MailHog@${MAILHOG_VERSION}

COPY apps/mailhog/healthcheck.go /tmp/healthcheck.go
RUN CGO_ENABLED=0 go build -ldflags="-s -w" -o /usr/local/bin/healthcheck /tmp/healthcheck.go

# distroless/static: no libc, shell or package manager, the binaries are static
FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5

LABEL org.opencontainers.image.authors="me@philiplehmann.ch"

COPY --from=builder /root/gocode/bin/MailHog /usr/local/bin/healthcheck /usr/local/bin/

USER 1000:1000

# Expose the SMTP and HTTP ports:
EXPOSE 1025 8025

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["/usr/local/bin/healthcheck"]

CMD ["MailHog"]
