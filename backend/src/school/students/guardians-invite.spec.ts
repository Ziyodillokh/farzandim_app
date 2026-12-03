import { withoutInvite } from './guardians.service';

describe('vasiylar ro\'yxati — taklif kodisiz nusxa (buxgalter)', () => {
  it('taklif kodi va muddatini yashiradi, qolgan maydonlar o\'zgarmaydi, asl qator o\'zgarmaydi', () => {
    const row = {
      id: 'g1',
      fullName: 'Karimova Dilnoza',
      phone: '+998 90 123 45 67',
      relation: 'MOTHER' as const,
      linkStatus: 'INVITED' as const,
      inviteCode: 'ABC123',
      inviteExpiresAt: '2026-12-10T00:00:00.000Z',
      linkedAt: null,
      children: [{ id: 's1', name: 'Karimov Vali', className: '7-A' }],
    };
    const safe = withoutInvite(row);
    expect(safe).toEqual({ ...row, inviteCode: null, inviteExpiresAt: null });
    expect(row.inviteCode).toBe('ABC123');
  });
});
