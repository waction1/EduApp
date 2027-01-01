#!/bin/sh
# Installs the latest gVisor release and registers it as the Docker runtime "runsc".
# --oci-seccomp is required: without it gVisor ignores the Docker seccomp profile.
set -eu
[ "$(id -u)" = 0 ] || { echo "run as root: sudo $0"; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT; cd "$tmp"
url=https://storage.googleapis.com/gvisor/releases/release/latest/$(uname -m)
curl -fsSO "$url/gvisor.tar.bz2" -O "$url/gvisor.tar.bz2.sha512"
sha512sum -c gvisor.tar.bz2.sha512
tar -xjf gvisor.tar.bz2 -C /usr/local/bin
/usr/local/bin/runsc install -- --oci-seccomp
systemctl restart docker 2>/dev/null || echo "restart the Docker daemon to finish"
echo "done: set SANDBOX_RUNTIME=runsc in .env"
