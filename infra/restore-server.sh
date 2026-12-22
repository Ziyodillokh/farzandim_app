#!/usr/bin/env bash
# =============================================================================
# Parvoz — yangi PROD serverni bir buyruq bilan tiklash (farzandimedu.uz)
# -----------------------------------------------------------------------------
# Toza Ubuntu 24.04 (2 vCPU / 4 GB / 60 GB) serverda ROOT sifatida:
#   curl -fsSL https://raw.githubusercontent.com/Ziyodillokh/farzandim_app/ops/server-restore/infra/restore-server.sh | bash
# Ixtiyoriy parametrlar:
#   ... | bash -s -- --domain farzandimedu.uz    # boshqa domen (sinov uchun)
#   ... | bash -s -- --reset-password            # farzandim'ga yangi parol
#
# Natija — .github/workflows/deploy-test.yml va deploy-landing.yml O'ZGARISHSIZ
# ishlaydi (GitHub secrets SSH_HOST / SSH_USER / SSH_PASSWORD yangilangach):
#   • farzandim (sudo guruhida; parol oxirida BIR MARTA chiqadi) + ~/new-platform
#   • PostgreSQL 16 (farzandim_v2), MinIO :9100/:9101 (faqat 127.0.0.1, sha256 qotirilgan)
#   • systemd farzandim-v2-backend (:3100), pm2 v2-admin (:3101) — kodni CI yuklaydi
#   • nginx — website/deploy/nginx_switch.py tahrirlay oladigan shaklda; TLS: DNS shu
#     serverga qarasa Let's Encrypt, aks holda vaqtinchalik self-signed
#   • sudoers (faqat CI buyruqlari), ufw, fail2ban, unattended-upgrades, 2 GB swap,
#     kundalik lokal pg_dump (oxirgi 7 ta)
# Idempotent: qayta ishga tushirish xavfsiz — secretlar, .env, baza va parol saqlanadi.
# Repo OMMAVIY: bu faylda secret YO'Q — hammasi serverda openssl bilan yaratiladi.
# =============================================================================
set -Eeuo pipefail

DOMAIN="farzandimedu.uz"
RESET_PASSWORD=0

APP_USER="farzandim"
APP_HOME="/home/$APP_USER"
BASE="$APP_HOME/new-platform"              # deploy-test.yml: REMOTE_BASE
DB_NAME="farzandim_v2"
DB_USER="farzandim_v2"
BACKEND_PORT=3100
ADMIN_PORT=3101
MINIO_API_PORT=9100
MINIO_CONSOLE_PORT=9101
MINIO_ROOT_USER="farzandimv2"
NODE_MAJOR=22                              # deploy-test.yml: NODE_VERSION '22'
# MinIO upstream arxivlangan (dl.min.io → 410). So'nggi rasmiy binar reliz GitHub'da;
# sha256 qotirilgan (relizning .sha256sum fayli va GitHub digest bilan bir xil).
MINIO_RELEASE="RELEASE.2025-09-07T16-13-09Z"
MINIO_SHA256_AMD64="7c5bd8512c6e966455b1d198209358b2d191c77a83ab377c4073281065fb855f"
MINIO_SHA256_ARM64="5c83cd2cf151717ba0243f73e1c7802ff36e272b67144bdd7f1f7d684fd6f03d"
RELEASES="/var/www/parvoz-releases"        # website/deploy/server-deploy.sh bilan bir xil
TLS_DIR="/etc/nginx/parvoz-tls"            # fullchain/privkey symlink: LE yoki self-signed
STATE_DIR="/var/lib/parvoz-restore"
LOG="/var/log/parvoz-restore.log"          # apt/npm/certbot chiqishi (secret yozilmaydi)
DB_BACKUP_DIR="/var/backups/parvoz-db"
NGINX_BAK="/var/backups/parvoz-nginx/restore-$(date +%Y%m%d-%H%M%S)"

STEP=0
STEPS=13
WARNINGS=()
NEW_USER=0
CHANGED=0
FAILED=0
ARCH=""
MY_IPS=""
TLS_STATE="selfsigned"
APP_PASSWORD=""

if [ -t 1 ]; then
  B=$'\033[1m' CY=$'\033[1;36m' GR=$'\033[1;32m' YE=$'\033[1;33m' RD=$'\033[1;31m' N=$'\033[0m'
else
  B="" CY="" GR="" YE="" RD="" N=""
fi

step() { STEP=$((STEP + 1)); printf '\n%s==> [%d/%d] %s%s\n' "$CY" "$STEP" "$STEPS" "$*" "$N"; }
info() { printf '    %s\n' "$*"; }
ok()   { printf '    %s✓%s %s\n' "$GR" "$N" "$*"; }
warn() { WARNINGS+=("$*"); printf '    %s! %s%s\n' "$YE" "$*" "$N"; }
die()  { printf '\n%sXATO: %s%s\n' "$RD" "$*" "$N" >&2; exit 1; }
trap 'printf "\n%sXATO (qator %s): %s%s\nTuzating va skriptni qayta ishga tushiring — bu xavfsiz (idempotent). Log: %s\n" "$RD" "$LINENO" "$BASH_COMMAND" "$N" "$LOG" >&2' ERR

export DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1

quiet() {  # buyruq chiqishi logga; xato bo'lsa oxirgi qatorlar ko'rsatiladi
  if "$@" >>"$LOG" 2>&1; then return 0; fi
  tail -n 20 "$LOG" >&2
  return 1
}

apt_q() {  # apt-get: dpkg qulfini kutadi (yangi VPS'da avtoyangilanish ishlayotgan bo'ladi)
  local i
  for i in 1 2 3; do
    if apt-get -y -q -o DPkg::Lock::Timeout=600 -o Dpkg::Options::=--force-confdef \
        -o Dpkg::Options::=--force-confold "$@" >>"$LOG" 2>&1; then return 0; fi
    sleep $((i * 15))
  done
  tail -n 25 "$LOG" >&2
  die "apt-get $1 bajarilmadi (to'liq log: $LOG)"
}

put_file() {  # put_file <yo'l> <rejim> [egasi] < matn — o'zgarmagan bo'lsa yozmaydi; CHANGED=1/0
  local dst="$1" mode="$2" owner="${3:-root:root}" tmp
  tmp="$(mktemp)"
  cat > "$tmp"
  if [ -f "$dst" ] && cmp -s "$tmp" "$dst"; then
    CHANGED=0
  else
    CHANGED=1
    install -D -m "$mode" "$tmp" "$dst"
  fi
  rm -f "$tmp"
  chown "$owner" "$dst"
  chmod "$mode" "$dst"
}

