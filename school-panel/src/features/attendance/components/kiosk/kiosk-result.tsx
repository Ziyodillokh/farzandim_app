'use client';

import { AlertTriangle, CheckCircle2, Clock4, Info, LogOut, WifiOff, XCircle, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';

import type { AttendanceStatus } from '@/data/contracts';
import { lateText } from '@/features/staff-time/format';
import { useI18n } from '@/i18n';
import { formatCardUid } from '@/lib/card-number';
import { cn } from '@/lib/utils';
import { FitName } from './fit-name';

export const RESULT_HIDE_MS = 4000;
/** Tanilmagan karta kodi bilan — kodni yozib olishga ulgurilsin (bosilsa yoki yangi karta tegizilsa — darhol yopiladi). */
export const UNKNOWN_HIDE_MS = 6500;

/** Karta kirish nuqtasida rad etilgan holatlar. */
export type CardRejection = 'UNKNOWN' | 'BLOCKED' | 'INVALID' | 'OUTSIDE';

export type KioskOutcome =
  | { kind: 'success'; name: string; className: string; status: AttendanceStatus; time: string; already: boolean; suspicious?: boolean; photoUrl?: string | null }
  | { kind: 'left'; name: string; className: string; time: string; photoUrl?: string | null }
  /** Xodim kartasi: IN — keldi yoki qaytdi, OUT — ketdi, NONE — 1 daqiqa ichida qayta tegish. */
  | { kind: 'staff'; direction: 'IN' | 'OUT' | 'NONE'; name: string; position: string; time: string; lateMinutes: number; suspicious: boolean; photo: string | null }
  /** `code` — tanilmagan kartaning seriya raqami (panelda biriktirish uchun). */
  | { kind: 'card'; result: CardRejection; name: string | null; code?: string | null }
  | { kind: 'queued' }
  | { kind: 'notFound'; code: string }
  | { kind: 'error'; message: string };

type Look = { icon: LucideIcon; ring: string; glow: string; bar: string };

const LOOKS: Record<'present' | 'late' | 'already' | 'failed', Look> = {
  present: { icon: CheckCircle2, ring: 'bg-emerald-400/15 text-emerald-300', glow: 'from-emerald-400/25', bar: 'bg-emerald-400' },
  late: { icon: Clock4, ring: 'bg-amber-400/15 text-amber-300', glow: 'from-amber-400/25', bar: 'bg-amber-400' },
  already: { icon: Info, ring: 'bg-brand-500/20 text-brand-300', glow: 'from-brand-500/25', bar: 'bg-brand-500' },
  failed: { icon: XCircle, ring: 'bg-red-400/15 text-red-300', glow: 'from-red-400/25', bar: 'bg-red-400' },
};

function lookFor(outcome: KioskOutcome): Look {
  switch (outcome.kind) {
    case 'success':
      if (outcome.already) return LOOKS.already;
      return outcome.status === 'LATE' ? LOOKS.late : LOOKS.present;
    case 'left':
      return { ...LOOKS.already, icon: LogOut };
    case 'staff':
      if (outcome.direction === 'OUT') return { ...LOOKS.already, icon: LogOut };
      if (outcome.direction === 'NONE') return LOOKS.already;
      return outcome.lateMinutes > 0 ? LOOKS.late : LOOKS.present;
    case 'queued':
      return { ...LOOKS.late, icon: WifiOff };
    default:
      return LOOKS.failed;
  }
}

/** Bola Parvoz ilovasida qo'ygan rasmi — navbatchi kartani kim tegizganini ko'radi (yuklanmasa — ko'rsatilmaydi). */
function StudentPhoto({ url, name }: { url?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) return null;
  return (
    // Imzolangan qisqa muddatli havola (backend orqali) — Next tasvir optimizatsiyasi kerak emas.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={name} onError={() => setFailed(true)} className="mx-auto mt-5 h-32 w-32 rounded-full object-cover ring-4 ring-white/25 md:h-40 md:w-40" />
  );
}

function SuccessBody({ outcome, look }: { outcome: Extract<KioskOutcome, { kind: 'success' }>; look: Look }) {
  const { t } = useI18n();
  return (
    <>
      <StudentPhoto url={outcome.photoUrl} name={outcome.name} />
      <p className="mt-6 text-lg font-semibold text-white/70">
        {outcome.already ? t('attendance.kiosk.alreadyTitle') : outcome.status === 'LATE' ? t('attendance.kiosk.welcomeLate') : t('attendance.kiosk.welcome')}
      </p>
      <FitName text={outcome.name} className="mt-2 font-display text-4xl font-semibold leading-tight md:text-5xl" />
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-base">
        <span className="rounded-full bg-white/10 px-4 py-1.5 font-display font-semibold">{outcome.className}</span>
        <span className={cn('rounded-full px-4 py-1.5 font-semibold', look.ring)}>{t(`enums.attendanceStatus.${outcome.status}`)}</span>
        <span className="rounded-full bg-white/10 px-4 py-1.5 font-mono font-semibold tabular-nums">{outcome.time}</span>
      </div>
      {outcome.already && <p className="mt-4 text-sm text-white/60">{t('attendance.kiosk.alreadyText')}</p>}
      {outcome.suspicious && (
        <p className="mx-auto mt-4 flex max-w-md items-center justify-center gap-2 rounded-2xl bg-amber-400/15 px-4 py-2 text-sm font-semibold text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {t('cards.kiosk.suspicious')}
        </p>
      )}
    </>
  );
}

/** Xodim: rasm (navbatchi kartani boshqa odam tegizmaganini ko'radi), ism, lavozim, vaqt, kechikish. */
function StaffBody({ outcome, look }: { outcome: Extract<KioskOutcome, { kind: 'staff' }>; look: Look }) {
  const { t } = useI18n();
  const title =
    outcome.direction === 'OUT'
      ? t('staffTime.kiosk.bye')
      : outcome.direction === 'NONE'
        ? t('staffTime.kiosk.already')
        : outcome.lateMinutes > 0
          ? t('staffTime.kiosk.welcomeLate', { late: lateText(outcome.lateMinutes, t) })
          : t('staffTime.kiosk.welcome');
  return (
    <>
      <StudentPhoto url={outcome.photo} name={outcome.name} />
      <p className="mt-6 text-lg font-semibold text-white/70">{title}</p>
      <FitName text={outcome.name} className="mt-2 font-display text-4xl font-semibold leading-tight md:text-5xl" />
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-base">
        <span className={cn('rounded-full px-4 py-1.5 font-semibold', look.ring)}>{t('staffTime.kiosk.badge')}</span>
        {outcome.position && <span className="rounded-full bg-white/10 px-4 py-1.5 font-semibold">{outcome.position}</span>}
        <span className="rounded-full bg-white/10 px-4 py-1.5 font-mono font-semibold tabular-nums">{outcome.time}</span>
      </div>
      {outcome.suspicious && (
        <p className="mx-auto mt-4 flex max-w-md items-center justify-center gap-2 rounded-2xl bg-amber-400/15 px-4 py-2 text-sm font-semibold text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {t('cards.kiosk.suspicious')}
        </p>
      )}
    </>
  );
}

function Body({ outcome, look }: { outcome: KioskOutcome; look: Look }) {
  const { t } = useI18n();
  switch (outcome.kind) {
    case 'success':
      return <SuccessBody outcome={outcome} look={look} />;
    case 'staff':
      return <StaffBody outcome={outcome} look={look} />;
    case 'left':
      return (
        <>
          <StudentPhoto url={outcome.photoUrl} name={outcome.name} />
          <p className="mt-6 text-lg font-semibold text-white/70">{t('cards.kiosk.leftTitle')}</p>
          <FitName text={outcome.name} className="mt-2 font-display text-4xl font-semibold leading-tight md:text-5xl" />
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-base">
            <span className="rounded-full bg-white/10 px-4 py-1.5 font-display font-semibold">{outcome.className}</span>
            <span className="rounded-full bg-white/10 px-4 py-1.5 font-mono font-semibold tabular-nums">{outcome.time}</span>
          </div>
        </>
      );
    case 'card':
      return (
        <>
          <p className="mt-6 font-display text-3xl font-semibold">{t(`cards.kiosk.result.${outcome.result}.title`)}</p>
          {outcome.name && <p className="mt-2 text-xl font-semibold text-white/80">{outcome.name}</p>}
          <p className="mx-auto mt-3 max-w-md text-base text-white/70">{t(`cards.kiosk.result.${outcome.result}.text`)}</p>
          {outcome.code && (
            <>
              <p className="mt-5 font-mono text-xl font-semibold tracking-wider text-white/90">{t('cards.kiosk.unknownCode', { code: formatCardUid(outcome.code) })}</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-white/55">{t('cards.kiosk.unknownStaffHint')}</p>
            </>
          )}
        </>
      );
    case 'queued':
      return (
        <>
          <p className="mt-6 font-display text-3xl font-semibold">{t('cards.kiosk.queuedTitle')}</p>
          <p className="mx-auto mt-3 max-w-md text-base text-white/70">{t('cards.kiosk.queuedText')}</p>
        </>
      );
    case 'notFound':
      return (
        <>
          <p className="mt-6 font-display text-3xl font-semibold">{t('attendance.kiosk.notFoundTitle')}</p>
          <p className="mx-auto mt-3 max-w-md text-base text-white/70">{t('attendance.kiosk.notFoundText', { code: outcome.code })}</p>
        </>
      );
    default:
      return (
        <>
          <p className="mt-6 font-display text-3xl font-semibold">{t('attendance.kiosk.errorTitle')}</p>
          <p className="mx-auto mt-3 max-w-md text-base text-white/70">{outcome.message}</p>
        </>
      );
  }
}

/** Katta natija kartochkasi — 4 soniyadan keyin o'zi yopiladi (yoki bosilsa). */
export function KioskResult({ outcome, onClose }: { outcome: KioskOutcome; onClose: () => void }) {
  const hideMs = outcome.kind === 'card' && outcome.code ? UNKNOWN_HIDE_MS : RESULT_HIDE_MS;
  useEffect(() => {
    const id = setTimeout(onClose, hideMs);
    return () => clearTimeout(id);
  }, [outcome, onClose, hideMs]);

  const look = lookFor(outcome);
  const Icon = outcome.kind === 'error' ? AlertTriangle : look.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-950/70 p-6 backdrop-blur-md animate-fade-in" onClick={onClose} role="alertdialog" aria-live="assertive">
      <div className={cn('relative w-full max-w-3xl overflow-hidden rounded-[2rem] border border-white/10 bg-brand-900 bg-gradient-to-b to-brand-900 p-8 text-center md:p-10 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.85)] animate-slide-up', look.glow)}>
        <div className={cn('mx-auto flex h-24 w-24 items-center justify-center rounded-full', look.ring)}>
          <Icon className="h-14 w-14" strokeWidth={1.75} />
        </div>
        <Body outcome={outcome} look={look} />
        <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/5">
          <div className={cn('h-full origin-left', look.bar)} style={{ animation: `kiosk-countdown ${hideMs}ms linear forwards` }} />
        </div>
      </div>
    </div>
  );
}
