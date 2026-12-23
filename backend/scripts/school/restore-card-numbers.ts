// Chop etilgan karta raqamlarini tiklash (server ma'lumoti yo'qolgandan keyin) — faqat operator, serverda.
// Tartib: sinflar, o'quvchilar va xodimlar import qilingandan KEYIN, hech kim «Raqam berish»ni bosmasidan OLDIN.
// Shundan so'ng «Ketma-ket biriktirish» / «Fayldan biriktirish» chop etilgan kartani o'sha raqam bilan bog'laydi.
//
//   npx tsx scripts/school/restore-card-numbers.ts --school parvoz-14 --file /root/karta-raqamlari.csv           # tekshirish
//   npx tsx scripts/school/restore-card-numbers.ts --school parvoz-14 --file /root/karta-raqamlari.csv --apply   # yozish
//   [--skip-unmatched] — bazada topilmagan / bir nechta mos kelgan qatorlarni o'tkazib yuborish (qolganlari tiklanadi)
//
// --school — maktab kodi yoki id. Fayl: tiklash to'plamidagi `karta-raqamlari.csv` (`card-restore-file.ts`).
// Standart — tekshirish: hammasi bitta tranzaksiyada bajariladi va oxirida bekor qilinadi (hech narsa yozilmaydi).
// Hammasi yoki hech narsa: bitta qator rad etilsa — hech narsa yozilmaydi. Qayta ishga tushirish xavfsiz: allaqachon
// tiklangan qator o'zgarmaydi. Ekranga faqat sonlar va qator raqamlari chiqadi — ism hech qachon.
// Fayl shaxsiy ma'lumot: serverga scp bilan, ishdan keyin o'chiring (GitHub Actions orqali EMAS — loglari ochiq).

import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
import type { PrismaService } from '../../src/common/database/prisma.service';
import { restoreAuditEntry, restoreCardNumbers, RestoreOutcome, RestoreOwnerKind } from '../../src/school/attendance/card-number-restore';
import { MatchedRow, matchOwners, readRestoreFile, RestoreFileRow } from '../../src/school/attendance/card-restore-file';
import { SchoolAuditService } from '../../src/school/common/school-audit.service';

const OPERATOR = 'Parvoz operatori';
const KINDS: readonly RestoreOwnerKind[] = ['STUDENT', 'STAFF'];
const LABEL: Readonly<Record<RestoreOwnerKind, string>> = { STUDENT: "o'quvchi", STAFF: 'xodim' };
/** Bir sababdagi qator raqamlaridan ko'pi bilan shuncha ko'rsatiladi (qolgani — soni). */
const MAX_LINES_SHOWN = 40;
const TX_TIMEOUT_MS = 120_000;

const REASONS: Readonly<Record<string, string>> = {
  UNKNOWN_KIND: "«Turi» o'quvchi ham, xodim ham emas",
  NOT_FOUND: "bazada mos ega yo'q: familiya, ism, sinf / F.I.Sh.",
  AMBIGUOUS: 'bazada bir nechta ega mos keldi',
  DUPLICATE_NUMBER: 'raqam takrorlangan',
  INVALID_NUMBER: "raqam noto'g'ri: 10 xona, nazorat raqami",
  DUPLICATE_OWNER: 'bitta egaga bir necha qator',
  OWNER_NOT_FOUND: "ega bu maktabda yo'q",
  STUDENT_ARCHIVED: "o'quvchi arxivda",
  STAFF_INACTIVE: 'xodim faol emas',
  OWNER_HAS_RESERVATION: 'egasiga boshqa raqam ajratilgan',
  OWNER_HAS_CARD: 'egasida boshqa faol karta bor',
  NUMBER_TAKEN: 'raqam band: karta yoki partiyada',
};

type LineCode = { line: number; code: string };

/** Tekshirish rejimi yoki rad etilganda tranzaksiyani bekor qilish belgisi. */
class Rollback extends Error {}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const out = (text = '') => process.stdout.write(`${text}\n`);