secret() {  # secret <nom> <bayt> — ~/new-platform/secrets/<nom> (yo'q bo'lsa yaratiladi)
  local f="$BASE/secrets/$1"
  if [ ! -s "$f" ]; then
    (umask 077 && openssl rand -hex "$2" > "$f.tmp")
    mv -f "$f.tmp" "$f"
    chown "$APP_USER:$APP_USER" "$f"
  fi
  cat "$f"
}

wait_until() {  # wait_until <soniya> <buyruq...>
  local n="$1" i
  shift
  for i in $(seq 1 "$n"); do
    if "$@" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  return 1
}

as_app() { runuser -u "$APP_USER" -- env HOME="$APP_HOME" "$@"; }
pg() { runuser -u postgres -- "$@"; }
gen_password() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | cut -c1-24; }
node_ok() { command -v node >/dev/null 2>&1 && [ "$(node -p 'process.versions.node.split(".")[0]')" = "$NODE_MAJOR" ]; }

usage() {
  printf '%s\n' "Foydalanish (root): curl -fsSL <...>/infra/restore-server.sh | bash -s -- [--domain DOMEN] [--reset-password]"
}

parse_args() {
  while [ $# -gt 0 ]; do
    case "$1" in
      --domain) [ $# -ge 2 ] || die "--domain qiymati kerak"; DOMAIN="$2"; shift 2 ;;
      --domain=*) DOMAIN="${1#*=}"; shift ;;
      --reset-password) RESET_PASSWORD=1; shift ;;
      -h|--help) usage; exit 0 ;;
      *) usage; die "noma'lum parametr: $1" ;;
    esac
  done
  [[ "$DOMAIN" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] \
    || die "domen noto'g'ri: '$DOMAIN'"
}

preflight() {
  [ "$(id -u)" -eq 0 ] || die "root sifatida ishga tushiring (sudo -i, keyin buyruqni qaytaring)"
  local os_id os_ver
  # shellcheck source=/dev/null
  os_id="$(. /etc/os-release && printf '%s' "${ID:-}")"
  # shellcheck source=/dev/null
  os_ver="$(. /etc/os-release && printf '%s' "${VERSION_ID:-}")"
  [ "$os_id" = ubuntu ] || die "faqat Ubuntu uchun (topildi: ${os_id:-?})"
  [ "$os_ver" = "24.04" ] || warn "Ubuntu 24.04 kutilgan, bu $os_ver — davom etamiz"
  [ -d /run/systemd/system ] || die "systemd ishlamayapti"
  ARCH="$(dpkg --print-architecture)"
  case "$ARCH" in amd64|arm64) ;; *) die "arxitektura qo'llab-quvvatlanmaydi: $ARCH" ;; esac
  install -d -m 700 "$STATE_DIR"
  touch "$LOG"
  chmod 600 "$LOG"
  info "domen: $DOMAIN · arxitektura: $ARCH · batafsil log: $LOG"
}

# ── 1. Paketlar ───────────────────────────────────────────────────────────────
install_packages() {
  step "Paketlar: nginx, PostgreSQL 16, Node.js $NODE_MAJOR, pm2, certbot, ufw, fail2ban..."
  apt_q update
  apt_q install ca-certificates curl gnupg openssl sudo rsync python3 python3-systemd dnsutils \
    iproute2 tzdata nginx postgresql-16 postgresql-client-16 certbot ufw fail2ban unattended-upgrades
  ok "tizim paketlari o'rnatildi"
  if node_ok; then
    ok "Node.js $(node -v) bor"
  else
    install -d -m 755 /etc/apt/keyrings
    curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
      | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
    printf 'deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_%s.x nodistro main\n' \
      "$NODE_MAJOR" > /etc/apt/sources.list.d/nodesource.list
    apt_q update
    apt_q install nodejs
    node_ok || die "Node.js $NODE_MAJOR o'rnatilmadi"
    ok "Node.js $(node -v) o'rnatildi (NodeSource)"
  fi
  if command -v pm2 >/dev/null 2>&1; then
    ok "pm2 bor"
  else
    quiet npm install -g pm2 || die "pm2 o'rnatilmadi (log: $LOG)"
    ok "pm2 o'rnatildi"
  fi
}

# ── 2. Swap ───────────────────────────────────────────────────────────────────
setup_swap() {
  step "Swap (2 GB — 4 GB RAM'da build/migratsiya cho'qqilari uchun)"
  if [ -n "$(swapon --show --noheadings 2>/dev/null)" ]; then ok "swap allaqachon bor"; return 0; fi
  if [ ! -f /swapfile ]; then
    fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
  fi
  if swapon /swapfile 2>/dev/null; then
    grep -q '^/swapfile ' /etc/fstab || printf '/swapfile none swap sw 0 0\n' >> /etc/fstab
    ok "2 GB swap yoqildi"
  else
    rm -f /swapfile
    warn "swap yoqilmadi (virtualizatsiya cheklovi?) — swap'siz davom etamiz"
  fi
}

# ── 3. Foydalanuvchi va papkalar ──────────────────────────────────────────────
setup_user() {
  step "Foydalanuvchi $APP_USER va papkalar"
  if id "$APP_USER" >/dev/null 2>&1; then
    ok "$APP_USER bor"
  else
    useradd -m -s /bin/bash "$APP_USER"
    NEW_USER=1
    ok "$APP_USER yaratildi (parol oxirida o'rnatiladi)"
  fi
  usermod -aG sudo "$APP_USER"      # deploy-landing.yml: `sudo -S` (parol bilan) server-deploy.sh
  chmod o+x "$APP_HOME"             # nginx (www-data) ~/new-platform/flutter'ga kira olsin
  local d
  for d in "$BASE" "$BASE/backend" "$BASE/admin-web" "$BASE/flutter" "$BASE/flutter/parent" \
      "$BASE/flutter/child" "$APP_HOME/parvoz-deploy"; do
    install -d -o "$APP_USER" -g "$APP_USER" -m 755 "$d"
  done
  for d in "$BASE/secrets" "$BASE/backups" "$BASE/minio-data"; do
    install -d -o "$APP_USER" -g "$APP_USER" -m 700 "$d"
  done
  install -d -m 755 /var/www "$RELEASES" /var/www/certbot "$TLS_DIR"
  install -d -m 700 /var/backups/parvoz-nginx
  ok "$BASE/{backend,admin-web,flutter,secrets,backups}, $APP_HOME/parvoz-deploy, $RELEASES"
}

