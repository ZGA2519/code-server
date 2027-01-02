#!/usr/bin/env bash
# Saves your files, settings and extensions to backups/.  The editor is stopped
# while this runs so that the copy is complete.
set -euo pipefail
cd "$(dirname "$0")"

mkdir -p backups
chmod 700 backups
file="backups/home-$(date +%Y-%m-%d-%H%M%S).tar.gz"

trap 'docker compose start editor > /dev/null' EXIT
docker compose stop editor > /dev/null
(umask 077 && docker compose run --rm --no-deps -T --entrypoint tar editor -czf - -C /home/coder . > "$file.part")
mv "$file.part" "$file"
echo "Saved deploy/$file ($(du -h "$file" | cut -f1))"
