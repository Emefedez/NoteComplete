#!/usr/bin/env bash
set -euo pipefail

echo "[NoteComplete WSL] Bootstrapping Linux agent environment..."
WORKSPACE="${NOTECOMPLETE_WORKSPACE:-$HOME/notecomplete-workspace}"
mkdir -p "$WORKSPACE"

if command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update -y
  sudo apt-get install -y git python3 python3-pip curl ca-certificates
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[NoteComplete WSL] Node.js not found. Install Node.js 20+ (e.g. via nvm or nodesource) to run npm-based agent CLIs."
fi

echo "[NoteComplete WSL] Environment summary:"
echo "  Workspace: $WORKSPACE"
echo "  Git:    $(git --version 2>/dev/null || echo 'not installed')"
echo "  Python: $(python3 --version 2>/dev/null || echo 'not installed')"
echo "  Node:   $(node --version 2>/dev/null || echo 'not installed')"
echo "  Claude: $(command -v claude || echo 'not installed')"
echo "  Codex:  $(command -v codex || echo 'not installed')"
echo "  OpenCode: $(command -v opencode || echo 'not installed')"
echo "[NoteComplete WSL] Done. Start daemon with: python3 wsl/daemon/agent_daemon.py --workspace \"$WORKSPACE\""
