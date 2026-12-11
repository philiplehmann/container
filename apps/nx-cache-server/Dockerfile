# Build the image with `bun nx docker-build-test nx-cache-server`.
#
# Run the container with
# `docker run -p 3000:3000 -v $PWD/config.yaml:/nx-cache-server/config.yaml:ro philiplehmann/nx-cache-server`.
#
# The binary is not compiled by this build: the `binary` build context (`--build-context
# binary=dist/binary/nx-cache-server`, laid out as <dir>/<arch>/nx-cache-server) holds it, compiled
# by the `binary-<arch>` targets (@riwi/docker:cargo) with cargo in a container of the `builder`
# stage, on a host of that architecture and cached by Nx. docker-build-test, docker-push and
# docker-run depend on those targets and pass the context.

# Toolchain and build dependencies only, the image the `binary-<arch>` targets run `cargo build` in
# (same Debian, so the same glibc and OpenSSL, as the runtime image). Its version must match `rust`
# in the root mise.toml (checked by the lint target).
FROM rust:1.100.1-slim-trixie@sha256:391b75c3f92c9be38199a8c5b93a4e05394f1b33e288aac99f327706f918a578 AS builder

# The S3 client (minio → reqwest → native-tls) links OpenSSL.
RUN --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    --mount=type=cache,target=/var/cache/apt,sharing=locked \
    rm -f /etc/apt/apt.conf.d/docker-clean && \
    apt-get update && \
    apt-get install --yes --no-install-recommends pkg-config libssl-dev

# Final stage - minimal runtime image
# distroless/cc ships glibc, libgcc_s, libssl3 and ca-certificates; no shell, dpkg, apt or perl
FROM gcr.io/distroless/cc-debian13:nonroot@sha256:147226966a55b5d45e282d5c504872f2b0abcc2ef2a3a7eba44f8e175f872bdd

ARG TARGETARCH

LABEL org.opencontainers.image.authors="me@philiplehmann.ch"

WORKDIR /nx-cache-server

# --chmod: independent of the file mode the binary has in the build context.
COPY --from=binary --chmod=0755 /${TARGETARCH}/nx-cache-server /usr/local/bin/nx-cache-server

# Configuration is read from /nx-cache-server/config.yaml, including the
# listen port (`port`, default 3000). Secrets are referenced by env var name from the config
# (e.g. `accessKeyIdEnv`, `accessTokenEnv`). See apps/nx-cache-server/README.md.

USER 1000:1000
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["/usr/local/bin/nx-cache-server", "--healthcheck", "--config", "config.yaml"]

CMD [ "/usr/local/bin/nx-cache-server", "--config", "config.yaml" ]
