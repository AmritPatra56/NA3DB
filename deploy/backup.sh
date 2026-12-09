#!/bin/bash
# A dump of the NA3DB database on the server, keeping the newest 4.
# After the full load the server holds the only full copy of the data, so
# this runs every Sunday night (/etc/cron.d/na3db-backup) and by hand after
# every data load:
#   /opt/na3db/main/app/deploy/backup.sh
# Another database container (the full load's na3db-full-db, before the site
# moves to it):
#   NA3DB_DB=na3db-full-db /opt/na3db/main/app/deploy/backup.sh
# The dumps go to the big disk; Michal's backup should copy that folder off the server.
set -euo pipefail

CONTAINER=${NA3DB_DB:-na3db-main-db}
DIR=${NA3DB_BACKUPS:-/data/backups}
KEEP=4
FILE="$DIR/na3db-$(date +%F-%H%M).dump"
mkdir -p "$DIR"

# Written to a .part file first, so a dump that fails half way never looks
# like a good backup; a failed one is removed.
trap 'rm -f "$FILE.part"' EXIT
podman exec "$CONTAINER" pg_dump -U na3db -d na3db -Fc > "$FILE.part"
mv "$FILE.part" "$FILE"

# The newest $KEEP stay; a backup is only deleted once newer good ones exist.
ls -1t "$DIR"/na3db-*.dump | tail -n +$((KEEP + 1)) | xargs -r rm --
echo "backup written: $FILE ($(du -h "$FILE" | cut -f1)), $(ls "$DIR"/na3db-*.dump | wc -l) kept"
