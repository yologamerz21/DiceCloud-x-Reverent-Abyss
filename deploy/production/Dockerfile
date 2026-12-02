# Production image for the Oracle A1 (arm64): runs the x86-built Meteor bundle.
#
# Same approach as arm-poc/Dockerfile.arm64, which passed on the A1; keep the
# two in step. The build context is deploy/ so the native-rebuild tools in
# arm-poc/ are reused rather than copied. docker-compose.yml sets this up:
#   cd deploy/production && docker compose up -d --build
#
# Needs production/dist/app.tar.gz (see README.md, "Get the app bundle").

FROM debian:bookworm-slim

ARG NODE_VERSION=14.21.3
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
  && apt-get install --yes --no-install-recommends ca-certificates curl xz-utils python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

RUN set -eu; \
  arch="$(dpkg --print-architecture)"; \
  [ "$arch" = arm64 ] || { echo "Expected arm64, got $arch"; exit 1; }; \
  file="node-v${NODE_VERSION}-linux-arm64.tar.xz"; \
  cd /tmp; \
  curl -fsSLO "https://nodejs.org/dist/v${NODE_VERSION}/${file}"; \
  curl -fsSLO "https://nodejs.org/dist/v${NODE_VERSION}/SHASUMS256.txt"; \
  grep " ${file}\$" SHASUMS256.txt | sha256sum -c -; \
  tar -xJf "$file" -C /usr/local --strip-components=1 --no-same-owner; \
  rm "$file" SHASUMS256.txt; \
  node --version

# Node 14's npm 6 bundles node-gyp 5, which fails on Debian 12's Python 3.11
# (see arm-poc/Dockerfile.arm64). node-gyp 9 supports both.
RUN npm install --global node-gyp@9.4.1 && node-gyp --version
ENV npm_config_node_gyp=/usr/local/bin/node-gyp

RUN useradd --create-home --uid 1000 dicecloud
# Uploaded files live on a volume mounted here (the fileStoragePath setting).
# Creating it in the image gives a new volume the app user's ownership.
RUN mkdir -p /data/files && chown dicecloud:dicecloud /data/files

WORKDIR /opt/dicecloud
COPY production/dist/app.tar.gz /tmp/app.tar.gz
RUN tar -xzf /tmp/app.tar.gz -C /opt/dicecloud --strip-components=1 \
  && rm /tmp/app.tar.gz \
  && chown -R dicecloud:dicecloud /opt/dicecloud

COPY arm-poc/rebuild-native.sh arm-poc/verify-native.js /opt/tools/
USER dicecloud
RUN sh /opt/tools/rebuild-native.sh /opt/dicecloud
# Fails the build if fibers or bcrypt cannot load on arm64
RUN node /opt/tools/verify-native.js /opt/dicecloud

ENV PORT=3000 NODE_ENV=production
# RA: TAC version (git describe), set by update.sh. Kept last so changing it
# doesn't redo the slow layers above.
ARG CONTAINER_VERSION=
ARG CONTAINER_BRANCH=
ENV CONTAINER_VERSION=$CONTAINER_VERSION CONTAINER_BRANCH=$CONTAINER_BRANCH
EXPOSE 3000
CMD ["node", "main.js"]
