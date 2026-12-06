#!/usr/bin/env python3
"""NoteComplete Agent Runtime Daemon for WSL2 (and Linux).

Exposes the unified NoteComplete Agent Runtime HTTP API so NoteComplete Desktop
and paired devices (iPad, Android) communicate identically with WSL2 and Android Companion.
"""
import argparse
import hmac
import json
import os
import re
import secrets
import shutil
import subprocess
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

PROTOCOL_VERSION = "1.0.0"
SECRET_PATTERNS = [
    re.compile(r"\bsk-[A-Za-z0-9_-]{16,}\b"),
    re.compile(r"\bsk-ant-[A-Za-z0-9_-]{16,}\b"),
    re.compile(r"\bAIza[0-9A-Za-z_-]{20,}\b"),
    re.compile(r"\bghp_[A-Za-z0-9]{20,}\b"),
]

PROVIDERS = [
    {"id": "claude", "name": "Claude Code", "cli": "claude", "aliases": ["claude"]},
    {"id": "codex", "name": "Codex CLI", "cli": "codex", "aliases": ["codex"]},
    {"id": "antigravity", "name": "Antigravity", "cli": "agy", "aliases": ["agy", "antigravity"]},
    {"id": "opencode", "name": "OpenCode", "cli": "opencode", "aliases": ["opencode"]},
    {"id": "muse", "name": "Muse Code", "cli": "muse", "aliases": ["muse"]},
]


def redact(text: str) -> str:
    out = str(text or "")
    for pat in SECRET_PATTERNS:
        out = pat.sub("[REDACTED]", out)
    return out


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def sandbox_path(root: Path, rel: str) -> Path:
    target = (root / (rel or ".")).resolve()
    root_res = root.resolve()
    if target != root_res and root_res not in target.parents:
        raise ValueError("Path escapes allowed agent workspace.")
    return target


