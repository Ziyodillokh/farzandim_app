import { generateKeyPairSync, KeyObject, sign } from 'node:crypto';
import { normalizeDevicePublicKey, refreshSigningInput, verifyRefreshSignature } from './mobile-device-key';

const SESSION = '3f2b6c1e-8d7a-4b1f-9c2e-5a6d7e8f9a0b';
const NONCE = 'nonce-0123456789ab';

function p256() {
  return generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
}

const spki = (key: KeyObject) => key.export({ type: 'spki', format: 'der' }).toString('base64');
/** iOS `SecKeyCopyExternalRepresentation` shakli: 65 baytli `04‖X‖Y` (SPKI oxiri). */
const rawPoint = (key: KeyObject) => key.export({ type: 'spki', format: 'der' }).subarray(-65).toString('base64');

function signRefresh(privateKey: KeyObject, encoding: 'der' | 'ieee-p1363', timestamp = 1_800_000_000_000, sessionId = SESSION): string {
  return sign('sha256', refreshSigningInput(sessionId, timestamp, NONCE), { key: privateKey, dsaEncoding: encoding }).toString('base64');
}

describe('normalizeDevicePublicKey', () => {
  it('accepts an Android SPKI key and an iOS raw point as the same stored SPKI', () => {
    const { publicKey } = p256();
    const stored = normalizeDevicePublicKey(spki(publicKey));
    expect(stored).toBe(spki(publicKey));
    expect(normalizeDevicePublicKey(rawPoint(publicKey))).toBe(stored);
  });

  it('accepts base64url input', () => {
    const { publicKey } = p256();
    const url = spki(publicKey).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(normalizeDevicePublicKey(url)).toBe(spki(publicKey));
  });

  it.each([
    ['RSA key', () => spki(generateKeyPairSync('rsa', { modulusLength: 1024 }).publicKey)],
    ['P-384 key', () => spki(generateKeyPairSync('ec', { namedCurve: 'secp384r1' }).publicKey)],
    ['Ed25519 key', () => spki(generateKeyPairSync('ed25519').publicKey)],
    ['garbage', () => 'bm90LWEta2V5'],
    ['not base64', () => 'not a key!'],
    ['empty', () => ''],
    ['oversized', () => Buffer.alloc(500, 1).toString('base64')],
  ])('rejects %s', (_label, make) => {
    expect(normalizeDevicePublicKey(make())).toBeNull();
  });
});

describe('verifyRefreshSignature', () => {
  const timestamp = 1_800_000_000_000;
  const input = refreshSigningInput(SESSION, timestamp, NONCE);

  it('verifies DER (Android) and raw r‖s (iOS) signatures', () => {
    const { publicKey, privateKey } = p256();
    expect(verifyRefreshSignature(spki(publicKey), input, signRefresh(privateKey, 'der'))).toBe(true);
    expect(verifyRefreshSignature(spki(publicKey), input, signRefresh(privateKey, 'ieee-p1363'))).toBe(true);
  });

  it('rejects a signature from another device key', () => {
    const device = p256();
    const thief = p256();
    expect(verifyRefreshSignature(spki(device.publicKey), input, signRefresh(thief.privateKey, 'der'))).toBe(false);
  });

  it('rejects a signature over a different session, timestamp or nonce', () => {
    const { publicKey, privateKey } = p256();
    const sig = signRefresh(privateKey, 'der');
    expect(verifyRefreshSignature(spki(publicKey), refreshSigningInput(SESSION, timestamp + 1, NONCE), sig)).toBe(false);
    expect(verifyRefreshSignature(spki(publicKey), refreshSigningInput('other-session', timestamp, NONCE), sig)).toBe(false);
    expect(verifyRefreshSignature(spki(publicKey), refreshSigningInput(SESSION, timestamp, 'nonce-other-000000'), sig)).toBe(false);
  });

  it('returns false (never throws) for malformed signatures or stored keys', () => {
    const { publicKey } = p256();
    for (const bad of ['', '!!!', Buffer.alloc(64).toString('base64'), Buffer.alloc(200, 7).toString('base64')]) {
      expect(verifyRefreshSignature(spki(publicKey), input, bad)).toBe(false);
    }
    expect(verifyRefreshSignature('not-a-key', input, signRefresh(p256().privateKey, 'der'))).toBe(false);
  });

  it('signs a versioned, line-separated payload', () => {
    expect(refreshSigningInput(SESSION, timestamp, NONCE).toString('utf8')).toBe(`parvoz-ustoz-refresh/v1\n${SESSION}\n${timestamp}\n${NONCE}`);
  });
});
