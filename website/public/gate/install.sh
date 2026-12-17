#!/bin/sh
# Parvoz Gate o'rnatuvchisi (Ubuntu / Debian / Raspberry Pi OS, systemd).
#
#   wget -nv -O- https://farzandimedu.uz/gate/install.sh | sudo sh -s -- KOD
#   curl -fsSL https://farzandimedu.uz/gate/install.sh | sudo sh -s -- KOD     (curl o'rnatilgan bo'lsa)
#
# KOD — maktab panelidagi «Kirish nuqtalari» → «Qurilma qo'shish» bergan bir martalik kod.
# Kodsiz qayta ishga tushirish — yangilash: sozlama va yuborilmagan tegishlar saqlanadi.
# Agent va uning SHA256SUMS fayli $BASE/gate/ dan yuklanadi; summa mos kelmasa o'rnatish to'xtaydi.
# Kompyuter faqat kirish nuqtasi uchun ishlaydi: uyqu rejimi (suspend/hibernate) o'chiriladi.
set -eu

BASE="${PARVOZ_GATE_BASE:-https://farzandimedu.uz}"
CODE="${1:-}"
APP_DIR=/opt/parvoz-gate
AGENT="$APP_DIR/parvoz_gate.py"
CONF_DIR=/etc/parvoz-gate
CONFIG="$CONF_DIR/config.json"
STATE_DIR=/var/lib/parvoz-gate
WRAPPER=/usr/local/bin/parvoz-gate
UNIT=/etc/systemd/system/parvoz-gate.service
PYTHON=/usr/bin/python3
SLEEP_TARGETS="sleep.target suspend.target hibernate.target hybrid-sleep.target suspend-then-hibernate.target"
INSTALL_CMD="wget -nv -O- $BASE/gate/install.sh | sudo sh -s -- KOD"
TMP=""
FETCH=""

say() { printf '%s\n' "$*"; }
die() { printf 'XATO: %s\n' "$*" >&2; exit 1; }

trap '[ -z "$TMP" ] || rm -rf "$TMP"' EXIT
trap 'exit 130' INT TERM

check_system() {
  # Kalit va agent ochiq tarmoqda yurmasin: faqat https (http — faqat shu kompyuterdagi sinov serveri).
  case "$BASE" in
    https://*) ;;
    http://127.0.0.1|http://127.0.0.1:*|http://localhost|http://localhost:*) ;;
    *) die "manzil https bo'lishi kerak: $BASE" ;;
  esac
  [ "$(id -u)" -eq 0 ] || die "root huquqi kerak. Buyruqni sudo bilan ishga tushiring: $INSTALL_CMD"
  [ "$(uname -s)" = "Linux" ] || die "Parvoz Gate faqat Linux'da ishlaydi (Ubuntu, Debian, Raspberry Pi OS)."
  command -v systemctl >/dev/null 2>&1 || die "systemd topilmadi (systemctl yo'q)."
  command -v sha256sum >/dev/null 2>&1 || die "sha256sum topilmadi (coreutils)."
  # Yangi o'rnatilgan Ubuntu Desktop / Debian'da curl yo'q, wget esa bor.
  if command -v curl >/dev/null 2>&1; then
    FETCH=curl
  elif command -v wget >/dev/null 2>&1; then
    FETCH=wget
  else
    die "curl ham, wget ham topilmadi: sudo apt-get install -y wget"
  fi
}

# fetch URL FAYL
fetch() {
  if [ "$FETCH" = curl ]; then
    curl -fsSL --proto-redir =https --retry 3 -o "$2" "$1"
  else
    wget -q --tries=3 -O "$2" "$1"
  fi
}

ensure_python() {
  if ! command -v python3 >/dev/null 2>&1; then
    command -v apt-get >/dev/null 2>&1 || die "python3 topilmadi — avval Python 3.9+ o'rnating."
    say "python3 o'rnatilmoqda..."
    { apt-get update && apt-get install -y python3; } || die "python3 o'rnatilmadi (internetni tekshiring)."
  fi
  [ -x "$PYTHON" ] || die "$PYTHON topilmadi."
  "$PYTHON" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' \
    || die "Python 3.9 yoki yangirog'i kerak (hozir: $("$PYTHON" -V 2>&1))."
}

download_agent() {
  TMP="$(mktemp -d)"
  say "Agent yuklanmoqda: $BASE/gate/parvoz_gate.py"
  fetch "$BASE/gate/parvoz_gate.py" "$TMP/parvoz_gate.py" \
    || die "agentni yuklab bo'lmadi — internetni va kompyuterdagi sana/vaqtni tekshiring."
  fetch "$BASE/gate/SHA256SUMS" "$TMP/SHA256SUMS" || die "SHA256SUMS ni yuklab bo'lmadi."
  grep -q ' parvoz_gate.py$' "$TMP/SHA256SUMS" || die "SHA256SUMS da parvoz_gate.py yo'q — o'rnatish to'xtatildi."
  (cd "$TMP" && sha256sum -c --quiet SHA256SUMS) \
    || die "tekshiruv summasi mos kelmadi (fayl buzilgan yoki to'liq yuklanmagan) — o'rnatish to'xtatildi."
  "$PYTHON" "$TMP/parvoz_gate.py" --version >/dev/null || die "yuklangan agent bu Python'da ishlamadi."
}