class RuntimeState:
    def __init__(self, workspace: str, kind: str = "wsl", label: str = "WSL", token: str = ""):
        self.workspace = Path(workspace).expanduser().resolve()
        self.workspace.mkdir(parents=True, exist_ok=True)
        self.kind = kind
        self.label = label
        self.token = token or os.environ.get("NOTECOMPLETE_AGENT_TOKEN", "")
        self.sessions = {}
        self.procs = {}
        self.lock = threading.Lock()
        self.pair_code = None
        self.pair_expires = 0.0
        self.devices = {}

    def create_pair_code(self):
        code = f"{secrets.randbelow(900000) + 100000}"
        self.pair_code = code
        self.pair_expires = time.time() + 600
        return {"code": code, "expiresAt": int(self.pair_expires * 1000)}

    def exchange_code(self, code: str, name: str = "Remote device", platform: str = "unknown"):
        if not self.pair_code or time.time() > self.pair_expires:
            raise ValueError("No active pairing code.")
        if not hmac.compare_digest(str(code or "").strip(), self.pair_code):
            raise ValueError("Invalid pairing code.")
        dev_id = f"dev_{secrets.token_hex(6)}"
        tok = secrets.token_urlsafe(32)
        self.devices[dev_id] = {
            "id": dev_id, "token": tok, "name": name[:80],
            "platform": platform[:40], "pairedAt": now_iso(),
        }
        self.pair_code = None
        return {"id": dev_id, "token": tok, "name": name[:80]}

    def authorized(self, auth_header: str, remote_addr: str) -> bool:
        if remote_addr in ("127.0.0.1", "::1") and not auth_header:
            return True
        tok = auth_header[7:].strip() if auth_header.startswith("Bearer ") else ""
        if not tok:
            return False
        if self.token and hmac.compare_digest(tok, self.token):
            return True
        return any(hmac.compare_digest(tok, d["token"]) for d in self.devices.values())

    def environment(self):
        def ver(cmd):
            exe = shutil.which(cmd)
            if not exe:
                return {"installed": False, "version": None}
            try:
                out = subprocess.check_output([exe, "--version"], stderr=subprocess.STDOUT, timeout=3, text=True)
                return {"installed": True, "version": out.splitlines()[0].strip()}
            except Exception:
                return {"installed": True, "version": None}

        return {
            "kind": self.kind,
            "label": self.label,
            "os": f"{os.uname().sysname.lower()}-{os.uname().machine}" if hasattr(os, "uname") else "linux",
            "ready": True,
            "workspace": str(self.workspace),
            "git": ver("git"),
            "python": ver("python3"),
            "node": ver("node"),
            "capabilities": {"terminal": True, "files": True, "git": bool(shutil.which("git")), "bluetooth": True},
        }

    def providers(self):
        out = []
        for p in PROVIDERS:
            exe = next((shutil.which(a) for a in p["aliases"] if shutil.which(a)), None)
            out.append({
                **p,
                "binary": exe,
                "installed": bool(exe),
                "authenticated": bool(exe),
                "status": "ready" if exe else "not_installed",
            })
        return out

    def start_session(self, body: dict):
        prov_id = body.get("provider", "")
        prov = next((p for p in PROVIDERS if p["id"] == prov_id), None)
        if not prov:
            raise ValueError(f"Unknown provider: {prov_id}")
        exe = next((shutil.which(a) for a in prov["aliases"] if shutil.which(a)), None)
        if not exe:
            raise ValueError(f"{prov['name']} CLI not installed.")
        cwd = sandbox_path(self.workspace, body.get("cwd") or ".")
        prompt = str(body.get("prompt") or "")
        sid = f"sess_{secrets.token_hex(8)}"
        rec = {
            "id": sid, "provider": prov_id, "project": body.get("project", ""),
            "cwd": str(cwd), "prompt": redact(prompt[:4000]),
            "pid": None, "state": "running", "startedAt": now_iso(),
            "endedAt": None, "exitCode": None, "error": None, "output": "", "logs": [],
        }
        with self.lock:
            self.sessions[sid] = rec
        proc = subprocess.Popen(
            [exe, "-p", prompt], cwd=str(cwd),
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
        )
        rec["pid"] = proc.pid
        with self.lock:
            self.procs[sid] = proc
        stdout, stderr = proc.communicate()
        rec["output"] = redact(stdout)
        if stderr:
            rec["logs"].append({"at": now_iso(), "stream": "stderr", "text": redact(stderr)})
        with self.lock:
            self.procs.pop(sid, None)
            if rec["state"] != "stopped":
                rec["state"] = "completed" if proc.returncode == 0 else "failed"
            rec["exitCode"] = proc.returncode
            rec["endedAt"] = now_iso()
        return {k: v for k, v in rec.items() if k != "logs"} | {"text": rec["output"]}

    def stop_session(self, sid: str) -> bool:
        with self.lock:
            proc = self.procs.pop(sid, None)
            rec = self.sessions.get(sid)
        if proc:
            proc.terminate()
        if not rec:
            return False
        rec["state"] = "stopped"
        rec["exitCode"] = 130
        rec["endedAt"] = now_iso()
        return True


