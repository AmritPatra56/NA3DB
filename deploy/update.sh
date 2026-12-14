#!/bin/bash
# Ships the latest main to the server (the site at a.na3db.org). Run on the server:
#   /opt/na3db/main/app/deploy/update.sh
# The database is not touched. If the new version does not answer, the old
# image is still there: see the message at the end.
set -euo pipefail

cd /opt/na3db/main/app
git pull --ff-only origin main

# Known holes in our packages stop the deploy before anything is built or
# replaced (deploy/audit.mjs). It runs in a throwaway node container, so the
# server needs no Node of its own; the repo is mounted read-only.
podman run --rm -v "$PWD":/src:ro,z -w /src docker.io/library/node:24-alpine \
    node deploy/audit.mjs

# The 3D viewer's 114 MB are gitignored, so `git pull` never brings them and
# an image built without them reports that the viewer is not installed. They
# are built once by deploy/build_viewer_assets.sh and then just sit here.
if [ ! -f public/moorhen/napair-worker.js ]; then
    echo "public/moorhen is empty: the 3D view would say the viewer is not installed."
    echo "Run deploy/build_viewer_assets.sh first, then this script again."
    exit 1
fi

# The running image keeps a second name, so a bad build can be rolled back.
podman tag localhost/na3db_main_app:latest localhost/na3db_main_app:previous
podman build -t localhost/na3db_main_app:latest .

# Two folders stay outside the image because of their size: the annotated CIF
# files the viewer reads (113 GB; CIF_DIR in app.env points at the path inside
# the container) and the thumbnails (2 GB). Each is mounted only if it is
# there, so a server without them still starts, one without its pictures.
mounts=()
[ -d /data/cif_files ]    && mounts+=(-v /data/cif_files:/data/cif_files:ro)
[ -d /data/na3db/thumbs ] && mounts+=(-v /data/na3db/thumbs:/app/public/assets/thumbs:ro)

podman rm -f na3db-main-app
podman run -d --name na3db-main-app --pod na3db-main --restart=always \
    --env-file /opt/na3db/main/env/app.env \
    "${mounts[@]}" \
    localhost/na3db_main_app:latest

# On the full archive the app takes more than 3 s to answer (18.24): ask for up to 60 s.
up=""
for _ in $(seq 30); do
    sleep 2
    if curl -sf http://127.0.0.1:4100/api/health > /dev/null; then up=1; break; fi
done
if [ -n "$up" ]; then
    echo "updated to $(git log -1 --format='%h %s')"
else
    echo "the new version does not answer. To go back:"
    echo "  podman rm -f na3db-main-app"
    echo "  podman run -d --name na3db-main-app --pod na3db-main --restart=always --env-file /opt/na3db/main/env/app.env ${mounts[*]} localhost/na3db_main_app:previous"
    exit 1
fi
