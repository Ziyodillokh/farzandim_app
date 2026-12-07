import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEMO_SCHOOL_NOTE, schoolStatusBadges } from './school-format';

test('schoolStatusBadges: oddiy faol maktab — belgisiz', () => {
  assert.deepEqual(schoolStatusBadges({ isDemo: false, status: 'ACTIVE' }), []);
});

test('schoolStatusBadges: «Namuna maktabi» (P23) — «Namuna» belgisi, izoh bilan', () => {
  assert.deepEqual(schoolStatusBadges({ isDemo: true, status: 'ACTIVE' }), [
    { key: 'demo', label: 'Namuna', variant: 'info', hint: DEMO_SCHOOL_NOTE },
  ]);
  assert.match(DEMO_SCHOOL_NOTE, /har kecha/i);
});

test("schoolStatusBadges: to'xtatilgan maktab; demo ham to'xtatilgan bo'lsa — ikkalasi, demo birinchi", () => {
  assert.deepEqual(
    schoolStatusBadges({ isDemo: false, status: 'SUSPENDED' }).map((b) => b.key),
    ['suspended'],
  );
  assert.deepEqual(
    schoolStatusBadges({ isDemo: true, status: 'SUSPENDED' }).map((b) => [b.key, b.variant]),
    [
      ['demo', 'info'],
      ['suspended', 'destructive'],
    ],
  );
});
