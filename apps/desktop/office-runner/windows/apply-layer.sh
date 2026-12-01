#!/bin/sh
set -eu
L=$1
tar -tzf "$L" | while IFS= read -r entry; do
  e=${entry#./}; d=$(dirname "/$e"); b=$(basename "$e")
  case "$b" in
    .wh..wh..opq) [ -d "$d" ] && find "$d" -mindepth 1 -maxdepth 1 -exec rm -rf {} + ;;
    .wh.*) rm -rf "$d/${b#.wh.}" ;;
  esac
done
tar -xzpf "$L" -C / --numeric-owner --exclude='*/.wh.*' --exclude='.wh.*' --exclude='dev/*' 2>/dev/null || tar -xzpf "$L" -C / --numeric-owner --exclude='*/.wh.*' --exclude='.wh.*'
