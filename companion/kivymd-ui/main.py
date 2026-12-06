#!/usr/bin/env python3
"""NoteComplete Companion Control Panel (KivyMD).

A lightweight control panel for the standalone Companion backend service:
- Dashboard (service state, active sessions, paired devices)
- Providers (Claude Code, Codex CLI, OpenCode, install/login status)
- History (filter, inspect, clear sessions)
- Environment (Git, Python, Node, workspace path)
- Terminal (quick command runner in Linux userspace)
- Devices (pairing code, QR/LAN/Bluetooth bootstrap status)
- Settings (host/port, Bluetooth discovery, security)

The backend runs independently so NoteComplete keeps working even when this UI is closed.
"""
import json
import urllib.request

try:
    from kivymd.app import MDApp
    from kivymd.uix.boxlayout import MDBoxLayout
    from kivymd.uix.button import MDRaisedButton
    from kivymd.uix.label import MDLabel
    from kivymd.uix.navigationrail import MDNavigationRail, MDNavigationRailItem
    from kivymd.uix.screen import MDScreen
    from kivymd.uix.screenmanager import MDScreenManager
    HAS_KIVYMD = True
except Exception:
    HAS_KIVYMD = False

API_BASE = "http://127.0.0.1:41239"


def api_get(path: str):
    with urllib.request.urlopen(f"{API_BASE}{path}", timeout=3) as resp:
        return json.loads(resp.read().decode("utf-8"))


def api_post(path: str, payload: dict):
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(f"{API_BASE}{path}", data=data, headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=5) as resp:
        return json.loads(resp.read().decode("utf-8"))


if HAS_KIVYMD:
    class NoteCompleteCompanionApp(MDApp):
        def build(self):
            self.theme_cls.primary_palette = "Blue"
            self.theme_cls.theme_style = "Light"
            root = MDBoxLayout(orientation="horizontal")
            sm = MDScreenManager()

            screens = [
                ("dashboard", "Dashboard", "view-dashboard"),
                ("providers", "Providers", "robot"),
                ("history", "History", "history"),
                ("environment", "Environment", "linux"),
                ("terminal", "Terminal", "console"),
                ("devices", "Devices", "bluetooth-connect"),
                ("settings", "Settings", "cog"),
            ]

            self.labels = {}
            rail = MDNavigationRail()
            for sid, title, ic in screens:
                scr = MDScreen(name=sid)
                box = MDBoxLayout(orientation="vertical", padding="16dp", spacing="10dp")
                box.add_widget(MDLabel(text=f"NoteComplete Companion · {title}", font_style="H6", adaptive_height=True))
                lbl = MDLabel(text="Loading…", adaptive_height=True)
                self.labels[sid] = lbl
                box.add_widget(lbl)
                box.add_widget(MDRaisedButton(text="Refresh", on_release=lambda *_, s=sid: self.refresh(s)))
                if sid == "devices":
                    box.add_widget(MDRaisedButton(text="New pairing code", on_release=lambda *_: self.new_pair_code()))
                scr.add_widget(box)
                sm.add_widget(scr)
                rail.add_widget(MDNavigationRailItem(text=title, icon=ic, on_release=lambda *_, s=sid: setattr(sm, "current", s)))

            root.add_widget(rail)
            root.add_widget(sm)
            self.refresh("dashboard")
            return root

        def refresh(self, screen_id: str):
            try:
                if screen_id == "dashboard":
                    env = api_get("/environment")
                    sess = api_get("/sessions").get("sessions", [])
                    devs = api_get("/devices").get("devices", [])
                    self.labels[screen_id].text = f"Status: Ready ({env.get('label')})\nWorkspace: {env.get('workspace')}\nSessions: {len(sess)} · Paired devices: {len(devs)}"
                elif screen_id == "providers":
                    provs = api_get("/providers").get("providers", [])
                    self.labels[screen_id].text = "\n".join(f"• {p['name']}: {p['status']}" for p in provs)
                elif screen_id == "history":
                    sess = api_get("/sessions").get("sessions", [])
                    self.labels[screen_id].text = "\n".join(f"• [{s['state']}] {s['provider']} — {s['prompt'][:60]}" for s in sess[:15]) or "No sessions yet."
                elif screen_id == "environment":
                    env = api_get("/environment")
                    self.labels[screen_id].text = f"OS: {env.get('os')}\nGit: {env.get('git')}\nPython: {env.get('python')}\nNode: {env.get('node')}"
                elif screen_id == "devices":
                    devs = api_get("/devices").get("devices", [])
                    self.labels[screen_id].text = "\n".join(f"• {d['name']} ({d['platform']})" for d in devs) or "No paired devices yet."
            except Exception as exc:
                self.labels[screen_id].text = f"Backend unreachable at {API_BASE}: {exc}"

        def new_pair_code(self):
            try:
                res = api_post("/pair/code", {})
                self.labels["devices"].text = f"Pairing code: {res.get('code')}\nConnect from NoteComplete (LAN, localhost, or Bluetooth bootstrap)."
            except Exception as exc:
                self.labels["devices"].text = f"Could not generate code: {exc}"


def main():
    if not HAS_KIVYMD:
        print("KivyMD is not installed in this Python environment. Install with: pip install kivy kivymd")
        print(f"Companion backend API runs independently at {API_BASE}")
        return
    NoteCompleteCompanionApp().run()


if __name__ == "__main__":
    main()
