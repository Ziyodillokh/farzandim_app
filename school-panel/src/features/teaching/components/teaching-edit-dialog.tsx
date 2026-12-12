'use client';

import { useEffect, useState } from 'react';

import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { TeachingAssignment } from '@/data/contracts';
import { TEACHING_GROUP_MAX, type TeachingUpdateInput } from '@/data/schemas/teaching';
import { useI18n } from '@/i18n';
import { useUpdateTeaching } from '../hooks';
import { choiceOfAssignment, sameChoice, type SubjectChoice, teachingFieldsOf } from '../subject-choice';
import { SubjectSelect } from './subject-select';

/** «Fanni belgilash» / «Tahrirlash»: fan va guruh. Faqat o'zgargan maydonlar yuboriladi. */
export function TeachingEditDialog({ target, onOpenChange }: { target: TeachingAssignment | null; onOpenChange: (open: boolean) => void }) {
  const { t } = useI18n();
  const update = useUpdateTeaching();
  const [subject, setSubject] = useState<SubjectChoice | null>(null);
  const [groupName, setGroupName] = useState('');
  const [subjectError, setSubjectError] = useState(false);

  useEffect(() => {
    if (!target) return;
    setSubject(choiceOfAssignment(target));
    setGroupName(target.groupName ?? '');
    setSubjectError(false);
  }, [target]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!target) return;
    if (!subject) {
      setSubjectError(true);
      return;
    }
    const group = groupName.trim() || null;
    // Fan o'zgarsa — `subject` va `customSubjectId` birga (maktab fani `OTHER` bilan; lug'at faniga o'tishda server tozalaydi).
    const input: TeachingUpdateInput = {
      ...(!sameChoice(subject, choiceOfAssignment(target)) && teachingFieldsOf(subject)),
      ...(group !== target.groupName && { groupName: group }),
    };
    if (Object.keys(input).length === 0) {
      onOpenChange(false);
      return;
    }
    update.mutate({ id: target.id, input }, { onSuccess: () => onOpenChange(false) });
  };

  const settingSubject = target?.subject === null;

  return (
    <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t(settingSubject ? 'teaching.form.setSubjectTitle' : 'teaching.form.editTitle')}</DialogTitle>
          <DialogDescription>{target ? `${target.staffName} · ${target.className}` : ''}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <FormField label={t('teaching.form.subject')} error={subjectError ? { message: 'errors.form.required' } : undefined}>
            <SubjectSelect
              value={subject}
              invalid={subjectError}
              onChange={(v) => {
                setSubject(v);
                setSubjectError(false);
              }}
            />
          </FormField>
          <FormField label={t('teaching.form.group')} htmlFor="teaching-edit-group" optional hint={t('teaching.form.groupHint')}>
            <Input
              id="teaching-edit-group"
              value={groupName}
              maxLength={TEACHING_GROUP_MAX}
              placeholder={t('teaching.form.groupPlaceholder')}
              onChange={(e) => setGroupName(e.target.value)}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={update.isPending}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
