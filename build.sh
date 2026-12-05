#!/bin/bash
set -euo pipefail

sources="$(cd "$(dirname "$0")" && pwd)"
if [[ $# != 1 || "$1" != *.app ]]; then
    printf 'Usage: %s /path/to/Editor.app\n' "$0" >&2
    exit 2
fi
destination="$1"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
bundle="$stage/FlowchartEditor.app"
mkdir -p "$bundle/Contents/MacOS" "$bundle/Contents/Resources"
cp "$sources/Info.plist" "$bundle/Contents/Info.plist"
cp "$sources/Assets.car" "$bundle/Contents/Resources/Assets.car"
cp "$sources/editor.html" "$bundle/Contents/Resources/editor.html"

xcrun swift "$sources/Icon.swift" "$stage" "$bundle/Contents/Resources"

if [[ "${FLOWCHART_SMOKE_BUILD:-}" == 1 ]]; then
    xcrun swiftc -swift-version 5 -D SMOKE_TEST "$sources/App.swift" -o "$bundle/Contents/MacOS/FlowchartEditor"
else
    arch="$(uname -m)"
    xcrun swiftc -swift-version 5 -O -target "$arch-apple-macosx12.0" \
        "$sources/App.swift" -o "$bundle/Contents/MacOS/FlowchartEditor"
fi
codesign --force --sign - "$bundle"
codesign --verify --strict "$bundle"
if [[ -e "$destination" ]]; then
    printf 'Destination already exists: %s\n' "$destination" >&2
    exit 1
fi
ditto "$bundle" "$destination"