function lineList(values: ReadonlySet<number>): string {
  const sorted = [...values].sort((a, b) => a - b);
  const shown = sorted.slice(0, MAX_LINES_SHOWN).join(', ');
  return sorted.length > MAX_LINES_SHOWN ? `${shown} … (+${sorted.length - MAX_LINES_SHOWN})` : shown;
}

/** Sabab bo'yicha: soni va qator raqamlari (ism yo'q). */
function printGroups(title: string, entries: readonly LineCode[]): void {
  if (entries.length === 0) return;
  out(title);
  const groups = new Map<string, Set<number>>();
  for (const { line, code } of entries) groups.set(code, new Set([...(groups.get(code) ?? []), line]));
  for (const [code, set] of groups) out(`  ${code} (${REASONS[code] ?? code}): ${set.size} — qatorlar: ${lineList(set)}`);
}

/** Butun fayl bo'yicha takror raqamlar (o'quvchi va xodim orasida ham). */
function duplicateLines(rows: readonly RestoreFileRow[]): LineCode[] {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.number, (counts.get(row.number) ?? 0) + 1);
  return rows.filter((r) => (counts.get(r.number) ?? 0) > 1).map((r) => ({ line: r.line, code: 'DUPLICATE_NUMBER' }));
}

/** Ikkala tur bitta tranzaksiyada (`school-card` qulfi ostida); `commit` bo'lmasa yoki rad etilsa — bekor qilinadi. */
async function restoreAll(prisma: PrismaClient, schoolId: string, byKind: ReadonlyMap<RestoreOwnerKind, MatchedRow[]>, commit: boolean) {
  const audit = new SchoolAuditService(prisma as unknown as PrismaService);
  const outcomes = new Map<RestoreOwnerKind, RestoreOutcome>();
  try {
    await prisma.$transaction(
      async (tx) => {
        for (const kind of KINDS) {
          const outcome = await restoreCardNumbers(tx, kind, schoolId, byKind.get(kind) ?? []);
          outcomes.set(kind, outcome);
          if (outcome.created > 0) await audit.writeExternal(schoolId, OPERATOR, restoreAuditEntry(kind, outcome.created), tx);
        }
        if (!commit || [...outcomes.values()].some((o) => o.problems.length > 0)) throw new Rollback();
      },
      { timeout: TX_TIMEOUT_MS },
    );
    return { outcomes, committed: true };
  } catch (error) {
    if (error instanceof Rollback) return { outcomes, committed: false };
    throw error;
  }
}

/** Maktabdagi faol egalar (arxivdagi o'quvchi va faol bo'lmagan xodim moslashtirilmaydi). */
async function activeOwners(prisma: PrismaClient, schoolId: string) {
  const [students, staff] = await Promise.all([
    prisma.schoolStudent.findMany({
      where: { schoolId, archived: false },
      select: { id: true, lastName: true, firstName: true, class: { select: { name: true } } },
    }),
    prisma.schoolStaff.findMany({ where: { schoolId, active: true }, select: { id: true, fullName: true } }),
  ]);
  return {
    students: students.map((s) => ({ id: s.id, lastName: s.lastName, firstName: s.firstName, className: s.class?.name ?? '' })),
    staff,
  };
}

interface Plan {
  rows: readonly RestoreFileRow[];
  byKind: ReadonlyMap<RestoreOwnerKind, MatchedRow[]>;
  activeCount: Readonly<Record<RestoreOwnerKind, number>>;
  skipped: readonly LineCode[];
  blocking: readonly LineCode[];
}

