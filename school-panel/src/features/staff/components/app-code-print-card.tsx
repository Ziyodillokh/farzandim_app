'use client';

import QRCode from 'react-qr-code';

import { ParvozWordmark } from '@/components/layout/parvoz-wordmark';
import type { AppCodeView } from '@/data/mock/services/staff';
import { useI18n } from '@/i18n';

const QR_SIZE = 150;

/**
 * Chop etiladigan «Parvoz Employees»ga ulanish varag'i: QR, 10 belgili kod va qisqa yo'riqnoma. Faqat `PrintOnly` ichida —
 * kod ekranda oyna yopilgach hech qayerda qolmaydi (xuddi o'quvchi kirish kartasi kabi).
 */
export function AppCodePrintCard({ issued }: { issued: AppCodeView }) {
  const { t, formatDate } = useI18n();
  const until = formatDate(issued.expiresAt, 'd MMMM, HH:mm');
  return (
    <article data-testid="app-code-print-card" className="mx-auto w-[100mm] rounded-2xl border-2 border-black p-6 text-black">
      <header className="flex items-center justify-between gap-3 border-b border-black/30 pb-3">
        <p className="min-w-0 text-sm font-semibold leading-tight">{issued.school.name}</p>
        <ParvozWordmark size="sm" className="shrink-0" />
      </header>
      <h2 className="mt-4 font-display text-lg font-semibold">{t('staff.app.card.title')}</h2>
      <p className="mt-1 text-sm">
        <span className="font-semibold">{t('staff.app.card.teacher')}:</span> {issued.staff.fullName}
        {issued.staff.position && ` · ${issued.staff.position}`}
      </p>
      {/* QR va kod ustma-ust: kod hech qachon karta chetidan chiqmaydi, QR esa skanerlash uchun yetarlicha katta. */}
      <div className="mt-4 flex flex-col items-center gap-3">
        <div className="rounded-lg border border-black/40 bg-white p-2">
          <QRCode value={issued.qrPayload} size={QR_SIZE} level="M" />
        </div>
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-wide">{t('staff.app.card.code')}</p>
          <p className="mt-1 whitespace-nowrap font-mono text-2xl font-semibold tracking-[0.12em]">{issued.code}</p>
        </div>
      </div>
      <h3 className="mt-5 text-sm font-semibold">{t('staff.app.card.howTitle')}</h3>
      <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm">
        <li>{t('staff.app.card.step1')}</li>
        <li>{t('staff.app.card.step2')}</li>
        <li>{t('staff.app.card.step3')}</li>
      </ol>
      <p className="mt-4 border-t border-black/30 pt-3 text-xs">{t('staff.app.card.footer', { date: until })}</p>
    </article>
  );
}