install_files() {
  install -d -m 0755 "$APP_DIR"
  install -m 0755 "$TMP/parvoz_gate.py" "$AGENT"
  install -d -m 0700 "$CONF_DIR"
  install -d -m 0700 "$STATE_DIR"  # navbatda kartalarning to'liq UID'i bor — boshqa foydalanuvchilar o'qimasin
  chmod 0700 "$STATE_DIR"
  cat > "$WRAPPER" <<'EOF'
#!/bin/sh
exec python3 /opt/parvoz-gate/parvoz_gate.py "$@"
EOF
  chmod 0755 "$WRAPPER"
}

# Tarmoqni kutmaydi: tegishlar internet bo'lmasa ham qabul qilinib, navbatga yoziladi.
# Himoya: root, lekin hech qanday imtiyozsiz (capability yo'q); fayl tizimi faqat o'qish uchun,
# yozish faqat /var/lib/parvoz-gate ga. PrivateDevices/DevicePolicy/DeviceAllow/ProtectClock QO'SHILMAYDI —
# ular /dev/input ni yopib, o'qigichlarni ishlamay qo'yadi.
write_unit() {
  cat > "$UNIT" <<'EOF'
[Unit]
Description=Parvoz Gate - maktab kirishidagi USB NFC o'qigichlar
After=network.target
StartLimitIntervalSec=0

[Service]
Type=simple
ExecStart=/usr/bin/python3 /opt/parvoz-gate/parvoz_gate.py run
Restart=always
RestartSec=3
User=root
Nice=-5
StateDirectory=parvoz-gate
StateDirectoryMode=0700
UMask=0077
CapabilityBoundingSet=
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
RestrictRealtime=yes
RestrictNamespaces=yes
LockPersonality=yes
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6 AF_NETLINK

[Install]
WantedBy=multi-user.target
EOF
  chmod 0644 "$UNIT"
}

# Kirish nuqtasi kompyuteri uxlamasin (eski noutbuk qopqog'i yopilsa ham).
# Qaytarish: sudo systemctl unmask sleep.target suspend.target hibernate.target hybrid-sleep.target suspend-then-hibernate.target
keep_awake() {
  # shellcheck disable=SC2086 # ro'yxat ataylab so'zlarga bo'linadi
  if systemctl mask $SLEEP_TARGETS >/dev/null 2>&1; then
    say "Uyqu rejimi o'chirildi — kompyuter doim yoniq turadi."
  else
    say "Ogohlantirish: uyqu rejimini o'chirib bo'lmadi — kompyuter sozlamalarida «Uyqu» (Suspend) ni o'chiring."
  fi
}

pair_device() {
  [ -n "$CODE" ] || return 0
  say "Qurilma maktabga ulanmoqda..."
  "$PYTHON" "$AGENT" pair "$CODE" --server "$BASE" \
    || die "qurilma ulanmadi (sabab yuqorida). Paneldan yangi kod olib, buyruqni qayta ishga tushiring."
}

start_service() {
  { systemctl daemon-reload && systemctl enable parvoz-gate && systemctl restart parvoz-gate; } \
    || die "parvoz-gate xizmatini ishga tushirib bo'lmadi: journalctl -u parvoz-gate"
}

summary() {
  say ""
  if [ ! -f "$CONFIG" ]; then
    say "Parvoz Gate o'rnatildi, lekin qurilma hali maktabga ulanmagan."
    say "Maktab panelida «Kirish nuqtalari» → «Qurilma qo'shish» bo'limidan kod oling va buyruqni kod bilan qayta ishga tushiring:"
    say "  $INSTALL_CMD"
    return 0
  fi
  name="$("$PYTHON" -c 'import json, sys; c = json.load(open(sys.argv[1])); print(c.get("deviceName") or "?", "-", c.get("schoolName") or "?")' "$CONFIG" 2>/dev/null || echo "?")"
  say "Tayyor! Parvoz Gate ishlayapti: $name"
  say "Endi har bir o'qigichga bitta karta tegizing — panelda qurilma «Onlayn» bo'ladi."
  say "Tok o'chib-yonganda kompyuter o'zi yonishi uchun BIOS'da «Restore on AC Power Loss» → «Power On» qiling."
  say "Holat:  sudo parvoz-gate status"
  say "Jurnal: journalctl -u parvoz-gate -f"
}

check_system
ensure_python
download_agent
install_files
write_unit
keep_awake
pair_device
start_service
summary
