#!/usr/bin/env bash
# Backs up the database (14 days of copies) and uploaded files (one copy each: they never change). "loop" makes one a day; "now" makes one at once.
set -euo pipefail
umask 077
dir=/backups keep_days=14

copy_files() { # only new files, each moved into place when complete
  mkdir -p "$dir/files"
  (cd /data && find . -type f -print0) | while IFS= read -r -d '' f; do
    [ -e "$dir/files/$f" ] && continue
    mkdir -p "$dir/files/$(dirname "$f")" && cp "/data/$f" "$dir/.part-one" && mv "$dir/.part-one" "$dir/files/$f" || return 1
  done
}

backup() {
  local name="portal-$(date +%F-%H%M%S)"
  while [ -e "$dir/$name.dump" ]; do sleep 1; name="portal-$(date +%F-%H%M%S)"; done  # never overwrite a backup
  trap 'rm -f "$dir"/.part-*' RETURN
  pg_dump -Fc -f "$dir/.part-db" && pg_restore -l "$dir/.part-db" >/dev/null &&
    copy_files && mv "$dir/.part-db" "$dir/$name.dump" || return 1
  # Old ones go only after a good new one exists.
  find "$dir" -name 'portal-*' -mtime +$keep_days -delete
  echo "Backup saved: $name.dump"
}

case "${1:-now}" in
  now) backup ;;
  loop) trap "exit 0" TERM INT
    while true; do
      compgen -G "$dir/portal-$(date +%F)-*.dump" >/dev/null || backup || echo "BACKUP FAILED, trying again in an hour" >&2
      sleep 3600 & wait $!
    done ;;
esac
