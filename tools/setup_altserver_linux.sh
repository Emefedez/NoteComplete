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
  local bin_name="${4:-$(basename "$dest")}"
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
  if [[ "$url" == *.tar.gz ]] || [[ "$url" == *.tgz ]]; then
    local tmpdir
    tmpdir="$(mktemp -d)"
    curl -fL "$url" | tar -xz -C "$tmpdir"
    local found
    found="$(find "$tmpdir" -type f -name "$bin_name" | head -n 1 || true)"
    if [ -z "$found" ]; then
      found="$(find "$tmpdir" -type f -perm -111 | head -n 1 || true)"
    fi
    if [ -z "$found" ]; then
      rm -rf "$tmpdir"
      echo "  ! Downloaded archive from ${repo} but could not find binary '${bin_name}' inside." >&2
      return 1
    fi
    mv -f "$found" "$dest"
    rm -rf "$tmpdir"
  else
    curl -fL "$url" -o "$dest"
  fi
  chmod +x "$dest"
  local rc=0
  "$dest" -h >/dev/null 2>&1 || rc=$?
  if [ "$rc" -ge 126 ]; then
    if [ "$IS_ASAHI" -eq 1 ] && [ "$PAGE_SIZE" -eq 16384 ]; then
      echo "  ! Warning: $(basename "$dest") could not execute on this 16 KB Asahi kernel (exit ${rc}; prebuilt ELF may be 4 KB aligned)."
      echo "    On Omarchy Asahi, either build ${repo} natively from source OR use SideStore directly on iPad (zero Linux server needed)."
    else
      echo "  ! Warning: $(basename "$dest") failed to execute (exit ${rc})."
    fi
    return 1
  elif [ "$rc" -ne 0 ] && [ "$bin_name" = "anisette-v3-server" ]; then
    echo "  ! Warning: $(basename "$dest") exited with code ${rc} (e.g. OpenSSL mismatch); falling back to public Anisette server (https://ani.846969.xyz)."
    rm -f "$dest"
    return 1
  else
    echo "  ✓ Verified $(basename "$dest") -> $dest"
  fi
}

echo "[2/4] Downloading plumesign (Impactor CLI), netmuxd, and optional AltServer (${ARCH})..."
download_latest_asset "khcrysalis/PlumeImpactor" "plumesign-linux-${ALT_ARCH}$" "${BIN_DIR}/plumesign" "plumesign" || true
download_latest_asset "jkcoxson/netmuxd" "netmuxd-${NET_ARCH}-unknown-linux-gnu\.tar\.gz$|${NET_ARCH}-linux-netmuxd$" "${BIN_DIR}/netmuxd" "netmuxd" || true
if ! command -v pymobiledevice3 >/dev/null 2>&1; then
  if command -v uv >/dev/null 2>&1; then
    echo "  -> Installing pymobiledevice3 via uv (for rootless Wi-Fi/USB IPA installation)..."
    uv tool install pymobiledevice3 >/dev/null 2>&1 || true
  elif command -v pipx >/dev/null 2>&1; then
    echo "  -> Installing pymobiledevice3 via pipx..."
    pipx install pymobiledevice3 >/dev/null 2>&1 || true
  fi
fi
download_latest_asset "NyaMisty/AltServer-Linux" "AltServer-${ALT_ARCH}$" "${BIN_DIR}/AltServer" || true
ln -sf "${BIN_DIR}/AltServer" "${BIN_DIR}/altserver" 2>/dev/null || true
download_latest_asset "Dadoum/Provision" "anisette[-_]server-${ANI_ARCH}$" "${BIN_DIR}/anisette-v3-server" "anisette-v3-server" || true

ANISETTE_URL="https://ani.846969.xyz"
if [ -x "${BIN_DIR}/anisette-v3-server" ]; then
  ANISETTE_URL="http://127.0.0.1:6969"
fi
NETMUXD_SOCK="\${XDG_RUNTIME_DIR:-/run/user/\$(id -u)}/notecomplete-netmuxd.sock"

