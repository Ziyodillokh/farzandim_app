'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';

import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useI18n } from '@/i18n';
import { useCustomSubjects } from '../hooks';
import { ADD_SUBJECT_TOKEN, choiceFromToken, choiceToken, type SubjectChoice } from '../subject-choice';
import { SUBJECT_GROUPS } from '../subjects';
import { CustomSubjectDialog } from './custom-subject-dialog';

/**
 * Fan tanlovi (dars yuklamasi va dars jadvali): lug'atdagi fanlar yo'nalish bo'yicha, so'ng «Maktab fanlari» (maktab o'zi
 * qo'shgan) va oxirida «Yangi fan qo'shish». Umumiy «Boshqa» faqat joriy qiymat bo'lsa ko'rinadi (eski yozuvlar uchun);
 * jadvaldagi ro'yxatda yo'q eski matn ham shu tarzda saqlanib turadi.
 */
export function SubjectSelect({
  id,
  value,
  onChange,
  invalid,
}: {
  id?: string;
  value: SubjectChoice | null;
  onChange: (value: SubjectChoice) => void;
  invalid?: boolean;
}) {
  const { t } = useI18n();
  const customs = useCustomSubjects();
  const [adding, setAdding] = useState(false);
  const list = customs.data ?? [];
  const showOther = value?.kind === 'builtin' && value.key === 'OTHER';
  const groups = SUBJECT_GROUPS.map((g) => ({ ...g, subjects: g.subjects.filter((s) => s !== 'OTHER' || showOther) })).filter((g) => g.subjects.length > 0);
  // Joriy maktab fani ro'yxatda hali (yoki endi) yo'q bo'lsa ham trigger nomini ko'rsatsin.
  const currentMissing = value?.kind === 'custom' && !list.some((s) => s.id === value.id) ? value : null;

  const select = (token: string) => {
    if (token === ADD_SUBJECT_TOKEN) {
      // Select yopilib, fokusni qaytargandan keyin oyna ochilsin (aks holda fokus oynadan chiqib ketadi).
      window.setTimeout(() => setAdding(true), 0);
      return;
    }
    const next = choiceFromToken(token, list, value);
    if (next) onChange(next);
  };

  return (
    <>
      <Select value={choiceToken(value)} onValueChange={select}>
        <SelectTrigger id={id} aria-label={t('teaching.form.subject')} aria-invalid={invalid || undefined}>
          <SelectValue placeholder={t('teaching.form.subjectPlaceholder')} />
        </SelectTrigger>
        <SelectContent className="max-h-80">
          {value?.kind === 'legacy' && (
            <SelectItem value={choiceToken(value)}>
              <span className="whitespace-nowrap">{value.text}</span>
            </SelectItem>
          )}
          {groups.map((group, index) => (
            <SelectGroup key={group.key}>
              {(index > 0 || value?.kind === 'legacy') && <SelectSeparator />}
              <SelectLabel>{t(`teaching.subjectGroups.${group.key}`)}</SelectLabel>
              {group.subjects.map((subject) => (
                <SelectItem key={subject} value={subject}>
                  {t(`enums.schoolSubject.${subject}`)}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
          {(list.length > 0 || currentMissing) && (
            <SelectGroup>
              <SelectSeparator />
              <SelectLabel>{t('teaching.subjectGroups.custom')}</SelectLabel>
              {currentMissing && <SelectItem value={choiceToken(currentMissing)}>{currentMissing.name}</SelectItem>}
              {list.map((s) => (
                <SelectItem key={s.id} value={choiceToken({ kind: 'custom', id: s.id, name: s.name })}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectGroup>
          )}
          <SelectSeparator />
          <SelectItem value={ADD_SUBJECT_TOKEN} className="font-medium text-primary focus:text-primary">
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <Plus className="h-4 w-4" />
              {t('teaching.customSubjects.add')}
            </span>
          </SelectItem>
        </SelectContent>
      </Select>
      <CustomSubjectDialog open={adding} onOpenChange={setAdding} onCreated={(s) => onChange({ kind: 'custom', id: s.id, name: s.name })} />
    </>
  );
}
