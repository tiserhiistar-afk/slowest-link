# A stand-in for TOS: Ubuntu 22.04 with systemd and the web server nginx.
# docker build -t tosnas tests
FROM jrei/systemd-ubuntu:22.04
RUN apt-get update -qq \
 && apt-get install -y -qq --no-install-recommends nginx-light bzip2 iproute2 curl procps lintian python3 adduser \
 && rm -f /etc/nginx/sites-enabled/default