echo "[3/4] Setting up background runner & systemd user services..."
cat > "${BIN_DIR}/notecomplete-altserver-start" <<EOF
#!/usr/bin/env bash
set -euo pipefail
export ALTSERVER_ANISETTE_SERVER="${ANISETTE_URL}"
if [ -x "${BIN_DIR}/netmuxd" ] && ! pgrep -x netmuxd >/dev/null 2>&1; then
  SOCK="${NETMUXD_SOCK}"
  rm -f "\$SOCK"
  nohup "${BIN_DIR}/netmuxd" --socket-path "\$SOCK" --upstream-usbmuxd --plist-storage /var/lib/lockdown --disable-heartbeat >/tmp/notecomplete-netmuxd.log 2>&1 &
  export USBMUXD_SOCKET_ADDRESS="UNIX:\$SOCK"
  sleep 1
fi
if [ -x "${BIN_DIR}/anisette-v3-server" ] && ! pgrep -x anisette-v3-server >/dev/null 2>&1; then
  nohup "${BIN_DIR}/anisette-v3-server" -n 127.0.0.1 -p 6969 >/tmp/notecomplete-anisette.log 2>&1 &
  sleep 1
fi
if [ -x "${BIN_DIR}/AltServer" ] && ! pgrep -x AltServer >/dev/null 2>&1; then
  nohup "${BIN_DIR}/AltServer" >/tmp/notecomplete-altserver.log 2>&1 &
fi
echo "NoteComplete AltServer, netmuxd & Anisette running (logs in /tmp/notecomplete-*.log)."
EOF
chmod +x "${BIN_DIR}/notecomplete-altserver-start"

cat > "${SYSTEMD_DIR}/notecomplete-netmuxd.service" <<EOF
[Unit]
Description=netmuxd Wi-Fi & USB Shim for NoteComplete iOS Signer / AltServer
After=network-online.target

[Service]
ExecStart=${BIN_DIR}/netmuxd --socket-path %t/notecomplete-netmuxd.sock --upstream-usbmuxd --plist-storage /var/lib/lockdown --disable-heartbeat
Restart=on-failure
RestartSec=3

[Install]
WantedBy=default.target
EOF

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
After=network-online.target notecomplete-netmuxd.service notecomplete-anisette.service
Wants=notecomplete-netmuxd.service

[Service]
Environment=ALTSERVER_ANISETTE_SERVER=${ANISETTE_URL}
Environment=USBMUXD_SOCKET_ADDRESS=UNIX:%t/notecomplete-netmuxd.sock
ExecStart=${BIN_DIR}/AltServer
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
EOF

if [ "$HAS_SYSTEMD" -eq 1 ]; then
  systemctl --user daemon-reload || true
  # Keep services on-demand by default so AltServer / netmuxd don't run constantly in the background.
  # NoteComplete Desktop spawns netmuxd & AltServer on demand only when checking or refreshing an iPad.
  systemctl --user disable --now notecomplete-altserver.service notecomplete-netmuxd.service notecomplete-anisette.service 2>/dev/null || true
  echo "  -> Installed systemd user units (on-demand by default; not started at boot)."
  echo "     Optional: to run AltServer passively in the background, run:"
  echo "       systemctl --user enable --now notecomplete-altserver.service"
else
  echo "  -> systemd not active (e.g. WSL without systemd). Start daemons anytime with: ${BIN_DIR}/notecomplete-altserver-start"
fi

echo "[4/4] Verification:"
echo "  PATH check: make sure ${BIN_DIR} is in your PATH."
if command -v idevice_id >/dev/null 2>&1; then
  echo "  Connected iOS/iPadOS devices (USB + Wi-Fi):"
  SOCK_CHECK="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/notecomplete-netmuxd.sock"
  if [ -S "$SOCK_CHECK" ]; then
    export USBMUXD_SOCKET_ADDRESS="UNIX:${SOCK_CHECK}"
  fi
  { idevice_id -l 2>/dev/null || true; idevice_id -n 2>/dev/null || true; } | awk 'NF && !seen[$0]++' | grep . || echo "  (none detected yet — plug in your iPad and tap Trust, or run netmuxd for Wi-Fi)"
fi
echo "Done! Reopen NoteComplete Desktop -> Help -> iOS Signer / AltServer."
