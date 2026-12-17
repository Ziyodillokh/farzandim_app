import {
  deviceTokenHash,
  formatPairCode,
  gateKioskId,
  gateState,
  generateDeviceToken,
  generatePairCode,
  isDeviceTokenShape,
  normalizePairCode,
  ONLINE_WINDOW_MS,
  PAIR_CODE_ALPHABET,
  pairCodeMacInput,
} from './gate-codes';
import { toGateDeviceView, toGateStatus } from './gate.views';

describe('gate codes', () => {
  it('generates 8 characters without look-alike symbols (0/O, 1/I)', () => {
    for (let i = 0; i < 200; i++) expect(generatePairCode()).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(PAIR_CODE_ALPHABET).not.toMatch(/[01IO]/);
  });

  it('uses the injected random source (deterministic)', () => {
    let i = 0;
    expect(generatePairCode(() => i++)).toBe('ABCDEFGH');
  });

  it.each([
    ['ABCD-EFGH', 'ABCDEFGH'],
    ['abcd efgh', 'ABCDEFGH'],
    [' k7m2-p9qr ', 'K7M2P9QR'],
  ])('normalizes %p', (input, expected) => {
    expect(normalizePairCode(input)).toBe(expected);
  });

  it.each(['', 'ABCDEFG', 'ABCDEFGHJ', 'ABCD-EFG0', 'ABCD-EFGI', 'ABCD_EFGH'])('rejects %p', (input) => {
    expect(normalizePairCode(input)).toBeNull();
  });

  it('formats as XXXX-XXXX and separates the MAC domain', () => {
    expect(formatPairCode('ABCDEFGH')).toBe('ABCD-EFGH');
    expect(pairCodeMacInput('ABCDEFGH')).toBe('parvoz-gate/v1:pair:ABCDEFGH');
  });

  it('issues 256-bit tokens with a fixed shape and a stable hash', () => {
    const a = generateDeviceToken();
    const b = generateDeviceToken();
    expect(a).not.toBe(b);
    expect(isDeviceTokenShape(a)).toBe(true);
    expect(isDeviceTokenShape(`${a}x`)).toBe(false);
    expect(isDeviceTokenShape('Bearer abc')).toBe(false);
    expect(deviceTokenHash(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(deviceTokenHash(a)).toBe(deviceTokenHash(a));
    expect(deviceTokenHash(a)).not.toBe(deviceTokenHash(b));
  });

  it('keeps one kiosk id per device reader', () => {
    expect(gateKioskId('0f1e2d3c-aaaa-bbbb-cccc-000000000000', 'A')).toBe('g:0f1e2d3c:A');
    expect(gateKioskId('0f1e2d3c-aaaa-bbbb-cccc-000000000000', 'B')).not.toBe(gateKioskId('0f1e2d3c-aaaa-bbbb-cccc-000000000000', 'A'));
  });

  it('derives PENDING / ONLINE / OFFLINE', () => {
    const now = new Date('2026-12-17T08:00:00Z');
    const seen = (ms: number) => new Date(now.getTime() - ms);
    expect(gateState({ pairedAt: null, lastSeenAt: null }, now)).toBe('PENDING');
    expect(gateState({ pairedAt: seen(86_400_000), lastSeenAt: seen(1_000) }, now)).toBe('ONLINE');
    expect(gateState({ pairedAt: seen(86_400_000), lastSeenAt: seen(ONLINE_WINDOW_MS) }, now)).toBe('ONLINE');
    expect(gateState({ pairedAt: seen(86_400_000), lastSeenAt: seen(ONLINE_WINDOW_MS + 1) }, now)).toBe('OFFLINE');
    expect(gateState({ pairedAt: seen(86_400_000), lastSeenAt: null }, now)).toBe('OFFLINE');
  });
});

describe('gate views', () => {
  const now = new Date('2026-12-17T08:00:00Z');
  const row = {
    id: 'd1',
    schoolId: 's1',
    name: 'Asosiy kirish',
    ownerStaffId: 'st1',
    tokenHash: 'secret-hash',
    pairCodeHash: 'code-hash',
    pairCodeExpiresAt: new Date(now.getTime() + 60_000),
    pairedAt: null,
    revokedAt: null,
    lastSeenAt: null,
    lastTapAt: null,
    lastIp: '10.0.0.5',
    hostname: null,
    version: null,
    status: null,
    createdAt: now,
    ownerStaff: { fullName: 'Yusupov Akmal' },
  };

  it('never exposes hashes or IP and shows only an active pair code', () => {
    const view = toGateDeviceView(row, now);
    expect(view).toMatchObject({ state: 'PENDING', pairCodeExpiresAt: row.pairCodeExpiresAt.toISOString(), queueSize: 0, clockSynced: null, readers: [], createdByName: 'Yusupov Akmal' });
    expect(JSON.stringify(view)).not.toMatch(/secret-hash|code-hash|10\.0\.0\.5/);
    expect(toGateDeviceView({ ...row, pairCodeExpiresAt: new Date(now.getTime() - 1) }, now).pairCodeExpiresAt).toBeNull();
    expect(toGateDeviceView({ ...row, pairCodeHash: null }, now).pairCodeExpiresAt).toBeNull();
  });

  it('reads the stored heartbeat defensively', () => {
    const status = toGateStatus({ queueSize: 3, clockSynced: true, readers: [{ key: 'A', label: '', connected: false }, { key: 'B' }] });
    expect(status.readers).toEqual([
      { key: 'A', label: 'A', connected: false, lastTapAt: null },
      { key: 'B', label: 'B', connected: true, lastTapAt: null },
    ]);
    const view = toGateDeviceView({ ...row, status: JSON.parse(JSON.stringify(status)) }, now);
    expect(view).toMatchObject({ queueSize: 3, clockSynced: true });
    expect(view.readers).toHaveLength(2);
    expect(toGateDeviceView({ ...row, status: [1, 2] as never }, now).readers).toEqual([]);
    expect(toGateDeviceView({ ...row, status: { readers: [null, { label: 'no key' }] } as never }, now).readers).toEqual([]);
  });
});
