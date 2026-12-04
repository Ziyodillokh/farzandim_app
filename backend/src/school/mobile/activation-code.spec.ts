import {
  ACTIVATION_CODE_LENGTH,
  activationLookup,
  activationQrPayload,
  formatActivationCode,
  generateActivationCode,
  normalizeActivationCode,
} from './activation-code';

describe('activation code', () => {
  it('generates 10 Crockford base32 characters', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateActivationCode();
      expect(code).toMatch(/^[0-9ABCDEFGHJKMNPQRSTVWXYZ]{10}$/);
    }
    expect(ACTIVATION_CODE_LENGTH).toBe(10);
  });

  it('uses the injected random source (deterministic)', () => {
    let i = 0;
    expect(generateActivationCode(() => i++ % 32)).toBe('0123456789');
  });

  it('formats for paper as ABCD-EFG-HJK and splits the 4-char lookup', () => {
    expect(formatActivationCode('ABCDEFGHJK')).toBe('ABCD-EFG-HJK');
    expect(activationLookup('ABCDEFGHJK')).toBe('ABCD');
  });

  it.each([
    ['ABCD-EFG-HJK', 'ABCDEFGHJK'],
    ['abcd efg hjk', 'ABCDEFGHJK'],
    [' abcd-efg-hjk ', 'ABCDEFGHJK'],
    ['o0il-ab1-234', '0011AB1234'],
    [activationQrPayload('ABCDEFGHJK'), 'ABCDEFGHJK'],
  ])('normalizes %p', (input, expected) => {
    expect(normalizeActivationCode(input)).toBe(expected);
  });

  it.each(['', 'ABCD-EFG-HJ', 'ABCD-EFG-HJKX', 'ABCD-EFG-HJU', 'ABCD-EFG-HJ!', 'parvozustoz://activate?code=SHORT'])('rejects %p', (input) => {
    expect(normalizeActivationCode(input)).toBeNull();
  });

  it('QR payload is a deep link the app opens', () => {
    expect(activationQrPayload('ABCDEFGHJK')).toBe('parvozustoz://activate?code=ABCDEFGHJK');
  });
});
