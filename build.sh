#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ $# != 1 || "$1" != *.app || -e "$1" ]]; then
  echo 'Provide a new .app destination.' >&2
  exit 2
fi
destination="$1"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
bundle="$stage/Flowchart Editor.app"
resources="$bundle/Contents/Resources"
mkdir -p "$bundle/Contents/MacOS" "$resources"
node scripts/build.mjs
cp Info.plist "$bundle/Contents/"
plist="$bundle/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $(node -p "require('./package.json').version")" "$plist"
if [[ ${FLOWCHART_RELEASE:-0} != 1 || ${FLOWCHART_SMOKE_BUILD:-0} == 1 ]]; then
  /usr/libexec/PlistBuddy -c 'Set :CFBundleIdentifier local.flowchart.seminar.development' "$plist"
fi
cp Assets.car editor.html "$resources/"
cp locales/*.json "$resources/" 2>/dev/null || [[ ! -f locales/en.json ]]
xcrun swift Icon.swift "$stage" "$resources"
cp App.swift "$stage/main.swift"
flags=(-O)
if [[ ${FLOWCHART_SMOKE_BUILD:-0} == 1 ]]; then flags=(-D SMOKE_TEST); fi
architectures="${FLOWCHART_ARCHS:-$(uname -m)}"
binaries=()
for arch in $architectures; do
  case "$arch" in arm64|x86_64) ;; *) exit 2;; esac
  xcrun swiftc -swift-version 5 "${flags[@]}" -target "$arch-apple-macosx12.0" "$stage/main.swift" DraftStore.swift -o "$stage/$arch"
  binaries+=("$stage/$arch")
done
xcrun lipo -create "${binaries[@]}" -output "$bundle/Contents/MacOS/FlowchartEditor"
codesign --force --options runtime --sign "${MAC_SIGN_IDENTITY:--}" "$bundle"
codesign --verify --strict "$bundle"
ditto "$bundle" "$destination"