# ── 4. PostgreSQL ─────────────────────────────────────────────────────────────
setup_postgres() {
  step "PostgreSQL 16: baza $DB_NAME, rol $DB_USER (faqat localhost)"
  systemctl enable --now postgresql >/dev/null 2>&1 || true
  wait_until 60 pg pg_isready -q || die "PostgreSQL ishga tushmadi (journalctl -u postgresql@16-main)"
  local pass ver
  pass="$(secret db_pass 24)"
  pg psql -X -q -v ON_ERROR_STOP=1 <<SQL
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '$DB_USER') THEN CREATE ROLE $DB_USER LOGIN; END IF;
END \$\$;
ALTER ROLE $DB_USER WITH LOGIN PASSWORD '$pass';
SQL
  if [ "$(pg psql -XtAc "SELECT 1 FROM pg_database WHERE datname = '$DB_NAME'")" = 1 ]; then
    ok "baza bor — ma'lumotlarga tegilmadi"
  else
    pg createdb -O "$DB_USER" "$DB_NAME"
    ok "baza yaratildi (jadvallarni CI'dagi 'prisma migrate deploy' yaratadi)"
  fi
  pg psql -X -q -v ON_ERROR_STOP=1 -d "$DB_NAME" <<SQL
GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;
ALTER SCHEMA public OWNER TO $DB_USER;
SQL
  ver="$(pg psql -XtAc 'show server_version_num')"
  [ "$ver" -ge 160000 ] || warn "PostgreSQL $ver — 16 kutilgan"
  ok "PostgreSQL $((ver / 10000)).$((ver % 10000)) tayyor"
}

# ── 5. MinIO ──────────────────────────────────────────────────────────────────
setup_minio() {
  step "MinIO ($MINIO_RELEASE) — 127.0.0.1:$MINIO_API_PORT, konsol :$MINIO_CONSOLE_PORT"
  local bin=/usr/local/bin/minio want got tmp url restart=0
  if [ "$ARCH" = arm64 ]; then want="$MINIO_SHA256_ARM64"; else want="$MINIO_SHA256_AMD64"; fi
  got=""
  if [ -f "$bin" ]; then got="$(sha256sum "$bin" | cut -d' ' -f1)"; fi
  if [ "$got" = "$want" ]; then
    ok "MinIO binari bor (sha256 to'g'ri)"
  else
    url="https://github.com/minio/minio/releases/download/$MINIO_RELEASE/minio.linux-$ARCH.$MINIO_RELEASE"
    tmp="$(mktemp)"
    curl -fsSL --retry 3 --connect-timeout 20 -o "$tmp" "$url" || { rm -f "$tmp"; die "MinIO yuklab bo'lmadi: $url"; }
    got="$(sha256sum "$tmp" | cut -d' ' -f1)"
    [ "$got" = "$want" ] || { rm -f "$tmp"; die "MinIO sha256 MOS EMAS (kutilgan $want, kelgan $got) — o'rnatilmadi"; }
    install -m 755 "$tmp" "$bin"
    rm -f "$tmp"
    restart=1
    ok "MinIO yuklandi, sha256 tekshirildi"
  fi
  # root paroli faqat root o'qiy oladigan faylda (unit fayli hammaga ochiq bo'ladi)
  local minio_pass
  minio_pass="$(secret minio_root 24)"
  put_file /etc/default/farzandim-v2-minio 600 <<ENV
MINIO_ROOT_USER=$MINIO_ROOT_USER
MINIO_ROOT_PASSWORD=$minio_pass
ENV
  if [ "$CHANGED" = 1 ]; then restart=1; fi
  put_file /etc/systemd/system/farzandim-v2-minio.service 644 <<UNIT
[Unit]
Description=Parvoz MinIO (farzandim v2, faqat 127.0.0.1)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$APP_USER
Group=$APP_USER
EnvironmentFile=/etc/default/farzandim-v2-minio
ExecStart=$bin server $BASE/minio-data --address 127.0.0.1:$MINIO_API_PORT --console-address 127.0.0.1:$MINIO_CONSOLE_PORT
Restart=always
RestartSec=5
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
UNIT
  if [ "$CHANGED" = 1 ]; then restart=1; fi
  systemctl daemon-reload
  systemctl enable farzandim-v2-minio.service >/dev/null 2>&1
  if [ "$restart" = 1 ]; then systemctl restart farzandim-v2-minio.service; else systemctl start farzandim-v2-minio.service; fi
  wait_until 60 curl -fsS --max-time 3 "http://127.0.0.1:$MINIO_API_PORT/minio/health/live" \
    || die "MinIO javob bermadi (journalctl -u farzandim-v2-minio -n 50)"
  ok "MinIO ishlayapti (bucket'larni backend o'zi yaratadi)"
}

