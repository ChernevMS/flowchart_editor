#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export XDG_RUNTIME_DIR
XDG_RUNTIME_DIR=$(mktemp -d)
export WAYLAND_DISPLAY=flowchart-wayland
weston --backend=headless-backend.so --socket="$WAYLAND_DISPLAY" --idle-time=0 --log="$XDG_RUNTIME_DIR/weston.log" &
compositor=$!
cleanup() {
  if [[ $1 != 0 ]]; then cat "$XDG_RUNTIME_DIR/weston.log" >&2; fi
  kill "$compositor" 2>/dev/null || true
  wait "$compositor" 2>/dev/null || true
  rm -rf "$XDG_RUNTIME_DIR"
}
trap 'cleanup $?' EXIT
for ((i=0; i<100; i++)); do
  if [[ -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY" ]]; then break; fi
  kill -0 "$compositor"
  sleep .1
done
test -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY"
env -u DISPLAY GDK_BACKEND=wayland node scripts/desktop-smoke.mjs
