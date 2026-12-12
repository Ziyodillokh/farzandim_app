'use client';

import { Trash2 } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';

import { useCan } from '@/auth/use-session';
import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { CustomSubject } from '@/data/contracts';
import { CUSTOM_SUBJECT_MAX, CUSTOM_SUBJECT_MIN, customSubjectCreateSchema } from '@/data/schemas/teaching';
import { useI18n } from '@/i18n';
import { builtinSubjectOf } from '@/lib/school-subjects';
import { useCreateCustomSubject, useCustomSubjects, useDeleteCustomSubject } from '../hooks';

/**
 * «Yangi fan qo'shish»: maktabning o'z fani (lug'atda yo'q). Qo'shilgan fan darhol tanlanadi (`onCreated`). Pastda — qo'shilgan
 * fanlar; yuklamada ishlatilmaganini `teaching.manage` egasi o'chira oladi (jadval kataklaridagi nom saqlanadi).
 */
export function CustomSubjectDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (subject: CustomSubject) => void;
}) {
  const { t } = useI18n();
  const can = useCan();
  const canDelete = can('teaching.manage');
  const subjects = useCustomSubjects(open);
  const create = useCreateCustomSubject();
  const remove = useDeleteCustomSubject();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setError(null);
  }, [open]);

  const submit = (event: FormEvent) => {
    // Fan tanlovi boshqa forma (yuklama / jadval katagi) ichida — tashqi forma yuborilmasin.
    event.preventDefault();
    event.stopPropagation();
    const parsed = customSubjectCreateSchema.safeParse({ name });
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? 'errors.form.required';
      setError(
        message === 'errors.form.tooLong'
          ? t('errors.form.tooLong', { max: CUSTOM_SUBJECT_MAX })
          : message === 'errors.form.tooShort'
            ? t('errors.form.tooShort', { min: CUSTOM_SUBJECT_MIN })
            : message,
      );
      return;
    }
    const builtin = builtinSubjectOf(parsed.data.name);
    if (builtin) {
      setError(t('teaching.customSubjects.builtin', { name: t(`enums.schoolSubject.${builtin}`) }));
      return;
    }
    create.mutate(parsed.data, {
      onSuccess: (subject) => {
        onCreated(subject);
        onOpenChange(false);
      },
    });
  };

  const list = subjects.data ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('teaching.customSubjects.title')}</DialogTitle>
          <DialogDescription>{t('teaching.customSubjects.text')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <FormField label={t('teaching.customSubjects.name')} htmlFor="custom-subject-name" error={error ? { message: error } : undefined}>
            <Input
              id="custom-subject-name"
              value={name}
              maxLength={CUSTOM_SUBJECT_MAX}
              placeholder={t('teaching.customSubjects.placeholder')}
              aria-invalid={Boolean(error) || undefined}
              autoFocus
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          </FormField>

          {list.length > 0 && (
            <section className="grid gap-2" aria-label={t('teaching.customSubjects.listTitle')}>
              <p className="text-xs font-medium text-muted-foreground">{t('teaching.customSubjects.listTitle')}</p>
              <ul className="grid max-h-48 gap-1 overflow-y-auto rounded-xl border border-border/70 p-1">
                {list.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm">
                    <span className="min-w-0 flex-1 truncate" title={s.name}>
                      {s.name}
                    </span>
                    {s.inUse ? (
                      <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">{t('teaching.customSubjects.inUse')}</span>
                    ) : (
                      canDelete && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="shrink-0 text-muted-foreground hover:text-destructive"
                          aria-label={t('teaching.customSubjects.delete', { name: s.name })}
                          disabled={remove.isPending}
                          onClick={() => remove.mutate(s.id)}
                        >
                          <Trash2 />
                        </Button>
                      )
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {subjects.isError && <p className="text-xs text-destructive">{t('teaching.customSubjects.loadError')}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={create.isPending}>
              {t('teaching.customSubjects.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
