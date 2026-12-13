#!/usr/bin/env bash
# «Parvoz Employees» APK → <out>/parvoz-employees.apk (+ parvoz-employees.json: yig'ilish raqami, sanasi, hajmi).
# Manba — oxirgi muvaffaqiyatli `ustoz-internal-apk.yml` (main) artefakti. Artefakt yo'q yoki muddati o'tgan bo'lsa —
# saytdagi joriy nusxa ko'chiriladi (har deploy yangi release papkasi: APK yo'qolib qolmasin). Hech biri bo'lmasa —
# ogohlantirish, sayt APK'siz chiqadi (/xodim sahifasi «yangilanmoqda» deydi).
#
#   GH_TOKEN=… GITHUB_REPOSITORY=owner/repo bash fetch-staff-apk.sh website/public/download
#
# Chaqiruvchi: deploy-landing.yml (token huquqi: actions: read).
set -euo pipefail
OUT="${1:?chiqish papkasi kerak}"
REPO="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY kerak}"
DOMAIN="${DOMAIN:-farzandimedu.uz}"
APK="$OUT/parvoz-employees.apk"
META="$OUT/parvoz-employees.json"
MIN_BYTES=5000000  # haqiqiy APK ~ o'nlab MB; kichigi — xato sahifa yoki buzuq fayl

mkdir -p "$OUT"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

is_apk() {  # ZIP imzosi (PK) va o'rtacha hajm
  [ -f "$1" ] && [ "$(head -c 2 "$1")" = "PK" ] && [ "$(stat -c %s "$1")" -ge "$MIN_BYTES" ]
}

from_artifact() {
  local run id found
  run="$(gh run list -R "$REPO" --workflow ustoz-internal-apk.yml --branch main --status success --limit 1 \
    --json databaseId,number,createdAt --jq '.[0] // empty' 2>/dev/null)" || return 1
  [ -n "$run" ] || return 1
  id="$(jq -r .databaseId <<< "$run")"
  gh run download "$id" -R "$REPO" -p 'Parvoz-Employees-ichki-*' -D "$tmp" >/dev/null 2>&1 || return 1
  found="$(find "$tmp" -name '*.apk' -type f | head -n 1)"
  is_apk "$found" || return 1
  mv "$found" "$APK"
  jq -n --argjson build "$(jq .number <<< "$run")" --arg date "$(jq -r .createdAt <<< "$run")" \
    --argjson bytes "$(stat -c %s "$APK")" '{build: $build, date: $date, bytes: $bytes}' > "$META"
  echo "APK: yig'ilish #$(jq .number <<< "$run") ($(du -h "$APK" | cut -f1))"
}

from_live_site() {
  curl -fsS --max-time 300 -o "$tmp/live.apk" "https://$DOMAIN/download/parvoz-employees.apk" || return 1
  is_apk "$tmp/live.apk" || return 1
  mv "$tmp/live.apk" "$APK"
  curl -fsS --max-time 30 -o "$META" "https://$DOMAIN/download/parvoz-employees.json" || rm -f "$META"
  echo "APK: saytdagi joriy nusxa ($(du -h "$APK" | cut -f1))"
}

if from_artifact; then exit 0; fi
echo "::warning::Ichki APK artefakti topilmadi — saytdagi joriy nusxa saqlanadi"
if from_live_site; then exit 0; fi
rm -f "$APK" "$META"
echo "::warning::APK yo'q — /xodim sahifasi «yangilanmoqda» ko'rsatadi"
