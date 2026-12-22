#!/bin/sh
set -eu
L=$1
tar -tzf "$L" | while IFS= read -r entry; do
  e=${entry#./}; b=${e##*/}
  case "$b" in .wh.*) d=$(dirname "/$e") ;; *) continue ;; esac
  case "$b" in
    .wh..wh..opq) [ -d "$d" ] && find "$d" -mindepth 1 -maxdepth 1 -exec rm -rf {} + ;;
    .wh.*) rm -rf "$d/${b#.wh.}" ;;
  esac
done
# WSL mounts shared memory here before the image layers are applied.
tar -xzpf "$L" -C / --numeric-owner --exclude='*/.wh.*' --exclude='.wh.*' --exclude='dev/*' --exclude='run/shm'