# ── 6. Backend: .env + systemd ────────────────────────────────────────────────
write_env() {
  local envf="$BASE/backend/.env"
  if [ -s "$envf" ]; then
    ok ".env bor — tegilmadi (secretlar va qo'lda kiritilgan kalitlar saqlanadi)"
    return 0
  fi
  local db_pass jwt_access jwt_refresh admin_access admin_refresh school_jwt minio_pass tg_fill today
  db_pass="$(secret db_pass 24)"
  jwt_access="$(secret jwt_access 32)"
  jwt_refresh="$(secret jwt_refresh 32)"
  admin_access="$(secret admin_jwt_access 32)"
  admin_refresh="$(secret admin_jwt_refresh 32)"
  school_jwt="$(secret school_jwt 32)"
  minio_pass="$(secret minio_root 24)"
  tg_fill="$(openssl rand -hex 24)"   # ommaviy to'ldiruvchi bo'lmasin: token Telegram login HMAC kaliti
  today="$(date -u +%F)"
  put_file "$envf" 600 "$APP_USER:$APP_USER" <<ENV
# Parvoz backend .env — infra/restore-server.sh yaratdi ($today).
# Ichki secretlar shu serverda openssl bilan yaratilgan (nusxasi: ~/new-platform/secrets/).
# "TO'LDIRING" bo'limini egasi to'ldiradi, keyin: sudo systemctl restart farzandim-v2-backend
# Izohdagi (#) kalitlarni faqat TO'LIQ qiymat bilan oching — bo'sh "KEY=" backendni yiqitadi.

NODE_ENV=production
PORT=$BACKEND_PORT
HOST=127.0.0.1
LOG_LEVEL=info
CORS_ORIGINS=https://$DOMAIN,https://www.$DOMAIN
DATABASE_URL="postgresql://$DB_USER:$db_pass@localhost:5432/$DB_NAME?schema=public"
PUBLIC_BASE_URL=https://$DOMAIN
PUBLIC_API_URL=https://$DOMAIN/api

JWT_ACCESS_SECRET=$jwt_access
JWT_REFRESH_SECRET=$jwt_refresh
JWT_ACCESS_EXPIRES=15m
JWT_REFRESH_EXPIRES=30d
ADMIN_JWT_ACCESS_SECRET=$admin_access
ADMIN_JWT_REFRESH_SECRET=$admin_refresh
ADMIN_JWT_ACCESS_EXPIRES=15m
ADMIN_JWT_REFRESH_EXPIRES=30d
SCHOOL_JWT_SECRET=$school_jwt
# SCHOOL_DATA_KEY ATAYLAB bo'sh: birinchi backend deploy'da deploy-test.yml uni GitHub secret
# SCHOOL_DATA_KEY'dan yozadi. Bu yerda yangi kalit yaratilmaydi — aks holda secret'dan farq
# qilib, shu kalit bilan shifrlangan zaxira ma'lumotlari ochilmay qoladi.
SCHOOL_DATA_KEY=

MINIO_ENDPOINT=http://127.0.0.1:$MINIO_API_PORT
MINIO_ACCESS_KEY=$MINIO_ROOT_USER
MINIO_SECRET_KEY=$minio_pass
MINIO_PUBLIC_URL=https://$DOMAIN/storage

# ═══ TO'LDIRING — tashqi xizmat kalitlari (bo'sh = shu funksiya o'chiq) ═══
# Telegram login: token >= 40 belgi SHART. Hozir tasodifiy to'ldiruvchi turibdi (backend
# ishga tushsin); haqiqiy token qo'yilguncha Telegram orqali kirish ishlamaydi.
TELEGRAM_BOT_TOKEN=0000000000:PLACEHOLDER_$tg_fill
TELEGRAM_BOT_USERNAME=CHANGE_ME_bot
# Support chat -> Telegram guruh (ixtiyoriy):
# TELEGRAM_BOT_TOKEN_SUPPORT=
# TELEGRAM_BOT_USERNAME_SUPPORT=
# SUPPORT_CHAT_ID=
FIREBASE_SERVICE_ACCOUNT_BASE64=
ANTHROPIC_API_KEY=
ESKIZ_EMAIL=
ESKIZ_PASSWORD=
ESKIZ_FROM=4546
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
PAYME_MERCHANT_ID=
PAYME_MERCHANT_KEY=
PAYME_ACCOUNT_FIELD=payment_id
PAYME_FISCAL_MXIK=
PAYME_FISCAL_PACKAGE_CODE=
PAYME_FISCAL_VAT_PERCENT=0
CLICK_SERVICE_ID=
CLICK_MERCHANT_ID=
CLICK_SECRET_KEY=
CLICK_MERCHANT_USER_ID=
UZUM_MERCHANT_SERVICE_ID=
UZUM_SECRET_KEY=
UZUM_API_BASE=
UZUM_MERCHANT_USERNAME=
UZUM_MERCHANT_PASSWORD=
UZUM_MERCHANT_API_SERVICE_ID=
PAYMENT_WEBHOOK_IPS=
# Google: web client ID backend/.env.example'da (maxfiy emas) — Android/iOS ID'lari bilan, vergul orqali
GOOGLE_CLIENT_IDS=
APPLE_SERVICE_ID=
APPLE_IAP_SHARED_SECRET=
# Ommaviy qiymatlar (repo'dan): ota-ona iOS ilovasi
APPLE_BUNDLE_ID=uz.parvoz.parent
APPLE_APP_APPLE_ID=6798972223
APPLE_IAP_ONLINE_CHECKS=false
# Do'kon tekshiruvchilari / demo maktab (ixtiyoriy)
PLAY_REVIEW_FAMILY_CODE=
APP_REVIEW_FAMILY_CODES=
PLAY_REVIEW_PARENT_EMAIL=
DEMO_SCHOOL_ENABLED=
DEMO_REVIEWER_PASSWORD=
# Panel 2FA: bo'sh = o'chiq (egasi qarori 2026-12-14); yoqish: true
SCHOOL_WEB_TOTP_REQUIRED=
TRUST_PROXY=
CHILD_AVATAR_PUBLIC_LEGACY=
ENV
  ok ".env yozildi: ichki secretlar yaratildi, tashqi kalitlar bo'sh (TO'LDIRING)"
}

setup_backend() {
  step "Backend: .env + systemd farzandim-v2-backend (:$BACKEND_PORT)"
  write_env
  put_file /etc/systemd/system/farzandim-v2-backend.service 644 <<UNIT
[Unit]
Description=Parvoz backend (NestJS, farzandim v2, :$BACKEND_PORT)
After=network-online.target postgresql.service farzandim-v2-minio.service
Wants=network-online.target

[Service]
Type=simple
User=$APP_USER
Group=$APP_USER
WorkingDirectory=$BASE/backend
Environment=NODE_ENV=production
EnvironmentFile=$BASE/backend/.env
ExecStart=/usr/bin/node $BASE/backend/dist/main.js
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
UNIT
  local unit_changed="$CHANGED"
  systemctl daemon-reload
  systemctl enable farzandim-v2-backend.service >/dev/null 2>&1
  if [ -f "$BASE/backend/dist/main.js" ]; then
    if [ "$unit_changed" = 1 ]; then
      ok "unit yangilandi — keyingi deploy restart'ida qo'llanadi (ishlab turgan servisga tegilmadi)"
    else
      ok "unit o'zgarmagan; ishlab turgan servisga tegilmadi"
    fi
  else
    ok "enable qilindi — kodni deploy-test.yml yuklab, o'zi ishga tushiradi"
  fi
}

# ── 7. pm2 ────────────────────────────────────────────────────────────────────
setup_pm2() {
  step "pm2: v2-admin (:$ADMIN_PORT) ecosystem + boot'da avtostart"
  put_file "$BASE/ecosystem.config.js" 644 "$APP_USER:$APP_USER" <<ECO
// infra/restore-server.sh. deploy-test.yml: pm2 start ~/new-platform/ecosystem.config.js --only v2-admin
module.exports = {
  apps: [
    {
      name: 'v2-admin',
      cwd: '$BASE/admin-web',
      script: '$BASE/admin-web/node_modules/next/dist/bin/next',
      args: 'start -p $ADMIN_PORT -H 127.0.0.1',
      env: { NODE_ENV: 'production' },
      max_restarts: 10,
      autorestart: true,
    },
  ],
};
ECO
  local unit="pm2-$APP_USER.service"
  if [ ! -f "/etc/systemd/system/$unit" ]; then
    quiet env PATH="$PATH:/usr/bin" pm2 startup systemd -u "$APP_USER" --hp "$APP_HOME" \
      || die "pm2 startup bajarilmadi (log: $LOG)"
  fi
  if ! systemctl is-active --quiet "$unit"; then
    if [ ! -s "$APP_HOME/.pm2/dump.pm2" ]; then
      # bo'sh ro'yxat saqlanadi — aks holda boot'dagi `pm2 resurrect` xato bilan tugaydi
      quiet as_app pm2 save --force || true
      quiet as_app pm2 kill || true
    fi
    systemctl enable --now "$unit" >/dev/null 2>&1 || warn "$unit ishga tushmadi — systemctl status $unit"
  fi
  ok "pm2 tayyor (v2-admin'ni CI ishga tushiradi va 'pm2 save' qiladi)"
}

