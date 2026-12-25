#
# maildev Dockerfile
#

FROM oven/bun:1.5.0-slim@sha256:87bb0c95059d336a4f0eeb75385e4035a6027e7323ac0d91587c2fa83e44123d AS builder

ARG MAILDEV_VERSION
ARG BUILDKIT_SBOM_SCAN_STAGE=true

WORKDIR /maildev

RUN mkdir mails && \
    bun install --production maildev@${MAILDEV_VERSION}

# distroless: no shell or package manager, so nothing can RUN in this stage
FROM oven/bun:1.5.0-distroless@sha256:68cb4fac8a13b70a8f4921ef471fef7978959debf5b7381210665a873b354df2

LABEL org.opencontainers.image.authors="me@philiplehmann.ch"

ENV HOME=/home/bun

WORKDIR /home/bun

COPY --from=builder --chown=1000:1000 /maildev /home/bun

USER 1000:1000

# Expose the SMTP and HTTP ports:
EXPOSE 1025 1080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["bun", "node_modules/maildev/dist/bin/healthcheck.js"]

# The base image's entrypoint is bun itself.
ENTRYPOINT []
CMD ["bun", "node_modules/maildev/dist/bin/maildev.js", "--mail-directory", "mails"]
