#!/usr/bin/env bash
# NoteComplete iOS Signer / AltServer-Linux turnkey setup script
# Installs libimobiledevice/usbmuxd, netmuxd, anisette-v3-server, and AltServer-Linux
# into ~/.local/bin with user systemd services so AltStore / iPad IPA signing works over USB & Wi-Fi.

set -euo pipefail

BIN_DIR="${HOME}/.local/bin"
SYSTEMD_DIR="${HOME}/.config/systemd/user"
mkdir -p "$BIN_DIR" "$SYSTEMD_DIR"

ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64)  ALT_ARCH="x86_64"; NET_ARCH="x86_64"; ANI_ARCH="x86_64" ;;
  aarch64|arm64) ALT_ARCH="aarch64"; NET_ARCH="aarch64"; ANI_ARCH="aarch64" ;;
  *)
    echo "Unsupported architecture: $ARCH" >&2
    exit 1
    ;;
esac

echo "[1/4] Installing libimobiledevice, usbmuxd, and avahi..."
if command -v pacman >/dev/null 2>&1; then
  sudo pacman -S --needed --noconfirm libimobiledevice usbmuxd avahi curl
elif command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update
  sudo apt-get install -y libimobiledevice-utils usbmuxd avahi-daemon curl
elif command -v dnf >/dev/null 2>&1; then
  sudo dnf install -y libimobiledevice-utils usbmuxd avahi curl
else
  echo "Please install libimobiledevice, usbmuxd, and avahi with your package manager."
fi

if command -v systemctl >/dev/null 2>&1; then
  sudo systemctl enable --now avahi-daemon.service 2>/dev/null || true
  sudo systemctl enable --now usbmuxd.service 2>/dev/null || true
fi

download_latest_asset() {
  local repo="$1"
  local pattern="$2"
  local dest="$3"
  echo "  -> Fetching latest ${repo} (${pattern})..."
  local url
  url="$(curl -fsSL "https://api.github.com/repos/${repo}/releases/latest" \
    | grep -Eo '"browser_download_url":[[:space:]]*"[^"]+"' \
    | cut -d'"' -f4 \
    | grep -E "${pattern}" \
    | head -n 1 || true)"
  if [ -z "$url" ]; then
    echo "  ! Could not auto-detect release asset for ${repo} (${pattern}). Check https://github.com/${repo}/releases" >&2
    return 1
  fi
  curl -fL "$url" -o "$dest"
  chmod +x "$dest"
  echo "  ✓ Installed $(basename "$dest") -> $dest"
}

echo "[2/4] Downloading AltServer-Linux, anisette-v3-server, and netmuxd (${ARCH})..."
download_latest_asset "NyaMisty/AltServer-Linux" "AltServer-${ALT_ARCH}$" "${BIN_DIR}/AltServer" || true
ln -sf "${BIN_DIR}/AltServer" "${BIN_DIR}/altserver" 2>/dev/null || true
download_latest_asset "Dadoum/Provision" "anisette_server-${ANI_ARCH}" "${BIN_DIR}/anisette-v3-server" || true
download_latest_asset "jkcoxson/netmuxd" "${NET_ARCH}-linux-netmuxd" "${BIN_DIR}/netmuxd" || true

echo "[3/4] Writing user systemd services in ${SYSTEMD_DIR}..."
cat > "${SYSTEMD_DIR}/notecomplete-anisette.service" <<EOF
[Unit]
Description=Anisette v3 Server for NoteComplete iOS Signer / AltServer
After=network-online.target

[Service]
ExecStart=${BIN_DIR}/anisette-v3-server -n 127.0.0.1 -p 6969
Restart=on-failure
RestartSec=3

[Install]
WantedBy=default.target
EOF

cat > "${SYSTEMD_DIR}/notecomplete-altserver.service" <<EOF
[Unit]
Description=AltServer-Linux Daemon for NoteComplete iOS Signer
After=network-online.target notecomplete-anisette.service
Wants=notecomplete-anisette.service

[Service]
Environment=ALTSERVER_ANISETTE_SERVER=http://127.0.0.1:6969
ExecStart=${BIN_DIR}/AltServer
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
EOF

if command -v systemctl >/dev/null 2>&1; then
  systemctl --user daemon-reload || true
  [ -x "${BIN_DIR}/anisette-v3-server" ] && systemctl --user enable --now notecomplete-anisette.service || true
  [ -x "${BIN_DIR}/AltServer" ] && systemctl --user enable --now notecomplete-altserver.service || true
fi

echo "[4/4] Verification:"
echo "  PATH check: make sure ${BIN_DIR} is in your PATH."
if command -v idevice_id >/dev/null 2>&1; then
  echo "  Connected iOS/iPadOS devices:"
  idevice_id -l || echo "  (none detected yet — plug in your iPad and tap Trust)"
fi
echo "Done! Reopen NoteComplete Desktop -> Help -> iOS Signer / AltServer."
