#!/bin/bash
# Run only in the disposable CI distribution container.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ! -f /.dockerenv ]]; then
  echo "Use a disposable Docker container for package installation." >&2
  exit 1
fi
. /etc/os-release
case "$ID" in
  debian)
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    apt-get install -y --no-install-recommends ./build/artifacts/*.deb
    dpkg-query -W -f='Installed ${Package} ${Version}\n' flowchart-editor
    ;;
  fedora)
    dnf install -y ./build/artifacts/*.rpm
    rpm -q flowchart-editor
    ;;
  *) echo "Unsupported package test on $ID" >&2; exit 1 ;;
esac
binary=/usr/bin/flowchart-editor
test -x "$binary"
test -f '/usr/share/applications/Flowchart Editor.desktop'
libraries=$(ldd "$binary")
if [[ "$libraries" == *'not found'* ]]; then
  echo "$libraries" >&2
  exit 1
fi
if [[ "$ID" == debian ]]; then
  apt-get remove -y flowchart-editor
else
  dnf remove -y flowchart-editor
fi
test ! -e "$binary"
echo "Verified installation, runtime dependencies and removal on $PRETTY_NAME."
