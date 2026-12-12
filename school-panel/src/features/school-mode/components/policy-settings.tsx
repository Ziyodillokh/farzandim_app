'use client';

import {
  AppWindow,
  Ban,
  Camera,
  CameraOff,
  Clapperboard,
  Clock,
  CreditCard,
  Gamepad2,
  GraduationCap,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  MessagesSquare,
  Phone,
  Siren,
  SlidersHorizontal,
  Smartphone,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';

import { SectionCard } from '@/components/common/section-card';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import type { AppCategory, SchoolModePolicy } from '@/data/contracts';
import type { ShiftRow } from '@/data/mock/services/school-mode';
import { BLOCKABLE_CATEGORIES, type PolicyPatch } from '@/data/schemas/school-mode';
import { type TKey, useI18n } from '@/i18n';
import { cn } from '@/lib/utils';
import { TILE, TONE_ORB, TONE_TILE } from '../lib';

export const CATEGORY_ICONS: Record<AppCategory, LucideIcon> = {
  GAME: Gamepad2,
  SOCIAL: MessagesSquare,
  VIDEO: Clapperboard,
  EDU: GraduationCap,
  OTHER: AppWindow,
};

const ALWAYS: ReadonlyArray<[LucideIcon, TKey]> = [
  [Phone, 'schoolMode.policies.calls'],
  [MessageSquare, 'schoolMode.policies.sms'],
  [Siren, 'schoolMode.policies.emergencyCalls'],
];

type Props = { policy: SchoolModePolicy; shifts: ShiftRow[]; canManage: boolean; onChange: (patch: PolicyPatch) => void };

const CARD_RULES: ReadonlyArray<[LucideIcon, TKey]> = [
  [LogIn, 'schoolMode.policies.cardRules.in'],
  [LogOut, 'schoolMode.policies.cardRules.out'],
  [UserCheck, 'schoolMode.policies.cardRules.noTap'],
  [Clock, 'schoolMode.policies.cardRules.forgot'],
];

/** Qachon bloklanadi: faqat karta bilan kirgandan chiqqunicha (server shu qoidada hisoblaydi). */
export function CardTriggerInfo() {
  const { t } = useI18n();
  return (
    <SectionCard icon={<CreditCard />} title={t('schoolMode.policies.cardTitle')} description={t('schoolMode.policies.cardDescription')}>
      <ul className="space-y-2.5">
        {CARD_RULES.map(([Icon, key]) => (
          <li key={key} className={cn('flex items-start gap-3 p-3 text-sm', TILE)}>
            <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset', TONE_ORB.primary)}>
              <Icon className="h-4 w-4" aria-hidden />
            </span>
            <span className="pt-1.5 leading-snug">{t(key)}</span>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function SettingRow({ id, title, hint, checked, disabled, onChange }: { id: string; title: string; hint: string; checked: boolean; disabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className={cn('flex items-center justify-between gap-4 p-3.5', TILE)}>
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
      </label>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

/** Umumiy: yoqilgan, tanaffusda ochish, qaysi smenalar. */
export function GeneralSettings({ policy, shifts, canManage, onChange }: Props) {
  const { t } = useI18n();
  const toggleShift = (id: string, on: boolean) =>
    onChange({ shiftIds: on ? [...policy.shiftIds, id] : policy.shiftIds.filter((s) => s !== id) });
  return (
    <SectionCard icon={<SlidersHorizontal />} title={t('schoolMode.policies.general')}>
      <div className="space-y-3">
        <SettingRow
          id="sm-enabled"
          title={t('schoolMode.policies.enabled')}
          hint={t('schoolMode.policies.enabledHint')}
          checked={policy.enabled}
          disabled={!canManage}
          onChange={(enabled) => onChange({ enabled })}
        />
        <SettingRow
          id="sm-relax"
          title={t('schoolMode.policies.relax')}
          hint={t('schoolMode.policies.relaxHint')}
          checked={policy.relaxDuringBreaks}
          disabled={!canManage}
          onChange={(relaxDuringBreaks) => onChange({ relaxDuringBreaks })}
        />
        <div className="pt-2">
          <p className="text-sm font-medium">{t('schoolMode.policies.shifts')}</p>
          <p className="mb-2 text-xs text-muted-foreground">{t('schoolMode.policies.shiftsHint')}</p>
          <div className="flex flex-wrap gap-3">
            {shifts.map((s) => (
              <label key={s.id} className={cn('flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm', TILE)}>
                <Checkbox checked={policy.shiftIds.includes(s.id)} disabled={!canManage} onCheckedChange={(v) => toggleShift(s.id, v === true)} />
                <span className="font-medium">{s.name}</span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {s.start}–{s.end}
                </span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </SectionCard>
  );
}

/** Cheklanadigan toifalar (kamida bittasi) va har doim ochiq aloqa. */
export function CategorySettings({ policy, canManage, onChange }: Omit<Props, 'shifts'>) {
  const { t } = useI18n();
  const toggle = (c: (typeof BLOCKABLE_CATEGORIES)[number], on: boolean) => {
    const current = policy.blockedCategories.filter((x): x is (typeof BLOCKABLE_CATEGORIES)[number] => (BLOCKABLE_CATEGORIES as readonly string[]).includes(x));
    onChange({ blockedCategories: on ? [...current, c] : current.filter((x) => x !== c) });
  };
  return (
    <SectionCard icon={<Ban />} title={t('schoolMode.policies.blocked')} description={t('schoolMode.policies.blockedHint')}>
      <div className="grid gap-3 sm:grid-cols-3">
        {BLOCKABLE_CATEGORIES.map((c) => {
          const Icon = CATEGORY_ICONS[c];
          const on = policy.blockedCategories.includes(c);
          const last = on && policy.blockedCategories.length <= 1;
          return (
            <label
              key={c}
              className={cn(
                'flex cursor-pointer flex-col gap-3 rounded-xl p-4 ring-1 ring-inset transition-colors',
                on ? TONE_TILE.primary : TONE_TILE.muted,
                !canManage && 'cursor-default',
              )}
            >
              <div className="flex items-center justify-between">
                <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl ring-1 ring-inset', on ? TONE_ORB.primary : TONE_ORB.muted)}>
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <Switch checked={on} disabled={!canManage || last} onCheckedChange={(v) => toggle(c, v)} aria-label={t(`enums.appCategory.${c}`)} />
              </div>
              <div>
                <p className="text-sm font-semibold">{t(`enums.appCategory.${c}`)}</p>
                <p className="text-xs text-muted-foreground">{t(`schoolMode.policies.categoryHint.${c}`)}</p>
              </div>
            </label>
          );
        })}
      </div>
      <div className={cn('mt-4 rounded-xl p-4 ring-1 ring-inset', TONE_TILE.success)}>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-semibold">{t('schoolMode.policies.alwaysAllowed')}</p>
          <p className="text-xs text-muted-foreground">{t('schoolMode.policies.alwaysAllowedHint')}</p>
        </div>
        <ul className="grid gap-2 sm:grid-cols-3">
          {ALWAYS.map(([Icon, key]) => (
            <li key={key} className="flex flex-col gap-2 rounded-lg bg-white/70 p-3 text-sm ring-1 ring-inset ring-border/50 dark:bg-white/[0.04]">
              <span className="flex items-center justify-between">
                <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg ring-1 ring-inset', TONE_ORB.success)}>
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="inline-flex items-center gap-1 text-2xs font-medium text-muted-foreground">
                  <Lock className="h-3 w-3" aria-hidden />
                  {t('schoolMode.policies.locked')}
                </span>
              </span>
              <span className="font-medium leading-snug">{t(key)}</span>
            </li>
          ))}
        </ul>
      </div>
    </SectionCard>
  );
}

const CAMERA_PLATFORMS: ReadonlyArray<{ key: 'android' | 'ios'; works: boolean }> = [
  { key: 'android', works: true },
  { key: 'ios', works: false },
];

/**
 * Dars vaqtida kamera: Android ilovasi kamera ilovalarini va boshqa ilovada ochilgan kamerani
 * ilovalar bilan bir xil oynada yopadi. iPhone'da Apple API'si yo'q — buni ochiq aytamiz.
 */
export function CameraSettings({ policy, canManage, onChange }: Omit<Props, 'shifts'>) {
  const { t } = useI18n();
  const on = policy.blockCamera;
  const Icon = on ? CameraOff : Camera;
  return (
    <SectionCard icon={<Camera />} title={t('schoolMode.policies.camera.title')} description={t('schoolMode.policies.camera.description')}>
      <label
        htmlFor="sm-camera"
        className={cn(
          'flex cursor-pointer items-center gap-4 rounded-xl p-4 ring-1 ring-inset transition-colors',
          on ? TONE_TILE.primary : TONE_TILE.muted,
          !canManage && 'cursor-default',
        )}
      >
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset', on ? TONE_ORB.primary : TONE_ORB.muted)}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{t('schoolMode.policies.camera.toggle')}</span>
          <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{t('schoolMode.policies.camera.toggleHint')}</span>
        </span>
        <Switch
          id="sm-camera"
          checked={on}
          disabled={!canManage}
          onCheckedChange={(blockCamera) => onChange({ blockCamera })}
          aria-label={t('schoolMode.policies.camera.toggle')}
        />
      </label>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {CAMERA_PLATFORMS.map(({ key, works }) => (
          <li key={key} className={cn('flex items-start gap-3 p-3 text-sm', TILE)}>
            <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset', works ? TONE_ORB.success : TONE_ORB.muted)}>
              <Smartphone className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block font-medium">{t(`schoolMode.policies.camera.${key}`)}</span>
              <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{t(`schoolMode.policies.camera.${key}Body`)}</span>
            </span>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
