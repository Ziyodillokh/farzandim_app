'use client';

import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useI18n } from '@/i18n';
import type { TeacherChoiceOption, TeacherChoices } from '../lib/teacher-options';

const NONE = '__none__';
/** Ro'yxatda o'qituvchining shu fan sinflaridan nechtasi ko'rsatiladi. */
const MAX_CLASSES = 3;

function detailOf(option: TeacherChoiceOption): string {
  if (option.classNames.length === 0) return option.position;
  const shown = option.classNames.slice(0, MAX_CLASSES).join(', ');
  return option.classNames.length > MAX_CLASSES ? `${shown}, …` : shown;
}

function TeacherItem({ option }: { option: TeacherChoiceOption }) {
  const detail = detailOf(option);
  return (
    <SelectItem value={option.staffId} textValue={option.fullName}>
      <span className="flex min-w-0 items-baseline gap-1.5">
        <span className="truncate">{option.fullName}</span>
        {detail && <span className="truncate text-xs text-muted-foreground">{detail}</span>}
      </span>
    </SelectItem>
  );
}

/**
 * Katakning o'qituvchisi: yuqorida — shu fanni o'qitadiganlar (sinfdagilar birinchi, yonida — shu fan sinflari yoki lavozimi),
 * pastda — qolgan o'qituvchilar va «Tanlanmagan». Tugmada faqat ism.
 */
export function TeacherSelect({
  id,
  value,
  currentName,
  choices,
  onChange,
}: {
  id?: string;
  /** Tanlangan xodim id (`''` — tanlanmagan). */
  value: string;
  /** Tanlangan o'qituvchi ro'yxatda bo'lmasa (ishdan ketgan, boshqa sinfga o'tgan) — ko'rsatiladigan ism. */
  currentName: string;
  choices: TeacherChoices;
  onChange: (staffId: string, fullName: string) => void;
}) {
  const { t } = useI18n();
  const all = [...choices.suggested, ...choices.others];
  const missing: TeacherChoiceOption | null =
    value && !all.some((o) => o.staffId === value) ? { staffId: value, fullName: currentName || value, classNames: [], position: '' } : null;
  const selectedName = value ? (all.find((o) => o.staffId === value)?.fullName ?? missing?.fullName ?? '') : t('timetable.editor.teacherNone');

  return (
    <Select
      value={value || NONE}
      onValueChange={(next) => {
        if (next === NONE) onChange('', '');
        else onChange(next, [...all, ...(missing ? [missing] : [])].find((o) => o.staffId === next)?.fullName ?? '');
      }}
    >
      <SelectTrigger id={id} aria-label={t('timetable.editor.teacher')}>
        <SelectValue>
          <span className={value ? 'truncate' : 'truncate text-muted-foreground'}>{selectedName}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {/* «Tanlanmagan» — boshida: hech kim tanlanmaganda ro'yxat yuqoridan («Shu fan o'qituvchilari») ochiladi. */}
        <SelectItem value={NONE}>
          <span className="text-muted-foreground">{t('timetable.editor.teacherNone')}</span>
        </SelectItem>
        {missing && (
          <>
            <SelectSeparator />
            <TeacherItem option={missing} />
          </>
        )}
        {choices.suggested.length > 0 && (
          <SelectGroup>
            <SelectSeparator />
            <SelectLabel>{t('timetable.editor.teacherGroups.subject')}</SelectLabel>
            {choices.suggested.map((option) => (
              <TeacherItem key={option.staffId} option={option} />
            ))}
          </SelectGroup>
        )}
        {choices.others.length > 0 && (
          <SelectGroup>
            <SelectSeparator />
            <SelectLabel>{t(choices.suggested.length > 0 ? 'timetable.editor.teacherGroups.others' : 'timetable.editor.teacherGroups.all')}</SelectLabel>
            {choices.others.map((option) => (
              <TeacherItem key={option.staffId} option={option} />
            ))}
          </SelectGroup>
        )}
      </SelectContent>
    </Select>
  );
}
