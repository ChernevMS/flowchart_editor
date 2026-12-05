#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
d="$(mktemp -d)"
trap 'rm -rf "$d"' EXIT
xcrun swiftc DraftStore.swift tests/DraftStoreTests.swift -o "$d/store-tests"
"$d/store-tests"
FLOWCHART_SMOKE_BUILD=1 bash build.sh "$d/Smoke.app"
node - "$d/autosave.json" <<'JS'
const fs=require('node:fs');
const nodes=Array.from({length:9},(_,i)=>({id:'n'+i,type:'action',text:i?'Test':'До запуска',x:380,y:90+84*i}));
fs.writeFileSync(process.argv[2],JSON.stringify({version:1,nodes,edges:[]}));
JS
FLOWCHART_TEST_DIR="$d" "$d/Smoke.app/Contents/MacOS/FlowchartEditor"
