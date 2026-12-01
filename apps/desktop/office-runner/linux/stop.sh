#!/bin/sh
S=$1
C=$(cat "$S/child.pid" 2>/dev/null); U=$(cat "$S/unshare.pid" 2>/dev/null); P=$(cat "$S/pasta.pid" 2>/dev/null)
[ -n "$C" ] && grep -q 'inner.sh\|tini\|entrypoint' "/proc/$C/cmdline" 2>/dev/null && kill "$C" 2>/dev/null
i=0; while [ -n "$U" ] && kill -0 "$U" 2>/dev/null && [ $i -lt 6 ]; do sleep 0.5; i=$((i+1)); done
if [ -n "$U" ] && grep -q unshare "/proc/$U/cmdline" 2>/dev/null; then
  kill "$U" 2>/dev/null || true
  sleep 0.2
  kill -0 "$U" 2>/dev/null && kill -9 "$U" 2>/dev/null || true
fi
if [ -n "$P" ] && grep -q pasta "/proc/$P/cmdline" 2>/dev/null; then
  kill "$P" 2>/dev/null || true
  sleep 0.2
  kill -0 "$P" 2>/dev/null && kill -9 "$P" 2>/dev/null || true
fi
rm -f "$S/child.pid" "$S/unshare.pid" "$S/pasta.pid"
echo "stopped"
