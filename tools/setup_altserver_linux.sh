#!/usr/bin/env bash
# NoteComplete iOS Signer / AltServer-Linux turnkey setup script
# Supports standard Linux (Arch, Debian/Ubuntu, Fedora, openSUSE), Omarchy / Asahi Linux (ARM64 + 16KB pages), and WSL / WSL2.
# Installs libimobiledevice/usbmuxd/avahi, netmuxd, anisette-v3-server, and AltServer-Linux
# into ~/.local/bin with user systemd services (plus a non-systemd starter for WSL/containers).

set -euo pipefail

BIN_DIR="${HOME}/.local/bin"
SYSTEMD_DIR="${HOME}/.config/systemd/user"
mkdir -p "$BIN_DIR" "$SYSTEMD_DIR"

ARCH="$(uname -m)"
PAGE_SIZE="$(getconf PAGESIZE 2>/dev/null || echo 4096)"
KERNEL_REL="$(uname -r)"
IS_ASAHI=0
IS_WSL=0
if [[ "$KERNEL_REL" == *asahi* ]] || [[ "$PAGE_SIZE" -eq 16384 ]] || grep -qiE "asahi|omarchy" /etc/os-release 2>/dev/null; then
  IS_ASAHI=1
fi
if grep -qiE "microsoft|wsl" /proc/version 2>/dev/null || [ -n "${WSL_DISTRO_NAME:-}" ]; then
  IS_WSL=1
fi

case "$ARCH" in
  x86_64|amd64)  ALT_ARCH="x86_64"; NET_ARCH="x86_64"; ANI_ARCH="x86_64" ;;
  aarch64|arm64) ALT_ARCH="aarch64"; NET_ARCH="aarch64"; ANI_ARCH="aarch64" ;;
  *)
    echo "Unsupported architecture: $ARCH" >&2
    exit 1
    ;;
esac

echo "Detected: ${ARCH} | kernel=${KERNEL_REL} | page_size=${PAGE_SIZE}B | asahi_or_omarchy=${IS_ASAHI} | wsl=${IS_WSL}"
if [ "$IS_ASAHI" -eq 1 ] && [ "$PAGE_SIZE" -eq 16384 ]; then
  echo "Note: Apple Silicon / Asahi 16 KB kernel detected. Prebuilt 4 KB-aligned binaries may fail to exec;"
  echo "      this script verifies each binary and explains fallback options (native build or on-device SideStore)."
fi
if [ "$IS_WSL" -eq 1 ]; then
  echo "Note: WSL detected. For USB iPad access in WSL2, attach your iPad from Windows PowerShell with usbipd-win:"
  echo "        winget install usbipd && usbipd list && usbipd attach --wsl --busid <BUSID>"
  echo "      (Or install AltServer for Windows directly on the Windows host from https://altstore.io.)"
fi

echo "[1/4] Installing libimobiledevice, usbmuxd, avahi, and nss-mdns..."
if command -v pacman >/dev/null 2>&1; then
  sudo pacman -S --needed --noconfirm libimobiledevice usbmuxd avahi nss-mdns curl
elif command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update
  sudo apt-get install -y libimobiledevice-utils usbmuxd avahi-daemon libnss-mdns curl
elif command -v dnf >/dev/null 2>&1; then
  sudo dnf install -y libimobiledevice-utils usbmuxd avahi nss-mdns curl
elif command -v zypper >/dev/null 2>&1; then
  sudo zypper --non-interactive install libimobiledevice-tools usbmuxd avahi nss-mdns curl
else
  echo "Please install libimobiledevice, usbmuxd, avahi, and nss-mdns with your package manager."
fi

HAS_SYSTEMD=0
if [ -d /run/systemd/system ] && command -v systemctl >/dev/null 2>&1; then
  HAS_SYSTEMD=1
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
  if ! "$dest" --help >/dev/null 2>&1 && ! "$dest" -h >/dev/null 2>&1; then
    if [ "$IS_ASAHI" -eq 1 ] && [ "$PAGE_SIZE" -eq 16384 ]; then
      echo "  ! Warning: $(basename "$dest") could not execute cleanly on this 16 KB Asahi kernel (prebuilt ELF may be 4 KB aligned)."
      echo "    On Omarchy Asahi, either build ${repo} natively from source OR use SideStore directly on iPad (zero Linux server needed)."
    fi
  else
    echo "  ✓ Verified $(basename "$dest") -> $dest"
  fi
}

echo "[2/4] Downloading AltServer-Linux, anisette-v3-server, and netmuxd (${ARCH})..."
download_latest_asset "NyaMisty/AltServer-Linux" "AltServer-${ALT_ARCH}$" "${BIN_DIR}/AltServer" || true
ln -sf "${BIN_DIR}/AltServer" "${BIN_DIR}/altserver" 2>/dev/null || true
download_latest_asset "Dadoum/Provision" "anisette_server-${ANI_ARCH}" "${BIN_DIR}/anisette-v3-server" || true
download_latest_asset "jkcoxson/netmuxd" "${NET_ARCH}-linux-netmuxd" "${BIN_DIR}/netmuxd" || true

echo "[3/4] Setting up background runner & systemd user services..."
cat > "${BIN_DIR}/notecomplete-altserver-start" <<EOF
#!/usr/bin/env bash
set -euo pipefail
export ALTSERVER_ANISETTE_SERVER="http://127.0.0.1:6969"
if [ -x "${BIN_DIR}/anisette-v3-server" ] && ! pgrep -x anisette-v3-server >/dev/null 2>&1; then
  nohup "${BIN_DIR}/anisette-v3-server" -n 127.0.0.1 -p 6969 >/tmp/notecomplete-anisette.log 2>&1 &
  sleep 1
fi
if [ -x "${BIN_DIR}/AltServer" ] && ! pgrep -x AltServer >/dev/null 2>&1; then
  nohup "${BIN_DIR}/AltServer" >/tmp/notecomplete-altserver.log 2>&1 &
fi
echo "NoteComplete AltServer & Anisette running (logs in /tmp/notecomplete-*.log)."
EOF
chmod +x "${BIN_DIR}/notecomplete-altserver-start"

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

if [ "$HAS_SYSTEMD" -eq 1 ]; then
  systemctl --user daemon-reload || true
  [ -x "${BIN_DIR}/anisette-v3-server" ] && systemctl --user enable --now notecomplete-anisette.service || true
  [ -x "${BIN_DIR}/AltServer" ] && systemctl --user enable --now notecomplete-altserver.service || true
else
  echo "  -> systemd not active (e.g. WSL without systemd). Start daemons anytime with: ${BIN_DIR}/notecomplete-altserver-start"
fi

echo "[4/4] Verification:"
echo "  PATH check: make sure ${BIN_DIR} is in your PATH."
if command -v idevice_id >/dev/null 2>&1; then
  echo "  Connected iOS/iPadOS devices:"
  idevice_id -l || echo "  (none detected yet — plug in your iPad and tap Trust)"
fi
echo "Done! Reopen NoteComplete Desktop -> Help -> iOS Signer / AltServer."
