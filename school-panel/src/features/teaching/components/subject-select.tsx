'use client';

import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { SubjectKey } from '@/data/contracts';
import { useI18n } from '@/i18n';
import { SUBJECT_GROUPS } from '../subjects';

/** Fan tanlovi: 26 ta fan yo'nalish bo'yicha guruhlangan (`enums.schoolSubject`). */
export function SubjectSelect({
  id,
  value,
  onChange,
  invalid,
}: {
  id?: string;
  value: SubjectKey | '';
  onChange: (value: SubjectKey) => void;
  invalid?: boolean;
}) {
  const { t } = useI18n();
  return (
    <Select value={value} onValueChange={(v) => onChange(v as SubjectKey)}>
      <SelectTrigger id={id} aria-label={t('teaching.form.subject')} aria-invalid={invalid || undefined}>
        <SelectValue placeholder={t('teaching.form.subjectPlaceholder')} />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        {SUBJECT_GROUPS.map((group, index) => (
          <SelectGroup key={group.key}>
            {index > 0 && <SelectSeparator />}
            <SelectLabel>{t(`teaching.subjectGroups.${group.key}`)}</SelectLabel>
            {group.subjects.map((subject) => (
              <SelectItem key={subject} value={subject}>
                {t(`enums.schoolSubject.${subject}`)}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
