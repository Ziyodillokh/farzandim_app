'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { roleHas } from '@/auth/permissions';
import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api } from '@/data/api';
import type { AssignmentRow } from '@/data/mock/services/learning';
import { useI18n } from '@/i18n';
import { useTransferAssignments } from '../hooks';

type Author = { id: string; name: string; count: number };

/** Ro'yxatdagi topshiriqlar mualliflari (topshiriqlari soni bilan), ism bo'yicha. */
function authorsOf(rows: readonly AssignmentRow[]): Author[] {
  const byId = new Map<string, Author>();
  for (const row of rows) {
    const current = byId.get(row.byStaffId);
    byId.set(row.byStaffId, { id: row.byStaffId, name: row.byName, count: (current?.count ?? 0) + 1 });
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'uz'));
}

/** Ketayotgan xodimning topshiriqlarini boshqa o'qituvchiga o'tkazish (direktor / admin, TZ P03). */
export function AssignmentsTransferDialog({
  open,
  onOpenChange,
  assignments,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignments: readonly AssignmentRow[];
}) {
  const { t } = useI18n();
  const transfer = useTransferAssignments();
  const staff = useQuery({ queryKey: ['staff', 'options', 'all'], queryFn: () => api.staff.options(), enabled: open });
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const authors = useMemo(() => authorsOf(assignments), [assignments]);
  const targets = useMemo(() => (staff.data ?? []).filter((s) => s.id !== fromId && roleHas(s.role, 'learning.assign')), [staff.data, fromId]);

  const close = (next: boolean) => {
    if (!next) {
      setFromId('');
      setToId('');
    }
    onOpenChange(next);
  };
  const submit = () => transfer.mutate({ fromStaffId: fromId, toStaffId: toId }, { onSuccess: () => close(false) });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('learning.assignments.transfer.title')}</DialogTitle>
          <DialogDescription>{t('learning.assignments.transfer.description')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <FormField label={t('learning.assignments.transfer.from')} htmlFor="transfer-from">
            <Select
              value={fromId}
              onValueChange={(value) => {
                setFromId(value);
                if (value === toId) setToId('');
              }}
            >
              <SelectTrigger id="transfer-from">
                <SelectValue placeholder={t('learning.assignments.transfer.fromPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {authors.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name} · {t('learning.assignments.transfer.count', { count: a.count })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label={t('learning.assignments.transfer.to')} htmlFor="transfer-to">
            <Select value={toId} onValueChange={setToId} disabled={!fromId}>
              <SelectTrigger id="transfer-to">
                <SelectValue placeholder={t('learning.assignments.transfer.toPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {targets.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.fullName} · {t(`enums.role.${s.role}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => close(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="button" disabled={!fromId || !toId} loading={transfer.isPending} onClick={submit}>
            {t('learning.assignments.transfer.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