/** Sonlar va qator raqamlari — ism hech qachon chiqmaydi. */
function printSummary(schoolCode: string, plan: Plan, outcomes: ReadonlyMap<RestoreOwnerKind, RestoreOutcome>, rejected: readonly LineCode[]): void {
  const inFile = (kind: RestoreOwnerKind) => plan.rows.filter((r) => r.kind === kind).length;
  const matched = (kind: RestoreOwnerKind) => plan.byKind.get(kind) ?? [];
  const unknownKind = plan.rows.filter((r) => !r.kind).length;
  out(`Maktab: ${schoolCode}`);
  out(`Fayl: ${plan.rows.length} qator — o'quvchi ${inFile('STUDENT')}, xodim ${inFile('STAFF')}${unknownKind ? `, turi noma'lum ${unknownKind}` : ''}`);
  out(`Bazada faol: o'quvchi ${plan.activeCount.STUDENT}, xodim ${plan.activeCount.STAFF}`);
  out(`Mos keldi: o'quvchi ${matched('STUDENT').length}/${inFile('STUDENT')}, xodim ${matched('STAFF').length}/${inFile('STAFF')}`);
  printGroups("O'tkazib yuboriladi (--skip-unmatched):", plan.skipped);
  printGroups('Fayl / moslash xatolari:', plan.blocking);
  printGroups('Rad etildi:', rejected);
  for (const kind of KINDS) {
    const outcome = outcomes.get(kind);
    const withoutRow = plan.activeCount[kind] - new Set(matched(kind).map((m) => m.ownerId)).size;
    out(
      `${LABEL[kind]}: yangi raqam ${outcome?.created ?? 0}, allaqachon tiklangan ${outcome?.alreadyRestored.length ?? 0}, ` +
        `faylda yo'q faol ${LABEL[kind]}lar ${Math.max(withoutRow, 0)}`,
    );
  }
}

async function main(): Promise<void> {
  const schoolRef = arg('school')?.trim();
  const file = arg('file');
  const apply = process.argv.includes('--apply');
  const skipUnmatched = process.argv.includes('--skip-unmatched');
  if (!schoolRef || !file) throw new Error('Kerak: --school <kod yoki id> --file <karta-raqamlari.csv> [--apply] [--skip-unmatched]');
  const rows = readRestoreFile(readFileSync(file, 'utf8'));
  const prisma = new PrismaClient();
  try {
    const school = await prisma.school.findFirst({ where: { OR: [{ code: schoolRef.toLowerCase() }, { id: schoolRef }] }, select: { id: true, code: true } });
    if (!school) throw new Error(`Maktab topilmadi: ${schoolRef}`);
    const owners = await activeOwners(prisma, school.id);
    const { matched, unmatched } = matchOwners(rows, owners);
    // Turi noma'lum qator — fayl buzuq: har doim to'xtatadi. Topilmagan / bir nechta mos — `--skip-unmatched` bilan o'tkaziladi.
    const isSkipped = (reason: string) => skipUnmatched && reason !== 'UNKNOWN_KIND';
    const plan: Plan = {
      rows,
      byKind: new Map(KINDS.map((kind) => [kind, matched.filter((m) => m.kind === kind)])),
      activeCount: { STUDENT: owners.students.length, STAFF: owners.staff.length },
      skipped: unmatched.filter((u) => isSkipped(u.reason)).map((u) => ({ line: u.line, code: u.reason })),
      blocking: [...unmatched.filter((u) => !isSkipped(u.reason)).map((u) => ({ line: u.line, code: u.reason })), ...duplicateLines(rows)],
    };
    const { outcomes, committed } = await restoreAll(prisma, school.id, plan.byKind, apply && plan.blocking.length === 0);
    const rejected = KINDS.flatMap((kind) =>
      (outcomes.get(kind)?.problems ?? []).map((p) => ({ line: (plan.byKind.get(kind) ?? [])[p.index]?.line ?? 0, code: p.code })),
    );
    printSummary(school.code, plan, outcomes, rejected);

    const ok = plan.blocking.length === 0 && rejected.length === 0;
    const created = KINDS.reduce((sum, kind) => sum + (outcomes.get(kind)?.created ?? 0), 0);
    if (committed && created > 0) out(`Natija: YOZILDI — ${created} ta raqam tiklandi.`);
    else if (committed) out("Natija: o'zgarish yo'q — mos qatorlarning hammasi allaqachon tiklangan.");
    else if (ok) out("Natija: TEKSHIRUV O'TDI — hech narsa yozilmadi. Yozish uchun xuddi shu buyruqqa --apply qo'shing.");
    else {
      const hint = unmatched.length > 0 && !skipUnmatched ? " Topilmaganlarni o'tkazib yuborish: --skip-unmatched." : '';
      out(`Natija: RAD ETILDI — hech narsa yozilmadi (hammasi yoki hech narsa).${hint}`);
    }
    process.exitCode = ok ? 0 : 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
