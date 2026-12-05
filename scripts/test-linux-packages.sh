#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
base="$PWD/build/artifacts"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage"/{deb,rpm,image,config,data,cache}
export XDG_CONFIG_HOME="$stage/config" XDG_DATA_HOME="$stage/data" XDG_CACHE_HOME="$stage/cache"
version=$(node -p "require('./package.json').version")
deb=("$base"/*.deb)
rpmfiles=("$base"/*.rpm)
image=("$base"/*.AppImage)
[[ $(dpkg-deb -f "${deb[0]}" Version) == "$version"* ]]
[[ $(dpkg-deb -f "${deb[0]}" Architecture) == amd64 ]]
[[ $(rpm -qp --queryformat '%{VERSION}/%{ARCH}' "${rpmfiles[0]}") == "$version/x86_64" ]]
dpkg-deb -x "${deb[0]}" "$stage/deb"
(cd "$stage/rpm" && rpm2cpio "${rpmfiles[0]}" | cpio -idm --quiet)
chmod +x "${image[0]}"
(cd "$stage/image" && "${image[0]}" --appimage-extract > /dev/null)
for binary in "$stage/deb/usr/bin/flowchart-editor" "$stage/rpm/usr/bin/flowchart-editor" "$stage/image/squashfs-root/AppRun"; do
  "$binary" > "$stage/app.log" 2>&1 &
  pid=$!
  ready=false
  for ((i=0;i<80;i++)); do
    if xdotool search --onlyvisible --name '^Flowchart Editor$' >/dev/null 2>&1; then ready=true; break; fi
    if ! kill -0 "$pid" 2>/dev/null; then break; fi
    sleep .25
  done
  if ! "$ready"; then cat "$stage/app.log"; exit 1; fi
  kill "$pid"
  wait "$pid" || true
  echo "Launched $(basename "$binary") from verified package"
done
