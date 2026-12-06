#!/usr/bin/env sh
# NoteComplete Android Companion — Linux userspace bootstrap (Termux / PRoot-Alpine)
set -eu

ROOT="${NOTECOMPLETE_COMPANION_ROOT:-$HOME/notecomplete-companion}"
WORKSPACE="${NOTECOMPLETE_WORKSPACE:-$HOME/notecomplete-workspace}"
mkdir -p "$ROOT" "$WORKSPACE"

echo "[NoteComplete Companion] Preparing Linux userspace in $ROOT..."
if command -v pkg >/dev/null 2>&1; then
  pkg update -y
  pkg install -y python git nodejs-lts proot
elif command -v apk >/dev/null 2>&1; then
  apk add --no-cache python3 py3-pip git nodejs npm bash curl
fi

echo "[NoteComplete Companion] Ready."
echo "Start service with:"
echo "  python3 companion/backend/server.py --host 0.0.0.0 --port 41239 --workspace \"$WORKSPACE\""