# ── 8. sudoers ────────────────────────────────────────────────────────────────
setup_sudoers() {
  step "sudoers: CI uchun parolsiz buyruqlar (faqat ro'yxatdagilar)"
  local tmp
  tmp="$(mktemp)"
  cat > "$tmp" <<SUDO
# infra/restore-server.sh — deploy-test.yml parolsiz bajaradigan buyruqlar (faqat shular).
# deploy-landing.yml esa sudo -S (parol bilan) ishlatadi: $APP_USER sudo guruhida.
$APP_USER ALL=(root) NOPASSWD: /usr/bin/systemctl restart farzandim-v2-backend.service, \\
    /usr/bin/systemctl restart farzandim-v2-minio.service, \\
    /usr/bin/systemctl reload nginx, /usr/bin/systemctl restart nginx, \\
    /usr/bin/journalctl -u farzandim-v2-backend.service -n 60 --no-pager
SUDO
  if ! visudo -cqf "$tmp"; then rm -f "$tmp"; die "sudoers sintaksisi xato"; fi
  put_file /etc/sudoers.d/farzandim-v2 440 < "$tmp"
  rm -f "$tmp"
  visudo -cq || die "visudo -c xato — /etc/sudoers.d ni tekshiring"
  ok "/etc/sudoers.d/farzandim-v2 (visudo -c: OK)"
}

