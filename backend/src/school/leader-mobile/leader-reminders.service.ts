// Rahbar telefoni — «Eslatmalar · N faol» (TZ U57): panel Smart Reminder ro'yxatining faqat ko'rish uchun qisqa
// ko'rinishi — yoqilgan va hali yuborilishi kutilayotganlar, eng yaqini birinchi. Yaratish, tahrirlash, to'xtatish —
// Maktab panelida (telefonga yozish yo'li ochilmagan). Vasiylar ro'yxatiga yuborilgan eslatmada ismlar emas, faqat soni.

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/database/prisma.service';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { listQuerySchema, parseOrThrow } from '../common/school-zod';
import { pageOf } from '../comms/comms-paging';
import { loadRoster } from '../comms/comms-roster';
import { ReminderRow, reminderRows } from '../comms/reminder-views';

export interface LeaderReminderView {
  id: string;
  kind: ReminderRow['kind'];
  title: string;
  body: string;
  /** Keyingi yuborilish — Toshkent devor soati "YYYY-MM-DDTHH:MM:SS". */
  nextAt: string;
  repeat: ReminderRow['repeat'];
  audienceKind: ReminderRow['audience']['kind'];
  /** Sinflar nomi ("5-A"); butun maktab yoki vasiylar ro'yxati — bo'sh. */
  audienceNames: string[];
  recipients: number;
}

export function toLeaderReminder(row: ReminderRow): LeaderReminderView | null {
  if (row.nextAt === null || !row.active) return null;
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    nextAt: row.nextAt,
    repeat: row.repeat,
    audienceKind: row.audience.kind,
    audienceNames: row.audience.kind === 'CLASSES' ? row.audienceNames : [],
    recipients: row.recipients,
  };
}

@Injectable()
export class LeaderRemindersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: SchoolActor, raw: Record<string, unknown>) {
    assertCan(actor, 'reminders.manage');
    const query = parseOrThrow(listQuerySchema, raw);
    const [roster, active] = await Promise.all([
      loadRoster(this.prisma, actor.schoolId),
      this.prisma.schoolReminder.findMany({ where: { schoolId: actor.schoolId, active: true } }),
    ]);
    const items = reminderRows(roster, active, new Date())
      .map(toLeaderReminder)
      .filter((r): r is LeaderReminderView => r !== null);
    return pageOf(items, query.page, query.limit);
  }
}
