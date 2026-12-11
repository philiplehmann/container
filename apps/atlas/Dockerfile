# Build the image with `bun nx docker-build-test atlas`.
#
# Run the container with
# `docker run -p 8080:8080 -e MAXMIND_ACCOUNT_ID=… -e MAXMIND_LICENSE_KEY=… -v atlas-db:/opt/atlas/db philiplehmann/atlas`.
#
# CI compiles the binary once per architecture on native runners (docker-build-test exports the
# `binary` stage), and docker-push replaces that stage with the downloaded binaries
# (`--build-context binary=dir/`, laid out as <dir>/<arch>/atlas), so the multi-platform
# push does not compile Rust under QEMU. Without that context the `build` stage compiles it.

FROM rust:1.100.1-slim-trixie@sha256:391b75c3f92c9be38199a8c5b93a4e05394f1b33e288aac99f327706f918a578 AS build

ARG BUILDKIT_SBOM_SCAN_STAGE=true

WORKDIR /build

# Dependencies first, so source changes don't refetch them. The image's toolchain is used; its
# version must match `rust` in the root mise.toml (checked by the lint target).
COPY apps/atlas/Cargo.toml apps/atlas/Cargo.lock ./
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    mkdir -p src && echo 'fn main() {}' > src/main.rs && touch src/lib.rs && \
    cargo fetch --locked && \
    rm -rf src

COPY apps/atlas/src src
ARG TARGETARCH
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    --mount=type=cache,target=/build/target,sharing=locked \
    cargo build --release --locked --offline --bin atlas && \
    mkdir -p /out/$TARGETARCH && \
    cp target/release/atlas /out/$TARGETARCH/atlas

# Only the binary, at /<arch>/atlas; exported by docker-build-test, replaced by docker-push.
FROM scratch AS binary
COPY --from=build /out/ /

# Distroless has no shell, so the database directory is prepared here. Runs on the build platform
# and does not depend on the `build` stage, so docker-push with the binary context compiles nothing.
FROM --platform=$BUILDPLATFORM rust:1.100.1-slim-trixie@sha256:391b75c3f92c9be38199a8c5b93a4e05394f1b33e288aac99f327706f918a578 AS db
RUN mkdir -p /db

# Final stage - minimal runtime image
# distroless/cc ships glibc, libgcc_s and ca-certificates (TLS is rustls); no shell, dpkg, apt or perl
FROM gcr.io/distroless/cc-debian13:nonroot@sha256:147226966a55b5d45e282d5c504872f2b0abcc2ef2a3a7eba44f8e175f872bdd

ARG TARGETARCH

LABEL org.opencontainers.image.authors="me@philiplehmann.ch"

# --chmod: artifact uploads drop the executable bit.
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