# ── 9. nginx ──────────────────────────────────────────────────────────────────
site_template() {  # ⚠️ 'location /' va '= /…html' tanalari nginx_switch.py _root_body/_file_body bilan AYNAN bir xil
  cat <<'NGX'
# ─────────────────────────────────────────────────────────────────────
# @DOMAIN@ — Parvoz prod (infra/restore-server.sh yaratdi)
#   /             → statik sayt: /var/www/parvoz-site → /var/www/parvoz-releases/<ts>
#                   (deploy-landing.yml → website/deploy/server-deploy.sh boshqaradi)
#   /api          → backend (NestJS, :3100)        /socket.io/   → backend realtime
#   /storage/     → MinIO (:9100)                  /kirolmaysan  → admin panel (Next.js, :3101)
#   /app/ /child/ → Flutter web (~/new-platform/flutter/{parent,child})
#   /ota-ona /parent /bola /growth → do'kon havolalari (conf.d/parvoz-store-links.conf)
# TLS: /etc/nginx/parvoz-tls/*.pem — symlink (Let's Encrypt yoki vaqtinchalik self-signed).
# ⚠️ 443-blokka regex location QO'SHMANG va sayt yo'llari (/school/, /maktab/, /k/...) uchun
#    alohida location yozmang — nginx_switch.py deploy'ni to'xtatadi. Ular 'location /' da.
# ─────────────────────────────────────────────────────────────────────
server {
    listen 80;
    listen [::]:80;
    server_name @DOMAIN@ www.@DOMAIN@;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }
    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name @DOMAIN@ www.@DOMAIN@;

    ssl_certificate /etc/nginx/parvoz-tls/fullchain.pem;
    ssl_certificate_key /etc/nginx/parvoz-tls/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:ParvozTLS:10m;
    ssl_session_timeout 1d;
    ssl_session_tickets off;

    client_max_body_size 110M;

    # ── backend API (:3100) — yalang'och /api ham ──
    location /api {
        proxy_pass http://127.0.0.1:3100;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
    # ── realtime (socket.io) → :3100 ──
    location /socket.io/ {
        proxy_pass http://127.0.0.1:3100;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 86400s;
    }
    # ── MinIO (:9100) ──
    location /storage/ {
        proxy_pass http://127.0.0.1:9100/;
        proxy_set_header Host $host;
    }
    # ── admin panel (Next.js :3101) — admin-web/next.config.ts basePath bilan BIR XIL ──
    location /kirolmaysan {
        proxy_pass http://127.0.0.1:3101;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
    # ── Flutter web (deploy-test.yml → ~/new-platform/flutter) ──
    location /app/ {
        alias @BASE@/flutter/parent/;
        try_files $uri $uri/ /app/index.html;
    }
    location /child/ {
        alias @BASE@/flutter/child/;
        try_files $uri $uri/ /child/index.html;
    }
    # ── qisqa do'kon havolalari (server-deploy.sh bularning 302 holatini qo'riqlaydi) ──
    location = /ota-ona { return 302 $parvoz_parent_store; }
    location = /parent  { return 302 $parvoz_parent_store; }
    location = /bola    { return 302 "https://play.google.com/store/apps/details?id=com.farzandim.growth"; }
    location = /growth  { return 302 "https://play.google.com/store/apps/details?id=com.farzandim.growth"; }

    # ── do'kon sahifalari havola qiladigan hujjatlar (sayt root'idan) ──
    location = /privacy.html {
        # parvoz-site:managed
        root /var/www/parvoz-site;
        try_files $uri $uri.html =404;
        error_page 404 /404.html;
        expires 5m;
    }
    location = /account-deletion.html {
        # parvoz-site:managed
        root /var/www/parvoz-site;
        try_files $uri $uri.html =404;
        error_page 404 /404.html;
        expires 5m;
    }

    # ── asosiy sayt (+ /school/, /maktab/, /monitoring/, /k/, /gate/, /xodim, /link, /download/) ──
    location / {
        # parvoz-site:managed — .github/workflows/deploy-landing.yml boshqaradi, qo'lda tahrirlamang
        root /var/www/parvoz-site;
        index index.html;
        try_files $uri $uri.html $uri/ =404;
        error_page 404 /404.html;
        expires 5m;
        location /assets/img/ {
            expires 1y;   # fayl nomida kontent-xesh bor
        }
        location /download/ {
            # APK telefonga «ilova» bo'lib tanilsin (octet-stream emas) — fetch-staff-apk.sh qo'yadi
            types { application/vnd.android.package-archive apk; application/json json; }
            expires 5m;
        }
    }
}
NGX
}

render_site() {
  local tpl
  tpl="$(site_template)"
  tpl="${tpl//@DOMAIN@/$DOMAIN}"
  tpl="${tpl//@BASE@/$BASE}"
  if [ ! -e /proc/net/if_inet6 ]; then tpl="$(printf '%s\n' "$tpl" | grep -v 'listen \[::\]')"; fi
  printf '%s\n' "$tpl"
}

link_tls() {  # LE sertifikati bo'lsa — unga, aks holda self-signed'ga
  local src="$TLS_DIR/selfsigned"
  if [ -s "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; then src="/etc/letsencrypt/live/$DOMAIN"; TLS_STATE="letsencrypt"; fi
  ln -sfn "$src/fullchain.pem" "$TLS_DIR/fullchain.pem"
  ln -sfn "$src/privkey.pem" "$TLS_DIR/privkey.pem"
}

ensure_selfsigned() {  # server-deploy.sh 443'ni 127.0.0.1 orqali tekshiradi — TLS DNS'dan oldin ham kerak
  local d="$TLS_DIR/selfsigned"
  install -d -m 700 "$d"
  if [ -s "$d/fullchain.pem" ] && [ -s "$d/privkey.pem" ]; then return 0; fi
  quiet openssl req -x509 -nodes -newkey rsa:2048 -days 825 -subj "/CN=$DOMAIN" \
    -addext "subjectAltName=DNS:$DOMAIN,DNS:www.$DOMAIN" \
    -keyout "$d/privkey.pem" -out "$d/fullchain.pem" || die "self-signed sertifikat yaratilmadi"
  chmod 600 "$d/privkey.pem"
}

setup_nginx() {
  step "nginx: $DOMAIN + www (server-deploy.sh / nginx_switch.py formatida)"
  local avail="/etc/nginx/sites-available/$DOMAIN" new="$STATE_DIR/site.conf.new" out
  put_file /etc/nginx/conf.d/parvoz-store-links.conf 644 <<'NGX'
# infra/restore-server.sh (nusxasi: landingfarzandim/parvoz-store-links.nginx).
# /ota-ona va /parent — iPhone'da App Store, qolganida Google Play. `map` faqat http kontekstida.
map $http_user_agent $parvoz_parent_store {
    default                "https://play.google.com/store/apps/details?id=com.farzandim.parent";
    "~*(iPhone|iPad|iPod)" "https://apps.apple.com/app/id6798972223";
}
NGX
  render_site > "$new"
  if [ -f "$avail" ] && ! cmp -s "$avail" "$new"; then
    install -d -m 700 "$NGINX_BAK"
    cp -a "$avail" "$NGINX_BAK/"
    info "oldingi konfig zaxirasi: $NGINX_BAK/$DOMAIN"
  fi
  put_file "$avail" 644 < "$new"
  rm -f "$new"
  ln -sfn "$avail" "/etc/nginx/sites-enabled/$DOMAIN"
  rm -f /etc/nginx/sites-enabled/default
  ensure_selfsigned
  link_tls
  if ! out="$(nginx -t 2>&1)"; then
    printf '%s\n' "$out" >&2
    if [ -f "$NGINX_BAK/$DOMAIN" ]; then cp -a "$NGINX_BAK/$DOMAIN" "$avail"; info "oldingi konfig qaytarildi"; fi
    die "nginx -t xato (yuqorida)"
  fi
  systemctl enable nginx >/dev/null 2>&1
  systemctl reload-or-restart nginx
  ok "nginx -t OK, nginx qayta yuklandi (TLS: $TLS_STATE)"
}

# ── 10. TLS (Let's Encrypt) ───────────────────────────────────────────────────
my_ips() {  # shu serverning manzillari: interfeyslar + tashqaridan ko'rinadigani (NAT bo'lsa)
  {
    ip -o addr show scope global | awk '{split($4, a, "/"); print a[1]}'
    curl -4 -fsS --max-time 6 https://api.ipify.org || true
    echo
    curl -6 -fsS --max-time 6 https://api6.ipify.org || true
    echo
  } 2>/dev/null | grep -E '^[0-9a-fA-F.:]+$' | sort -u || true
}

public_ipv4() {
  local ip
  ip="$(curl -4 -fsS --max-time 6 https://api.ipify.org 2>/dev/null || true)"
  if ! [[ "$ip" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    ip="$(ip -4 -o addr show scope global | awk 'NR == 1 {split($4, a, "/"); print a[1]}')"
  fi
  printf '%s' "${ip:-<server-IP>}"
}

dns_lookup() { dig +short "$1" "$2" 2>/dev/null | grep -E '^[0-9a-fA-F.:]+$' | sort -u || true; }  # <host> <A|AAAA>

points_here() {  # A yozuvi bor va BARCHA A/AAAA yozuvlari shu serverniki (eski AAAA LE'ni buzadi)
  local a aaaa ip
  a="$(dns_lookup "$1" A)"
  aaaa="$(dns_lookup "$1" AAAA)"
  [ -n "$a" ] || return 1
  for ip in $a $aaaa; do
    grep -xF "$ip" <<<"$MY_IPS" >/dev/null || return 1
  done
}

cert_covers() {  # LE sertifikati berilgan barcha nomlarni qamraydimi?
  local crt="/etc/letsencrypt/live/$DOMAIN/fullchain.pem" san n
  [ -s "$crt" ] || return 1
  san="$(openssl x509 -in "$crt" -noout -ext subjectAltName 2>/dev/null | tr ',' '\n' | tr -d ' ')" || return 1
  for n in "$@"; do grep -xF "DNS:$n" <<<"$san" >/dev/null || return 1; done
}

certbot_cmd() {
  printf 'certbot certonly --webroot -w /var/www/certbot --cert-name %s -d %s -d www.%s --register-unsafely-without-email --agree-tos --non-interactive --expand' \
    "$DOMAIN" "$DOMAIN" "$DOMAIN"
}

reload_nginx() {
  if nginx -t >>"$LOG" 2>&1; then systemctl reload nginx; return 0; fi
  warn "nginx -t Let's Encrypt sertifikati bilan o'tmadi — self-signed'ga qaytildi"
  ln -sfn "$TLS_DIR/selfsigned/fullchain.pem" "$TLS_DIR/fullchain.pem"
  ln -sfn "$TLS_DIR/selfsigned/privkey.pem" "$TLS_DIR/privkey.pem"
  TLS_STATE="selfsigned"
  systemctl reload nginx
}

setup_tls() {
  step "TLS: Let's Encrypt (faqat DNS shu serverga qarasa)"
  put_file /etc/letsencrypt/renewal-hooks/deploy/parvoz-reload-nginx 755 <<'HOOK'
#!/bin/sh
# infra/restore-server.sh: yangilangan sertifikatni nginx o'qisin
systemctl reload nginx
HOOK
  MY_IPS="$(my_ips)"
  local names=("$DOMAIN") args=() n
  if ! points_here "$DOMAIN"; then
    warn "DNS: $DOMAIN hali bu serverga qaramaydi (hozir: $(dns_lookup "$DOMAIN" A | paste -sd' ' -)) — certbot o'tkazildi, vaqtinchalik self-signed"
    return 0
  fi
  if points_here "www.$DOMAIN"; then
    names+=("www.$DOMAIN")
  else
    warn "www.$DOMAIN bu serverga qaramaydi — sertifikat hozircha faqat $DOMAIN uchun"
  fi
  if cert_covers "${names[@]}"; then
    link_tls
    reload_nginx
    ok "Let's Encrypt sertifikati bor: ${names[*]} (avtomatik yangilanadi)"
    return 0
  fi
  for n in "${names[@]}"; do args+=(-d "$n"); done
  if quiet certbot certonly --webroot -w /var/www/certbot --cert-name "$DOMAIN" "${args[@]}" \
      --register-unsafely-without-email --agree-tos --non-interactive --keep-until-expiring --expand; then
    link_tls
    reload_nginx
    ok "Let's Encrypt: ${names[*]} (certbot.timer avtomatik yangilaydi)"
  else
    warn "certbot muvaffaqiyatsiz (log: $LOG) — vaqtinchalik self-signed qoldi"
  fi
}

# ── 11. Xavfsizlik ────────────────────────────────────────────────────────────
check_ssh_password_auth() {  # CI sshpass bilan kiradi — parol bilan SSH kerak (avtomatik O'ZGARTIRILMAYDI)
  local v
  v="$(sshd -T -C "user=$APP_USER,host=localhost,addr=127.0.0.1" 2>/dev/null | awk '$1 == "passwordauthentication" {print $2}' || true)"
  case "$v" in
    yes) ok "SSH: $APP_USER parol bilan kira oladi (CI sshpass uchun kerak)" ;;
    no) warn "SSH'da $APP_USER uchun parol bilan kirish O'CHIQ — CI (sshpass) ulana olmaydi. FAQAT $APP_USER uchun yoqish: printf 'Match User $APP_USER\\n    PasswordAuthentication yes\\n' > /etc/ssh/sshd_config.d/10-parvoz-ci.conf && sshd -t && systemctl reload ssh" ;;
    *) warn "sshd sozlamasini tekshirib bo'lmadi — CI uchun $APP_USER'ga parol bilan SSH kerak" ;;
  esac
}

setup_security() {
  step "Xavfsizlik: ufw (SSH/80/443), fail2ban, avtomatik xavfsizlik yangilanishlari"
  local ports p
  install -d -m 755 /run/sshd
  ports="$(sshd -T 2>/dev/null | awk '$1 == "port" {print $2}' | sort -u | paste -sd' ' - || true)"
  for p in 22 $ports 80 443; do quiet ufw allow "$p/tcp" || warn "ufw allow $p/tcp bajarilmadi"; done
  if quiet ufw --force enable; then ok "ufw yoqildi: SSH (${ports:-22}), 80, 443 — qolgani yopiq"; else warn "ufw yoqilmadi (log: $LOG)"; fi
  case " $ports " in
    *" 22 "*|"  ") ;;
    *) warn "SSH $ports-portda — CI 22-portga ulanadi (deploy ishlamasligi mumkin)" ;;
  esac
  put_file /etc/fail2ban/jail.d/parvoz.local 644 <<'F2B'
