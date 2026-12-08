import { generateKeyPairSync, sign } from 'node:crypto';
import { stepUpSigningInput, verifyDeviceSignature } from '../mobile/mobile-device-key';
import { parseStepUpHeader } from './step-up.interceptor';

const SIG = 'MEUCIQ' + 'A'.repeat(60);

describe('parseStepUpHeader (TZ U62)', () => {
  it('reads `<timestamp>.<nonce>.<signature>`', () => {
    expect(parseStepUpHeader(`1733900000000.abcdefghijklmnop.${SIG}`)).toEqual({ timestamp: 1733900000000, nonce: 'abcdefghijklmnop', signature: SIG });
  });

  it.each([undefined, '', 'x', `1733900000000.short.${SIG}`, `abc.abcdefghijklmnop.${SIG}`, `1733900000000.abcdefghijklmnop.bad sig`, ['a', 'b']])(
    'rejects %p',
    (value) => {
      expect(parseStepUpHeader(value)).toBeNull();
    },
  );
});

describe('stepUpSigningInput', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const input = stepUpSigningInput('session-1', 'post', '/api/school/cards/c1/block', 1733900000000, 'abcdefghijklmnop');

  it('binds session, method, path, time and nonce — a signature does not move to another action', () => {
    const signature = sign('sha256', input, { key: privateKey, dsaEncoding: 'der' }).toString('base64');
    expect(verifyDeviceSignature(spki, input, signature)).toBe(true);
    for (const other of [
      stepUpSigningInput('session-2', 'POST', '/api/school/cards/c1/block', 1733900000000, 'abcdefghijklmnop'),
      stepUpSigningInput('session-1', 'POST', '/api/school/cards/c2/block', 1733900000000, 'abcdefghijklmnop'),
      stepUpSigningInput('session-1', 'DELETE', '/api/school/cards/c1/block', 1733900000000, 'abcdefghijklmnop'),
      stepUpSigningInput('session-1', 'POST', '/api/school/cards/c1/block', 1733900000001, 'abcdefghijklmnop'),
    ]) {
      expect(verifyDeviceSignature(spki, other, signature)).toBe(false);
    }
  });

  it('is not interchangeable with a refresh signature', () => {
    expect(input.toString('utf8').startsWith('parvoz-ustoz-step-up/v1\n')).toBe(true);
    expect(input.toString('utf8')).toContain('\nPOST /api/school/cards/c1/block\n');
  });
});
