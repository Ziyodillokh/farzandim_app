'use client';

import { useEffect, useState } from 'react';

import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { clockToday } from '@/data/mock/clock';
import { TEACHING_GROUP_MAX, teachingCreateSchema } from '@/data/schemas/teaching';
import { useClassOptions } from '@/features/students/hooks';
import { useI18n } from '@/i18n';
import { useCreateTeaching, useTeachingStaffOptions } from '../hooks';
import { type SubjectChoice, teachingFieldsOf } from '../subject-choice';
import { SubjectSelect } from './subject-select';

type Field = 'staffId' | 'classId' | 'subject' | 'groupName' | 'startsOn';
type FieldErrors = Partial<Record<Field, string>>;

type Draft = { staffId: string; classId: string; subject: SubjectChoice | null; groupName: string; startsOn: string };

const emptyDraft = (): Draft => ({ staffId: '', classId: '', subject: null, groupName: '', startsOn: clockToday() });

/** «Yuklama qo'shish»: o'qituvchi (faol fan o'qituvchisi / sinf rahbari), sinf, fan, ixtiyoriy guruh va boshlanish sanasi. */
export function TeachingFormDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useI18n();
  const create = useCreateTeaching();
  const staff = useTeachingStaffOptions(open);
  const classes = useClassOptions();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (!open) return;
    setDraft(emptyDraft());
    setErrors({});
  }, [open]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const fields = draft.subject ? teachingFieldsOf(draft.subject) : null;
    const parsed = teachingCreateSchema.safeParse({
      ...draft,
      subject: fields?.subject,
      customSubjectId: fields?.customSubjectId ?? undefined,
      startsOn: draft.startsOn || undefined,
    });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) next[(issue.path[0] === 'customSubjectId' ? 'subject' : issue.path[0]) as Field] ??= issue.message;
      setErrors(next);
      return;
    }
    const { groupName, customSubjectId, ...rest } = parsed.data;
    create.mutate({ ...rest, ...(customSubjectId ? { customSubjectId } : {}), ...(groupName ? { groupName } : {}) }, { onSuccess: () => onOpenChange(false) });
  };

  const error = (field: Field) => (errors[field] ? { message: errors[field] === 'errors.form.tooLong' ? t('errors.form.tooLong', { max: TEACHING_GROUP_MAX }) : errors[field] } : undefined);
  const teachers = staff.data ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('teaching.form.createTitle')}</DialogTitle>
          <DialogDescription>{t('teaching.form.createText')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <FormField label={t('teaching.form.teacher')} error={error('staffId')} hint={staff.isError || classes.isError ? t('teaching.form.optionsError') : staff.isSuccess && teachers.length === 0 ? t('teaching.form.noTeachers') : undefined}>
            <Select value={draft.staffId} onValueChange={(v) => set('staffId', v)}>
              <SelectTrigger aria-label={t('teaching.form.teacher')} aria-invalid={Boolean(errors.staffId) || undefined}>
                <SelectValue placeholder={t('teaching.form.teacherPlaceholder')} />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {teachers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    <span className="whitespace-nowrap">{s.fullName}</span>
                    {s.role === 'HOMEROOM' && <span className="ml-1.5 text-xs text-muted-foreground">· {t('teaching.homeroomHint')}</span>}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t('teaching.form.class')} error={error('classId')}>
              <Select value={draft.classId} onValueChange={(v) => set('classId', v)}>
                <SelectTrigger aria-label={t('teaching.form.class')} aria-invalid={Boolean(errors.classId) || undefined}>
                  <SelectValue placeholder={t('teaching.form.classPlaceholder')} />
                </SelectTrigger>
                <SelectContent className="max-h-80">
                  {(classes.data ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label={t('teaching.form.subject')} error={error('subject')}>
              <SubjectSelect value={draft.subject} onChange={(v) => set('subject', v)} invalid={Boolean(errors.subject)} />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t('teaching.form.group')} htmlFor="teaching-group" optional error={error('groupName')} hint={t('teaching.form.groupHint')}>
              <Input
                id="teaching-group"
                value={draft.groupName}
                maxLength={TEACHING_GROUP_MAX}
                placeholder={t('teaching.form.groupPlaceholder')}
                onChange={(e) => set('groupName', e.target.value)}
              />
            </FormField>
            <FormField label={t('teaching.form.startsOn')} htmlFor="teaching-starts" error={error('startsOn')} hint={t('teaching.form.startsOnHint')}>
              <Input id="teaching-starts" type="date" value={draft.startsOn} onChange={(e) => set('startsOn', e.target.value)} />
            </FormField>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={create.isPending}>
              {t('teaching.form.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
