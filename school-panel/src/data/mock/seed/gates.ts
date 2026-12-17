import type { IsoDate, Staff } from '@/data/contracts';
import { addDays } from '../calendar';
import type { MockGateDevice } from '../tables';
import { FIXED_STAFF } from './people';

/** Demo qurilma bundan necha kun oldin qo'shilgan va ulangan. */
const ADDED_DAYS_AGO = 21;

/**
 * Demo: bitta doim yoniq «Asosiy kirish» qurilmasi, ikki o'qigich bilan (direktor qo'shgan). Aloqa va oxirgi tegishlar
 * o'qishda demo soatiga nisbatan hisoblanadi (`simulated`) — demo istalgan vaqtda ochilsa ham «Onlayn».
 */
export function buildGateDevices(staff: readonly Staff[], baseIso: IsoDate): MockGateDevice[] {
  const addedOn = addDays(baseIso, -ADDED_DAYS_AGO);
  const director = staff.find((s) => s.id === FIXED_STAFF.director);
  return [
    {
      id: 'gate-main',
      name: 'Asosiy kirish',
      pairedAt: `${addedOn}T09:24:00`,
      pairCodeExpiresAt: null,
      lastSeenAt: null,
      lastTapAt: null,
      hostname: 'parvoz-gate',
      version: '1.0.0',
      queueSize: 0,
      clockSynced: true,
      readers: [
        { key: 'reader-1', label: "1-o'qigich", connected: true, lastTapAt: null },
        { key: 'reader-2', label: "2-o'qigich", connected: true, lastTapAt: null },
      ],
      createdAt: `${addedOn}T09:10:00`,
      createdByName: director?.fullName ?? '',
      simulated: true,
    },
  ];
}
