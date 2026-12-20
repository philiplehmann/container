#
# maildev Dockerfile
#

FROM oven/bun:1.5.0-slim@sha256:87bb0c95059d336a4f0eeb75385e4035a6027e7323ac0d91587c2fa83e44123d

LABEL org.opencontainers.image.authors="me@philiplehmann.ch"

ARG MAILDEV_VERSION

WORKDIR /home/bun

USER bun

RUN bun install --production maildev@${MAILDEV_VERSION}

# Expose the SMTP and HTTP ports:
EXPOSE 1025 1080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["bun", "node_modules/maildev/dist/bin/healthcheck.js"]

CMD ["bun", "x", "maildev", "--mail-directory", "mails"]
