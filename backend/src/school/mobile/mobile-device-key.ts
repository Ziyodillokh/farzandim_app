// «Parvoz Ustoz» qurilma kaliti (TZ U03): telefon eksport qilinmaydigan P-256 kalit juftini yaratadi (Android
// Keystore / StrongBox, iOS Secure Enclave), ochiq kalitni ulanishda yuboradi va har refresh so'rovini imzolaydi.
// Shu sababli nusxalangan refresh token boshqa qurilmada ishlamaydi. Sezgir amallarda qayta tasdiq (TZ U62) ham shu
// kalit bilan imzolanadi — o'g'irlangan access token yolg'iz o'zi bunday amalni bajara olmaydi.
//
// Qabul qilinadigan shakllar (ikkala platformaning tabiiy chiqishi):
// - ochiq kalit: SPKI DER (Android `PublicKey.getEncoded()`) yoki 65 baytli siqilmagan nuqta `04‖X‖Y`
//   (iOS `SecKeyCopyExternalRepresentation`), base64 yoki base64url;
// - imzo: ECDSA SHA-256, DER (Android, iOS `.derRepresentation`) yoki 64 baytli `r‖s` (iOS `.rawRepresentation`).

import { createPublicKey, KeyObject, verify } from 'node:crypto';

/** Imzolanadigan matn versiyasi — format o'zgarsa yangi prefiks (eski ilovalar bilan aralashmaydi). */
const REFRESH_SIGNING_PREFIX = 'parvoz-ustoz-refresh/v1';
const STEP_UP_SIGNING_PREFIX = 'parvoz-ustoz-step-up/v1';
/** P-256 SPKI uchun ASN.1 sarlavhasi (id-ecPublicKey + prime256v1, 65 baytli nuqta oldidan). */
const P256_SPKI_PREFIX = Buffer.from('3059301306072a8648ce3d020106082a8648ce3d030107034200', 'hex');
const RAW_POINT_LENGTH = 65;
const RAW_SIGNATURE_LENGTH = 64;
const MAX_KEY_BYTES = 200;
const MAX_SIGNATURE_BYTES = 80;

/** Imzolanadigan matn: `{sessionId, timestamp, nonce}` (TZ U03) — mijoz aynan shu baytlarni imzolaydi. */
export function refreshSigningInput(sessionId: string, timestamp: number, nonce: string): Buffer {
  return Buffer.from(`${REFRESH_SIGNING_PREFIX}\n${sessionId}\n${timestamp}\n${nonce}`, 'utf8');
}

/**
 * Qayta tasdiq imzolanadigan matni (TZ U62): sessiya, amal (metod + yo'l, query'siz — `/api/school/cards/<id>/block`),
 * vaqt va bir martalik nonce. Yo'l ichidagi id tufayli imzo boshqa yozuv yoki boshqa amalga o'tmaydi.
 */
export function stepUpSigningInput(sessionId: string, method: string, path: string, timestamp: number, nonce: string): Buffer {
  return Buffer.from(`${STEP_UP_SIGNING_PREFIX}\n${sessionId}\n${method.toUpperCase()} ${path}\n${timestamp}\n${nonce}`, 'utf8');
}

function decodeBase64(value: string): Buffer | null {
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(value)) return null;
  const bytes = Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  return bytes.length > 0 ? bytes : null;
}

/**
 * Ochiq kalitni tekshiradi va saqlash shakliga keltiradi (SPKI DER, base64). Faqat P-256 (prime256v1);
 * boshqa egri chiziq, RSA yoki buzuq kalit — `null`.
 */
export function normalizeDevicePublicKey(value: string): string | null {
  const bytes = decodeBase64(value.trim());
  if (!bytes || bytes.length > MAX_KEY_BYTES) return null;
  const der = bytes.length === RAW_POINT_LENGTH && bytes[0] === 0x04 ? Buffer.concat([P256_SPKI_PREFIX, bytes]) : bytes;
  const key = parseSpki(der);
  return key ? key.export({ type: 'spki', format: 'der' }).toString('base64') : null;
}

function parseSpki(der: Buffer): KeyObject | null {
  try {
    const key = createPublicKey({ key: der, format: 'der', type: 'spki' });
    return key.asymmetricKeyType === 'ec' && key.asymmetricKeyDetails?.namedCurve === 'prime256v1' ? key : null;
  } catch {
    return null;
  }
}

/**
 * Qurilma imzosi (refresh, qayta tasdiq) qurilma kalitiga mosmi. 64 baytli imzo avval `r‖s`, keyin DER sifatida tekshiriladi (DER imzo ham
 * kamdan-kam 64 bayt bo'ladi). Har qanday buzuq kirish — `false` (istisno emas).
 */
export function verifyDeviceSignature(storedPublicKey: string, input: Buffer, signature: string): boolean {
  const key = parseSpki(Buffer.from(storedPublicKey, 'base64'));
  const sig = decodeBase64(signature.trim());
  if (!key || !sig || sig.length > MAX_SIGNATURE_BYTES) return false;
  const encodings: ReadonlyArray<'ieee-p1363' | 'der'> = sig.length === RAW_SIGNATURE_LENGTH ? ['ieee-p1363', 'der'] : ['der'];
  return encodings.some((dsaEncoding) => {
    try {
      return verify('sha256', input, { key, dsaEncoding }, sig);
    } catch {
      return false;
    }
  });
}
