#!/bin/bash
# Builds the 3D viewer's runtime files into public/moorhen, where the image
# picks them up. Run on the server, before deploy/update.sh, and again
# whenever napair_browser changes:
#
#   /opt/na3db/main/app/deploy/build_viewer_assets.sh
#
# 114 MB: Moorhen's monomer library and shaders (73 MB, copied out of
# node_modules by napair_browser's postinstall), the curated reference pairs
# (33 MB, in its git) and the NAPAIR WebAssembly module (8.6 MB).
#
# The wasm is the one piece this cannot build. napair.js, napair.wasm and
# napair.data are gitignored in napair_browser and come from em++ compiling
# NAPAIR_C, which would mean emsdk, a NAPAIR_C checkout and a native gemmi
# build on this server. They are 8.6 MB, so they are copied up instead:
#
#   scp public/moorhen/napair.{js,wasm,data} public/moorhen/napair-worker.js \
#       root@na3db.org:/opt/na3db/main/napair-wasm/
#
# Rebuild them on the laptop with `npm run wasm` in napair_browser whenever
# NAPAIR_C changes, and copy them up again.
set -euo pipefail

REPO="${NAPAIR_REPO:-https://github.com/kubasvoboda4/NAPAIR_web.git}"
SRC="${NAPAIR_SRC:-/opt/na3db/main/napair_browser}"
WASM="${NAPAIR_WASM:-/opt/na3db/main/napair-wasm}"
APP="$(cd "$(dirname "$0")/.." && pwd)"

for f in napair.js napair.wasm napair.data napair-worker.js; do
    [ -f "$WASM/$f" ] || {
        echo "No $f in $WASM. Copy the four files up from the laptop first;" >&2
        echo "the comment at the top of this script has the scp line." >&2
        exit 1
    }
done

if [ -d "$SRC/.git" ]; then
    git -C "$SRC" pull --ff-only
else
    git clone --depth 1 "$REPO" "$SRC"
fi

# The wasm goes in before the build: vite copies public/ into dist as it is.
cp "$WASM"/napair.js "$WASM"/napair.wasm "$WASM"/napair.data \
   "$WASM"/napair-worker.js "$SRC/public/"

# In a throwaway container, like deploy/audit.mjs: the server keeps no Node.
# postinstall runs `npm run assets`, which is what fills public/MoorhenAssets.
podman run --rm -v "$SRC":/src:z -w /src docker.io/library/node:24-alpine \
    sh -c 'npm ci && npm run build'

bash "$APP/scripts/sync-viewer-assets.sh" "$SRC/dist"
