#!/usr/bin/env python3
"""NoteComplete Android Companion Backend Service.

Runs independently of the KivyMD GUI (e.g. as an Android Foreground Service or
Termux background daemon) and exposes the exact same Agent Runtime API as the
Desktop Bridge & WSL2 daemon on port 41239, plus a Bluetooth BLE bootstrap descriptor.
"""
import argparse
import os
import socket
import sys
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "wsl" / "daemon"))
from agent_daemon import RuntimeState, make_handler  # noqa: E402

BLE_SERVICE_UUID = "7c3e4a10-9f2b-4d61-a8e0-5b1f2c3d4e00"


def local_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def main():
    ap = argparse.ArgumentParser(description="NoteComplete Android Companion Service")
    ap.add_argument("--host", default="0.0.0.0")
    ap.add_argument("--port", type=int, default=41239)
    ap.add_argument("--workspace", default=os.path.expanduser("~/notecomplete-workspace"))
    args = ap.parse_args()

    state = RuntimeState(args.workspace, kind="companion", label="Android Companion")
    pair = state.create_pair_code()
    srv = ThreadingHTTPServer((args.host, args.port), make_handler(state))
    ip = local_ip()
    print(f"[NoteComplete Companion] Running on http://{ip}:{args.port} (localhost: http://127.0.0.1:{args.port})", flush=True)
    print(f"[NoteComplete Companion] Pairing code: {pair['code']} | BLE service: {BLE_SERVICE_UUID}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
