# Build the image with `bun nx docker-build-test office-pdf`.
#
# Run the container with `docker run -p 3000:3000 -t philiplehmann/office-pdf`.
#
# CI compiles the binary once per architecture on native runners (docker-build-test exports the
# `binary` stage), and docker-push replaces that stage with the downloaded binaries
# (`--build-context binary=dir/`, laid out as <dir>/<arch>/office-pdf), so the multi-platform push
# does not compile Rust under QEMU. Without that context the `build` stage compiles it.

# The OCR models (PP-OCRv6 small), checksummed by the script. Architecture independent, so fetched
# on the build platform.
FROM --platform=$BUILDPLATFORM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0 AS models
RUN --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    --mount=type=cache,target=/var/cache/apt,sharing=locked \
    rm -f /etc/apt/apt.conf.d/docker-clean && \
    apt-get update && \
    apt-get install --yes --no-install-recommends ca-certificates curl
COPY apps/office-pdf/scripts/fetch-ocr-models.sh /tmp/fetch-ocr-models.sh
RUN sh /tmp/fetch-ocr-models.sh /models

FROM rust:1.100.1-slim-trixie@sha256:391b75c3f92c9be38199a8c5b93a4e05394f1b33e288aac99f327706f918a578 AS build

ARG BUILDKIT_SBOM_SCAN_STAGE=true

# OCR (ocr-rs) compiles a C++ bridge to MNN and generates its bindings with bindgen (libclang).
RUN --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    --mount=type=cache,target=/var/cache/apt,sharing=locked \
    rm -f /etc/apt/apt.conf.d/docker-clean && \
    apt-get update && \
    apt-get install --yes --no-install-recommends ca-certificates curl g++ clang libclang-dev

# MNN, the inference runtime the OCR models run on (CPU), as a static library. ocr-rs would
# download the same prebuilt itself from a moving `dev` tag; here it is pinned by checksum.
ARG MNN_SHA256_X86_64=0692b88f2a4caa4c1a3793bf93c84317e1f999e515102c91ddc278aa18b2a4df
ARG MNN_SHA256_AARCH64=1ce0b2ed372fbb1db49273d8b835ae5338a0696002f3a6632ec8a14ff52bd50e
RUN arch="$(uname -m)" && \
    case "$arch" in \
      x86_64) sum="$MNN_SHA256_X86_64" ;; \
      aarch64) sum="$MNN_SHA256_AARCH64" ;; \
      *) echo "no MNN prebuilt for $arch" >&2; exit 1 ;; \
    esac && \
    curl -fsSL --retry 3 -o /tmp/mnn.tar.gz \
      "https://github.com/zibo-chen/MNN-Prebuilds/releases/download/dev/mnn-dev-linux-$arch.tar.gz" && \
    echo "$sum  /tmp/mnn.tar.gz" | sha256sum -c - && \
    mkdir -p /opt/mnn && tar -xzf /tmp/mnn.tar.gz -C /opt/mnn --strip-components=1 && \
    rm /tmp/mnn.tar.gz /opt/mnn/lib/libMNN.so
ENV MNN_LIB_DIR=/opt/mnn/lib
ENV MNN_INCLUDE_DIR=/opt/mnn/include

WORKDIR /build

# Dependencies first, so source changes don't refetch them. The image's toolchain is used (keep it
# in step with rust-toolchain.toml, which is not copied so rustup doesn't install components).
COPY apps/office-pdf/Cargo.toml apps/office-pdf/Cargo.lock ./
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    mkdir src && echo 'fn main() {}' > src/main.rs && touch src/lib.rs && \
    cargo fetch --locked && \
    rm -rf src

COPY apps/office-pdf/src src
ARG TARGETARCH
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    --mount=type=cache,target=/build/target,sharing=locked \
    cargo build --release --locked --offline --features mnn-system --bin office-pdf && \
    mkdir -p /out/$TARGETARCH && \
    cp target/release/office-pdf /out/$TARGETARCH/office-pdf

# Only the binary, at /<arch>/office-pdf; exported by docker-build-test, replaced by docker-push.
FROM scratch AS binary
COPY --from=build /out/ /

FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0

ARG OFFICE_PDF_VERSION
ARG TARGETARCH

LABEL org.opencontainers.image.authors="me@philiplehmann.ch"

# Fonts: the engines lay out text with the fonts fontconfig finds (loaded at runtime, hence
# libfontconfig1); libstdc++6 for the OCR runtime (MNN, C++). Carlito and Caladea are metric
# compatible with Calibri and Cambria, Liberation with Arial, Times New Roman and Courier New. Add
# fonts-noto-cjk for Chinese, Japanese and Korean.
RUN --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    --mount=type=cache,target=/var/cache/apt,sharing=locked \
    rm -f /etc/apt/apt.conf.d/docker-clean && \
    apt-get update && \
    apt-get upgrade --yes && \
    apt-get install --yes --no-install-recommends \
                    ca-certificates libfontconfig1 fontconfig libstdc++6 \
                    fonts-liberation2 fonts-dejavu-core fonts-crosextra-carlito fonts-crosextra-caladea fonts-noto-core

# --chmod: artifact uploads drop the executable bit.
COPY --from=binary --chmod=0755 /${TARGETARCH}/office-pdf /usr/local/bin/office-pdf
COPY --from=models /models /usr/share/office-pdf/models

ENV HOST=0.0.0.0
ENV PORT=3000
ENV HOME=/tmp
ENV RUST_LOG=info
ENV FS_INPUT_ROOT=/data/in
ENV FS_OUTPUT_ROOT=/data/out
ENV OCR_MODEL_DIR=/usr/share/office-pdf/models

USER 1000:1000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["office-pdf", "healthcheck"]

CMD [ "office-pdf" ]
