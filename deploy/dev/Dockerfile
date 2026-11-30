# RA: dev/test image with Meteor 2.16, for Windows machines without Meteor.
# Build:  docker build -t dicecloud-test:2.16 deploy/dev
# Usage:  see RA_HANDOFF.md ("How to test" and "How to run the app").
FROM ubuntu:22.04
ENV DEBIAN_FRONTEND=noninteractive METEOR_ALLOW_SUPERUSER=1
RUN apt-get update && apt-get install --quiet --yes curl git ca-certificates python3 build-essential procps \
  && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL "https://install.meteor.com/?release=2.16" | sh
ENV PATH=/root/.meteor:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
RUN meteor --version
COPY run-tests.sh /usr/local/bin/run-tests
RUN chmod +x /usr/local/bin/run-tests
WORKDIR /work
CMD ["/bin/bash"]
