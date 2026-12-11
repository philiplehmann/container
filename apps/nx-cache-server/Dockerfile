# Build the image with `bun nx docker-build-test nx-cache-server`.
#
# Run the container with
# `docker run -p 3000:3000 -v $PWD/config.yaml:/nx-cache-server/config.yaml:ro philiplehmann/nx-cache-server`.
#
# CI compiles the binary once per architecture on native runners (docker-build-test exports the
# `binary` stage), and docker-push replaces that stage with the downloaded binaries
# (`--build-context binary=dir/`, laid out as <dir>/<arch>/nx-cache-server), so the multi-platform
# push does not compile Rust under QEMU. Without that context the `build` stage compiles it.

FROM rust:1.100.1-slim-trixie@sha256:391b75c3f92c9be38199a8c5b93a4e05394f1b33e288aac99f327706f918a578 AS build

ARG BUILDKIT_SBOM_SCAN_STAGE=true

# The S3 client (minio → reqwest → native-tls) links OpenSSL.
RUN --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    --mount=type=cache,target=/var/cache/apt,sharing=locked \
    rm -f /etc/apt/apt.conf.d/docker-clean && \
    apt-get update && \
    apt-get install --yes --no-install-recommends pkg-config libssl-dev

WORKDIR /build

# Dependencies first, so source changes don't refetch them. The image's toolchain is used (keep it
# in step with rust-toolchain.toml, which is not copied so rustup doesn't install components).
COPY apps/nx-cache-server/Cargo.toml apps/nx-cache-server/Cargo.lock ./
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    mkdir -p src/bin && echo 'fn main() {}' > src/bin/server.rs && touch src/lib.rs && \
    cargo fetch --locked && \
    rm -rf src

COPY apps/nx-cache-server/src src
ARG TARGETARCH
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    --mount=type=cache,target=/build/target,sharing=locked \
    cargo build --release --locked --offline --bin nx-cache-server && \
    mkdir -p /out/$TARGETARCH && \
    cp target/release/nx-cache-server /out/$TARGETARCH/nx-cache-server

# Only the binary, at /<arch>/nx-cache-server; exported by docker-build-test, replaced by docker-push.
FROM scratch AS binary
COPY --from=build /out/ /

# Final stage - minimal runtime image
# distroless/cc ships glibc, libgcc_s, libssl3 and ca-certificates; no shell, dpkg, apt or perl
FROM gcr.io/distroless/cc-debian13:nonroot@sha256:147226966a55b5d45e282d5c504872f2b0abcc2ef2a3a7eba44f8e175f872bdd

ARG NX_CACHE_SERVER_VERSION
ARG TARGETARCH

LABEL org.opencontainers.image.authors="me@philiplehmann.ch"

WORKDIR /nx-cache-server

# --chmod: artifact uploads drop the executable bit.
COPY --from=binary --chmod=0755 /${TARGETARCH}/nx-cache-server /usr/local/bin/nx-cache-server

# Configuration is read from /nx-cache-server/config.yaml, including the
# listen port (`port`, default 3000). Secrets are referenced by env var name from the config
# (e.g. `accessKeyIdEnv`, `accessTokenEnv`). See apps/nx-cache-server/README.md.

USER 1000:1000
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["/usr/local/bin/nx-cache-server", "--healthcheck", "--config", "config.yaml"]

CMD [ "/usr/local/bin/nx-cache-server", "--config", "config.yaml" ]
