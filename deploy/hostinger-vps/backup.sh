#!/bin/sh
# Nightly backup of the platform database (sites, content, media, encrypted keys): /var/backups/dsb, 14 kept.
# The backup is useless without DSB_ENCRYPTION_KEY, and dangerous with it: keep the key elsewhere (a password
# manager), never next to the backups.
set -eu
DIR=/var/backups/dsb
mkdir -p "$DIR"
chmod 700 "$DIR"
STAMP=$(date +%Y%m%d-%H%M)
mariadb-dump --single-transaction --quick --routines dsb | gzip > "$DIR/dsb-$STAMP.sql.gz"
chmod 600 "$DIR/dsb-$STAMP.sql.gz"
ls -1t "$DIR"/dsb-*.sql.gz | tail -n +15 | xargs -r rm --
