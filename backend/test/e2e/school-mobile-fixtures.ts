// «Parvoz Ustoz» e2e yordamchilari: telefonning P-256 qurilma kaliti va imzolangan refresh tanasi (docs/USTOZ-AUTH-API.md).

import { generateKeyPairSync, KeyObject, randomBytes, sign } from 'node:crypto';
import { refreshSigningInput, stepUpSigningInput } from '../../src/school/mobile/mobile-device-key';

export interface Device {
  publicKey: string;
  privateKey: KeyObject;
}

export function newDevice(): Device {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  return { publicKey: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), privateKey };
}

/** So'rov tanasidagi `device` bo'lagi. */
export function deviceBody(device: Device, name = 'Samsung A14') {
  return { publicKey: device.publicKey, platform: 'ANDROID', name, appVersion: '1.0.0' };
}

/** `POST /auth/mobile/refresh` tanasi — qurilma kaliti bilan imzolangan. */
export function signedRefresh(device: Device, refreshToken: string, opts: { timestamp?: number; nonce?: string } = {}) {
  const sessionId = refreshToken.split('.')[0]!;
  const timestamp = opts.timestamp ?? Date.now();
  const nonce = opts.nonce ?? randomBytes(16).toString('base64url');
  const signature = sign('sha256', refreshSigningInput(sessionId, timestamp, nonce), { key: device.privateKey, dsaEncoding: 'der' }).toString('base64');
  return { refreshToken, timestamp, nonce, signature };
}

/** `X-Step-Up` sarlavhasi (TZ U62): ilova barmoq izi / PIN dan keyin shu amalni qurilma kaliti bilan imzolaydi. */
export function stepUpHeader(
  device: Device,
  sessionId: string,
  method: string,
  path: string,
  opts: { timestamp?: number; nonce?: string } = {},
): string {
  const timestamp = opts.timestamp ?? Date.now();
  const nonce = opts.nonce ?? randomBytes(16).toString('base64url');
  const input = stepUpSigningInput(sessionId, method, path, timestamp, nonce);
  return `${timestamp}.${nonce}.${sign('sha256', input, { key: device.privateKey, dsaEncoding: 'der' }).toString('base64')}`;
}
