#!/usr/bin/env bash
#
# Copies the 3D viewer's runtime files into public/moorhen, where Express
# serves them at /moorhen: Moorhen's monomer library, shaders and wasm, the
# NAPAIR module and its worker, and the curated reference pairs. 114 MB, not
# in git (.gitignore) and not in the client bundle.
#
#   bash scripts/sync-viewer-assets.sh [source]
#
# source defaults to a built napair_browser beside this repo. Its dist/ is
# what `npm run build` there produces.
set -euo pipefail

src="${1:-$HOME/Desktop/BASEPAIRING_WEB/napair_browser/dist}"
dst="$(cd "$(dirname "$0")/.." && pwd)/public/moorhen"

[ -d "$src" ] || { echo "No viewer build at $src"; exit 1; }
for want in MoorhenAssets curated napair.js napair.wasm napair.data napair-worker.js; do
    [ -e "$src/$want" ] || { echo "$src has no $want: build napair_browser first"; exit 1; }
done

# rsync --delete, not cp: cp into an existing directory nests it inside
# itself (public/moorhen/MoorhenAssets/MoorhenAssets), which serves 404s for
# everything and is a quiet, confusing way to break the viewer.
mkdir -p "$dst"
rsync -a --delete "$src/MoorhenAssets/" "$dst/MoorhenAssets/"
rsync -a --delete "$src/curated/" "$dst/curated/"
rsync -a "$src/napair.js" "$src/napair.wasm" "$src/napair.data" "$src/napair-worker.js" "$dst/"

echo "$(du -sh "$dst" | cut -f1) in $dst"