def make_handler(state: RuntimeState):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            return

        def _send(self, code: int, data: dict):
            raw = json.dumps(data).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def _read_json(self):
            n = int(self.headers.get("Content-Length") or 0)
            if n <= 0:
                return {}
            return json.loads(self.rfile.read(min(n, 4 * 1024 * 1024)).decode("utf-8"))

        def _auth(self):
            return state.authorized(self.headers.get("Authorization", ""), self.client_address[0])

        def do_OPTIONS(self):
            self._send(204, {})

        def do_GET(self):
            parsed = urlparse(self.path)
            path = re.sub(r"^/api/v1", "", parsed.path)
            qs = parse_qs(parsed.query)
            if path == "/health":
                return self._send(200, {"ok": True, "protocol": PROTOCOL_VERSION, "runtime": state.kind})
            if not self._auth():
                return self._send(401, {"error": "Unauthorized"})
            if path == "/environment":
                return self._send(200, state.environment())
            if path == "/providers":
                return self._send(200, {"providers": state.providers()})
            if path == "/sessions":
                items = [{k: v for k, v in s.items() if k != "logs"} for s in reversed(list(state.sessions.values()))]
                return self._send(200, {"sessions": items[:50]})
            if path == "/files":
                rel = (qs.get("path") or ["."])[0]
                target = sandbox_path(state.workspace, rel)
                entries = [
                    {"name": e.name, "path": str(e.relative_to(state.workspace)), "type": "dir" if e.is_dir() else "file"}
                    for e in sorted(target.iterdir()) if not e.name.startswith(".git")
                ][:500]
                return self._send(200, {"files": entries})
            if path == "/files/content":
                rel = (qs.get("path") or [""])[0]
                target = sandbox_path(state.workspace, rel)
                return self._send(200, {"path": rel, "content": target.read_text("utf-8")})
            if path == "/git/status":
                rel = (qs.get("path") or ["."])[0]
                target = sandbox_path(state.workspace, rel)
                try:
                    branch = subprocess.check_output(["git", "-C", str(target), "rev-parse", "--abbrev-ref", "HEAD"], text=True, timeout=4).strip()
                    st = subprocess.check_output(["git", "-C", str(target), "status", "--porcelain=v1"], text=True, timeout=4)
                    entries = [{"status": l[:2].strip(), "path": l[3:].strip()} for l in st.splitlines() if l]
                    return self._send(200, {"available": True, "branch": branch, "dirty": bool(entries), "entries": entries})
                except Exception:
                    return self._send(200, {"available": False, "branch": "", "dirty": False, "entries": []})
            if path == "/devices":
                return self._send(200, {"devices": [{k: v for k, v in d.items() if k != "token"} for d in state.devices.values()]})
            return self._send(404, {"error": f"Unknown endpoint: {path}"})

        def do_POST(self):
            parsed = urlparse(self.path)
            path = re.sub(r"^/api/v1", "", parsed.path)
            try:
                body = self._read_json()
                if path == "/pair":
                    return self._send(200, {"ok": True, **state.exchange_code(body.get("code", ""), body.get("deviceName", "Remote"), body.get("platform", "unknown"))})
                if not self._auth():
                    return self._send(401, {"error": "Unauthorized"})
                if path == "/pair/code":
                    return self._send(200, state.create_pair_code())
                if path == "/sessions":
                    return self._send(200, state.start_session(body))
                m = re.match(r"^/sessions/([^/]+)/stop$", path)
                if m:
                    ok = state.stop_session(m.group(1))
                    return self._send(200 if ok else 404, {"ok": ok})
                return self._send(404, {"error": f"Unknown endpoint: {path}"})
            except Exception as exc:
                return self._send(400, {"error": str(exc)})

        def do_PUT(self):
            parsed = urlparse(self.path)
            path = re.sub(r"^/api/v1", "", parsed.path)
            if not self._auth():
                return self._send(401, {"error": "Unauthorized"})
            try:
                body = self._read_json()
                if path == "/files/content":
                    target = sandbox_path(state.workspace, body.get("path", ""))
                    target.parent.mkdir(parents=True, exist_ok=True)
                    tmp = target.with_suffix(target.suffix + ".nc-tmp")
                    content = str(body.get("content", ""))
                    tmp.write_text(content, encoding="utf-8")
                    tmp.replace(target)
                    return self._send(200, {"ok": True, "path": str(target.relative_to(state.workspace)), "bytes": len(content.encode("utf-8"))})
                return self._send(404, {"error": f"Unknown endpoint: {path}"})
            except Exception as exc:
                return self._send(400, {"error": str(exc)})

    return Handler


def main():
    ap = argparse.ArgumentParser(description="NoteComplete Agent Runtime Daemon")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=41239)
    ap.add_argument("--workspace", default=os.path.expanduser("~/notecomplete-workspace"))
    ap.add_argument("--kind", default="wsl")
    ap.add_argument("--label", default="WSL")
    args = ap.parse_args()
    state = RuntimeState(args.workspace, kind=args.kind, label=args.label)
    srv = ThreadingHTTPServer((args.host, args.port), make_handler(state))
    print(f"[NoteComplete {args.label}] Agent daemon listening on http://{args.host}:{args.port} (workspace={state.workspace})", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
