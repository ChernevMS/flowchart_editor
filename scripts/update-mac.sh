#!/bin/bash
# check/install take a release DMG and its trusted SHA-256. rollback takes a backup directory.
set -euo pipefail
umask 077
usage() { echo 'Usage: update-mac.sh check|install IMAGE.dmg SHA256 | rollback BACKUP_DIRECTORY' >&2; exit 2; }
[[ $# -ge 2 ]] || usage
action=$1
root=${FLOWCHART_UPDATE_TEST_ROOT:-}
dest="${root}/Applications/Flowchart Editor.app"
library="${root:-$HOME}/Library"
backups="${root:-$HOME}/Flowchart Editor Backups"
work=$(mktemp -d)
mounted=0
stage=
cleanup() {
  if [[ $mounted == 1 ]]; then hdiutil detach "$work/mount" -quiet || return; fi
  rm -rf "$work"
  if [[ -n "$stage" ]]; then rm -rf "$stage"; fi
}
trap cleanup EXIT
validate_app() {
  [[ -d "$1" && ! -L "$1" ]]
  codesign --verify --deep --strict "$1"
  [[ $(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$1/Contents/Info.plist") == local.flowchart.seminar ]]
  xcrun lipo "$1/Contents/MacOS/FlowchartEditor" -verify_arch "$(uname -m)"
}
case "$action" in
  check|install)
    [[ $# == 3 && -f "$2" && "$3" =~ ^[a-fA-F0-9]{64}$ ]] || usage
    actual=$(shasum -a 256 < "$2" | awk '{print $1}')
    [[ "$actual" == "$(tr 'A-F' 'a-f' <<< "$3")" ]] || { echo 'DMG checksum mismatch.' >&2; exit 1; }
    mkdir "$work/mount"
    hdiutil verify "$2" >/dev/null
    hdiutil attach -quiet -readonly -nobrowse -mountpoint "$work/mount" "$2"
    mounted=1
    source_app="$work/mount/Flowchart Editor.app"
    ;;
  rollback)
    [[ $# == 2 ]] || usage
    source_app="$2/Flowchart Editor.app"
    ;;
  *) usage ;;
esac
validate_app "$source_app"
validate_app "$dest"
if [[ "$action" == check ]]; then echo 'DMG, architecture, signature and installed app verified.'; exit 0; fi
if ps -axo comm= | grep -Fx "$dest/Contents/MacOS/FlowchartEditor" >/dev/null; then
  echo 'Quit Flowchart Editor before updating.' >&2; exit 1
fi
mkdir -p "$backups"
backup=$(mktemp -d "$backups/backup-$(date +%Y%m%d-%H%M%S)-XXXXXX")
ditto "$dest" "$backup/Flowchart Editor.app"
validate_app "$backup/Flowchart Editor.app"
for item in 'Application Support/FlowchartEditor' 'Preferences/local.flowchart.seminar.plist'; do
  if [[ -e "$library/$item" ]]; then
    mkdir -p "$backup/Library/$(dirname "$item")"
    ditto "$library/$item" "$backup/Library/$item"
    diff -rq "$library/$item" "$backup/Library/$item"
  fi
done
stage=$(mktemp -d "$(dirname "$dest")/.flowchart-update-XXXXXX")
ditto "$source_app" "$stage/Flowchart Editor.app"
validate_app "$stage/Flowchart Editor.app"
# Darwin RENAME_SWAP atomically exchanges the two directories on the same volume.
python3 - "$dest" "$stage/Flowchart Editor.app" <<'PY'
import ctypes, os, sys
rename = ctypes.CDLL('/usr/lib/libSystem.B.dylib', use_errno=True).renamex_np
if rename(os.fsencode(sys.argv[1]), os.fsencode(sys.argv[2]), 2):
    code=ctypes.get_errno()
    raise OSError(code,os.strerror(code))
PY
echo "Installed bundle verified before exchange. Backup: $backup"
