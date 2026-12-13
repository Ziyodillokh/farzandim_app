import type { Staff } from '@/data/contracts';
import { cardNumberFrom } from '@/lib/card-number';
import { hashString } from '@/lib/rng';
import type { MockStaffCard } from '../tables';

/** Demo raqamlar: o'quvchi kartalari bilan bir xil qadam, lekin indekslar alohida oraliqda — takrorlanmaydi. */
const DEMO_NUMBER_STEP = 829_348_951;
const STAFF_INDEX_OFFSET = 50_000;
/** Har shunchanchi faol xodimga demo'da hali karta berilmagan («Kartasi yo'q» holatini ko'rsatish uchun). */
const NO_CARD_EVERY = 9;

/**
 * Demo: faol xodimlarning ko'pchiligiga NFC karta (UID — xodim ID xeshidan). [firstIndex] — raqamlar shu tartib
 * raqamidan boshlanadi (saqlangan bazaga keyin qo'shilgan xodim mavjud kartalar raqamini takrorlamasin).
 */
export function buildStaffCards(staff: readonly Staff[], firstIndex = 0): MockStaffCard[] {
  return staff
    .filter((s) => s.active)
    .filter((_, i) => i % NO_CARD_EVERY !== NO_CARD_EVERY - 1)
    .map((s, i) => {
      const part = (salt: string) => hashString(`staff-card-${salt}-${s.id}`).toString(16).padStart(8, '0');
      return {
        id: `scard-${s.id}`,
        number: cardNumberFrom(100_000_000 + (((firstIndex + i + 1 + STAFF_INDEX_OFFSET) * DEMO_NUMBER_STEP) % 900_000_000)),
        uid: `05${part('a')}${part('b')}`.slice(0, 14).toUpperCase(),
        kind: 'UID',
        status: 'ACTIVE',
        staffId: s.id,
        issuedAt: '2026-09-01T08:00:00',
        lastTapAt: null,
        blockedAt: null,
        blockedReason: null,
      };
    });
}