# infra/restore-server.sh — SSH parol tanlashdan himoya (CI ham parol bilan kiradi)
[DEFAULT]
backend = systemd
bantime = 1h
findtime = 10m
maxretry = 6

[sshd]
enabled = true
F2B
  systemctl enable fail2ban >/dev/null 2>&1 || true
  if [ "$CHANGED" = 1 ] || ! systemctl is-active --quiet fail2ban; then
    quiet systemctl restart fail2ban || true
  fi
  if wait_until 15 fail2ban-client ping; then
    ok "fail2ban faol (sshd)"
  else
    warn "fail2ban ishga tushmadi — journalctl -u fail2ban"
  fi
  put_file /etc/apt/apt.conf.d/20auto-upgrades 644 <<'APT'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT
  systemctl enable --now unattended-upgrades >/dev/null 2>&1 || true
  ok "unattended-upgrades: xavfsizlik yangilanishlari avtomatik o'rnatiladi"
  check_ssh_password_auth
}

# ── 12. Kundalik zaxira ───────────────────────────────────────────────────────
setup_db_backup() {
  step "Kundalik zaxira: pg_dump → $DB_BACKUP_DIR (oxirgi 7 ta)"
  install -d -o postgres -g postgres -m 700 "$DB_BACKUP_DIR"
  put_file /usr/local/sbin/parvoz-db-backup 755 <<SH
#!/bin/sh
# Parvoz: kundalik LOKAL zaxira (infra/restore-server.sh). Tiklash:
#   pg_restore --no-owner --role=$DB_USER -d $DB_NAME <fayl>
# TODO (keyingi qadam): OFF-SITE nusxa — boshqa server yoki S3. Server yo'qolsa,
#   bu lokal zaxira ham u bilan birga yo'qoladi (2026-12-22 hodisasi).
set -eu
umask 077
dir=$DB_BACKUP_DIR
f="\$dir/$DB_NAME-\$(date +%Y%m%d-%H%M%S).dump"
trap 'rm -f "\$f.part"' EXIT
pg_dump --no-owner -Fc -f "\$f.part" $DB_NAME
mv "\$f.part" "\$f"
ls -1t "\$dir"/$DB_NAME-*.dump | tail -n +8 | xargs -r rm -f
SH
  put_file /etc/systemd/system/parvoz-db-backup.service 644 <<UNIT
[Unit]
Description=Parvoz: kundalik PostgreSQL zaxirasi ($DB_NAME, oxirgi 7 ta)
After=postgresql.service

[Service]
Type=oneshot
User=postgres
ExecStart=/usr/local/sbin/parvoz-db-backup
UNIT
  put_file /etc/systemd/system/parvoz-db-backup.timer 644 <<'UNIT'
[Unit]
Description=Parvoz: kundalik PostgreSQL zaxirasi (03:30 Toshkent)

[Timer]
OnCalendar=*-*-* 03:30:00 Asia/Tashkent
RandomizedDelaySec=10m
Persistent=true

[Install]
WantedBy=timers.target
UNIT
  systemctl daemon-reload
  systemctl enable --now parvoz-db-backup.timer >/dev/null 2>&1
  ok "taymer yoqildi (03:30 Toshkent). TODO: OFF-SITE zaxira hali YO'Q"
}

# ── 13. Tekshiruv va yakun ────────────────────────────────────────────────────
check() {  # check <izoh> <buyruq...>
  local label="$1"
  shift
  if "$@" >/dev/null 2>&1; then ok "$label"; else warn "TEKSHIRUV O'TMADI: $label"; FAILED=1; fi
}

