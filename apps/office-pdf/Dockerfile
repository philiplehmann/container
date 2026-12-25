# Build the image with `bun nx docker-build-test office-pdf`.
#
# Run the container with `docker run -p 3000:3000 -t philiplehmann/office-pdf`.
#
# The binary is not compiled by this build: the `binary` build context (`--build-context
# binary=dist/binary/office-pdf`, laid out as <dir>/<arch>/office-pdf) holds it, compiled by the
# `binary-<arch>` targets (@riwi/docker:cargo) with cargo in a container of the `builder` stage, on
# a host of that architecture and cached by Nx. docker-build-test, docker-push and docker-run depend
# on those targets and pass the context.

# The OCR models (PP-OCRv6 small), checksummed by the script. Architecture independent, so fetched
# on the build platform.
FROM --platform=$BUILDPLATFORM debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979 AS models
RUN --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    --mount=type=cache,target=/var/cache/apt,sharing=locked \
    rm -f /etc/apt/apt.conf.d/docker-clean && \
    apt-get update && \
    apt-get install --yes --no-install-recommends ca-certificates curl
COPY apps/office-pdf/scripts/fetch-ocr-models.sh /tmp/fetch-ocr-models.sh
RUN sh /tmp/fetch-ocr-models.sh /models

# Toolchain and build dependencies only, the image the `binary-<arch>` targets run `cargo build` in
# (same Debian, so the same glibc and libstdc++, as the runtime image). Its version must match
# `rust` in the root mise.toml (checked by the lint target).
FROM rust:1.100.1-slim-trixie@sha256:ad7ede69a91f2774ba938f9beeb7971568f056854f269b7be7b27cfb4d72062e AS builder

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

# Fonts: the engines lay out text with the fonts fontconfig finds (libfontconfig is loaded at
# runtime). Carlito and Caladea are metric compatible with Calibri and Cambria, Liberation with
# Arial, Times New Roman and Courier New. Add fonts-noto-cjk for Chinese, Japanese and Korean.
FROM debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979 AS fonts
RUN --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    --mount=type=cache,target=/var/cache/apt,sharing=locked \
    rm -f /etc/apt/apt.conf.d/docker-clean && \
    apt-get update && \
    apt-get upgrade --yes && \
    apt-get install --yes --no-install-recommends \
                    libfontconfig1 fontconfig \
                    fonts-liberation2 fonts-dejavu-core fonts-crosextra-carlito fonts-crosextra-caladea fonts-noto-core
COPY docker/collect-runtime.sh /usr/local/bin/collect-runtime.sh
RUN collect-runtime.sh /rootfs "/usr/lib/$(uname -m)-linux-gnu/libfontconfig.so.1" \
      /etc/fonts /usr/share/fontconfig /usr/share/fonts /var/cache/fontconfig

# distroless/cc ships glibc, libstdc++ (for the OCR runtime MNN) and ca-certificates; no shell or
# package manager, so nothing can RUN in this stage
FROM gcr.io/distroless/cc-debian13:nonroot@sha256:147226966a55b5d45e282d5c504872f2b0abcc2ef2a3a7eba44f8e175f872bdd

ARG TARGETARCH

LABEL org.opencontainers.image.authors="me@philiplehmann.ch"

COPY --from=fonts /rootfs /
# --chmod: independent of the file mode the binary has in the build context.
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
