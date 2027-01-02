#!/usr/bin/env bash
# Replaces everything in the editor with a backup: ./restore.sh backups/<file>
set -euo pipefail
file=$(realpath "${1:?Usage: ./restore.sh backups/<file>}")
cd "$(dirname "$0")"

gzip -t "$file"
read -rp "This deletes all current files in the editor. Type yes to continue: " answer
[ "$answer" = yes ] || exit 1

trap 'docker compose start editor > /dev/null' EXIT
docker compose stop editor > /dev/null
docker compose run --rm --no-deps -T --entrypoint sh editor -c \
  'find /home/coder -mindepth 1 -delete && tar -xzf - -C /home/coder' < "$file"
echo "Restored $file"
