'use client';

import type { FieldError, UseFormRegisterReturn } from 'react-hook-form';

import { FormField } from '@/components/common/form-field';
import { Input } from '@/components/ui/input';
import { GATE_NAME_MAX } from '@/data/contracts';
import { useI18n } from '@/i18n';

/** Qurilma nomi (qo'shish va nomini o'zgartirish oynalarida bir xil). */
export function GateNameField({ id, registration, error }: { id: string; registration: UseFormRegisterReturn<'name'>; error?: FieldError }) {
  const { t } = useI18n();
  return (
    <FormField label={t('gates.form.name')} htmlFor={id} error={error} hint={t('gates.form.nameHint')}>
      <Input id={id} placeholder={t('gates.form.namePlaceholder')} maxLength={GATE_NAME_MAX} autoComplete="off" {...registration} />
    </FormField>
  );
}