db_exists() { [ "$(pg psql -XtAc "SELECT 1 FROM pg_database WHERE datname = '$DB_NAME'")" = 1 ]; }
short_link_ok() {
  [ "$(curl -sk -o /dev/null -w '%{http_code}' --max-time 10 --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/ota-ona")" = 302 ]
}

verify() {
  step "Yakuniy tekshiruv"
  check "PostgreSQL ishlayapti" pg pg_isready -q
  check "baza $DB_NAME mavjud" db_exists
  check "MinIO faol (127.0.0.1:$MINIO_API_PORT)" curl -fsS --max-time 5 "http://127.0.0.1:$MINIO_API_PORT/minio/health/live"
  check "nginx faol" systemctl is-active --quiet nginx
  check "nginx -t" nginx -t -q
  check "HTTPS (lokal, $TLS_STATE): /ota-ona → 302" short_link_ok
  check "farzandim-v2-backend enable" systemctl is-enabled --quiet farzandim-v2-backend.service
  check "pm2-$APP_USER enable" systemctl is-enabled --quiet "pm2-$APP_USER.service"
  check "sudoers (visudo -c)" visudo -cq
  check "Node.js $NODE_MAJOR" node_ok
  check "zaxira taymeri" systemctl is-enabled --quiet parvoz-db-backup.timer
}

set_password_if_needed() {  # oxirida — skript yarmida to'xtasa, parol "ko'rinmay" qolmasin
  local marker="$STATE_DIR/password-set"
  if [ "$RESET_PASSWORD" = 1 ] || [ "$NEW_USER" = 1 ] || [ ! -f "$marker" ]; then
    APP_PASSWORD="$(gen_password)"
    [ "${#APP_PASSWORD}" -eq 24 ] || die "parol yaratilmadi"
    printf '%s:%s\n' "$APP_USER" "$APP_PASSWORD" | chpasswd
    date -u +%FT%TZ > "$marker"
  fi
}

summary() {
  local ip i
  ip="$(public_ipv4)"
  printf '\n%s══════════ TAYYOR — keyingi qadamlar ══════════%s\n' "$B" "$N"
  cat <<TXT
 1) DNS: $DOMAIN va www.$DOMAIN → A yozuv $ip (eski AAAA yozuvlari bo'lsa — o'chiring).
 2) TLS: $( if [ "$TLS_STATE" = letsencrypt ]; then echo "Let's Encrypt ✓ (certbot.timer yangilaydi)"; else echo "hozir vaqtinchalik self-signed. DNS tayyor bo'lgach shu skriptni qayta ishga tushiring yoki:"; fi )
TXT
  if [ "$TLS_STATE" != letsencrypt ]; then
    printf '      %s \\\n        && ln -sfn /etc/letsencrypt/live/%s/fullchain.pem %s/fullchain.pem \\\n        && ln -sfn /etc/letsencrypt/live/%s/privkey.pem %s/privkey.pem \\\n        && nginx -t && systemctl reload nginx\n' \
      "$(certbot_cmd)" "$DOMAIN" "$TLS_DIR" "$DOMAIN" "$TLS_DIR"
  fi
  cat <<TXT
 3) GitHub → Settings → Secrets and variables → Actions: pastdagi 3 secret'ni yangilang.
    SCHOOL_DATA_KEY secret'iga TEGMANG — birinchi backend deploy uni serverga o'zi yozadi.
 4) Actions → "Deploy → farzandimedu.uz" → Run workflow (component: all): backend, admin, flutter.
    Keyin "Deploy Website → farzandimedu.uz" → Run workflow: sayt, /school, /maktab, /monitoring, APK
    (uning tashqi tekshiruvi haqiqiy TLS talab qiladi — avval 1–2-qadamlar).
 5) $BASE/backend/.env → "TO'LDIRING" bo'limi (Telegram, Firebase, Eskiz, SMTP, Payme/Click/Uzum,
    Google/Apple, demo/review), so'ng: sudo systemctl restart farzandim-v2-backend
 6) Baza bo'sh: admin panel uchun birinchi adminni backend deploy'dan keyin yarating —
    $BASE/backend/prisma/seed-admin.ts (sarlavhasidagi ko'rsatma bo'yicha).
 7) Zaxira: har kuni lokal pg_dump → $DB_BACKUP_DIR (7 ta). TODO: OFF-SITE zaxira — ALBATTA qiling!
 8) Xavfsizlik tavsiyalari (avtomatik O'ZGARTIRILMADI — qulflanib qolmaslik uchun):
    • root parolini almashtiring: passwd
    • SSH kalit bilan kirishni sozlang; kalit ishlashini tekshirgach, root uchun parolni o'chiring:
      echo 'PermitRootLogin prohibit-password' > /etc/ssh/sshd_config.d/20-parvoz-root.conf && sshd -t && systemctl reload ssh
      ($APP_USER paroli qoladi — CI sshpass bilan kiradi; keyinroq CI'ni SSH kalitga o'tkazing)
    • fail2ban SSH'ni qo'riqlaydi; noto'g'ri SSH_PASSWORD bilan CI ham 1 soatga bloklanadi.
TXT
  if [ "${#WARNINGS[@]}" -gt 0 ]; then
    printf '\n%sOgohlantirishlar:%s\n' "$YE" "$N"
    for i in "${WARNINGS[@]}"; do printf '  • %s\n' "$i"; done
  fi
  if [ "$FAILED" != 0 ]; then
    printf '\n%s%s%s\n' "$RD" "Ba'zi tekshiruvlar o'tmadi — yuqoridagi \"TEKSHIRUV O'TMADI\" qatorlarini ko'ring." "$N"
  fi
  printf '\n%s%s%s\n' "$B" "──────── GitHub secrets — SSH_PASSWORD FAQAT HOZIR ko'rsatiladi, saqlab qo'ying ────────" "$N"
  printf '  SSH_HOST     = %s\n' "$ip"
  printf '  SSH_USER     = %s\n' "$APP_USER"
  if [ -n "$APP_PASSWORD" ]; then
    printf '  SSH_PASSWORD = %s\n' "$APP_PASSWORD"
  else
    printf '  SSH_PASSWORD = %s\n' "(o'zgarmadi — birinchi ishga tushirishda ko'rsatilgan; yangisi: --reset-password)"
  fi
  printf '%s────────────────────────────────────────────────────────────────────────────────%s\n' "$B" "$N"
}

main() {
  parse_args "$@"
  exec </dev/null   # curl | bash: hech bir buyruq skript matnini stdin'dan "yeb" qo'ymasin
  cd /
  umask 022
  preflight
  install_packages
  setup_swap
  setup_user
  setup_postgres
  setup_minio
  setup_backend
  setup_pm2
  setup_sudoers
  setup_nginx
  setup_tls
  setup_security
  setup_db_backup
  verify
  set_password_if_needed
  summary
}

main "$@"
