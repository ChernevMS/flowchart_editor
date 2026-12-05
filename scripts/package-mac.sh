#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./package.json').version")
output="${1:-build/artifacts}"
mkdir -p "$output"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
for target in arm64 x86_64 universal; do
  root="$stage/$target"
  mkdir "$root"
  archs="$target"
  if [[ $target == universal ]]; then archs="arm64 x86_64"; fi
  app="$root/Flowchart Editor.app"
  FLOWCHART_RELEASE=1 FLOWCHART_ARCHS="$archs" bash build.sh "$app"
  codesign --verify --deep --strict "$app"
  for arch in $archs; do xcrun lipo "$app/Contents/MacOS/FlowchartEditor" -verify_arch "$arch"; done
  ln -s /Applications "$root/Applications"
  dmg="$output/Flowchart-Editor-$version-macOS-$target.dmg"
  hdiutil create -quiet -ov -volname 'Flowchart Editor' -srcfolder "$root" -format UDZO "$dmg"
  hdiutil verify "$dmg" >/dev/null
  if [[ -n ${NOTARY_PROFILE:-} ]]; then
    xcrun notarytool submit "$dmg" --keychain-profile "$NOTARY_PROFILE" --wait
    xcrun stapler staple "$dmg"
    xcrun stapler validate "$dmg"
  fi
done
