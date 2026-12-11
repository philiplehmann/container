# Build the image with `bun nx docker-build-test atlas`.
#
# Run the container with
# `docker run -p 8080:8080 -e MAXMIND_ACCOUNT_ID=… -e MAXMIND_LICENSE_KEY=… -v atlas-db:/opt/atlas/db philiplehmann/atlas`.
#
# The binary is not compiled by this build: the `binary` build context (`--build-context
# binary=dist/binary/atlas`, laid out as <dir>/<arch>/atlas) holds it, compiled by the
# `binary-<arch>` targets (@riwi/docker:cargo) with cargo in a container of the `builder` stage, on
# a host of that architecture and cached by Nx. docker-build-test, docker-push and docker-run depend
# on those targets and pass the context.

# Toolchain only, the image the `binary-<arch>` targets run `cargo build` in (same Debian, so the
# same glibc, as the runtime image). Its version must match `rust` in the root mise.toml (checked by
# the lint target).
FROM rust:1.100.1-slim-trixie@sha256:391b75c3f92c9be38199a8c5b93a4e05394f1b33e288aac99f327706f918a578 AS builder

# Distroless has no shell, so the database directory is prepared here. Runs on the build platform.
FROM --platform=$BUILDPLATFORM rust:1.100.1-slim-trixie@sha256:391b75c3f92c9be38199a8c5b93a4e05394f1b33e288aac99f327706f918a578 AS db
RUN mkdir -p /db

# Final stage - minimal runtime image
# distroless/cc ships glibc, libgcc_s and ca-certificates (TLS is rustls); no shell, dpkg, apt or perl
FROM gcr.io/distroless/cc-debian13:nonroot@sha256:147226966a55b5d45e282d5c504872f2b0abcc2ef2a3a7eba44f8e175f872bdd

ARG TARGETARCH

LABEL org.opencontainers.image.authors="me@philiplehmann.ch"

# --chmod: independent of the file mode the binary has in the build context.
COPY --from=binary --chmod=0755 /${TARGETARCH}/atlas /usr/local/bin/atlas
COPY --from=db --chown=1000:1000 /db /opt/atlas/db

# Databases are downloaded to DB_PATH; mount a volume there to keep them across restarts.
# Configuration is read from environment variables, see apps/atlas/README.md.
ENV DB_PATH=/opt/atlas/db

USER 1000:1000
EXPOSE 8080

# The first start downloads the database before the server listens.
HEALTHCHECK --interval=30s --timeout=5s --start-period=5m --retries=3 \
    CMD ["/usr/local/bin/atlas", "healthcheck"]

ENTRYPOINT ["/usr/local/bin/atlas"]
