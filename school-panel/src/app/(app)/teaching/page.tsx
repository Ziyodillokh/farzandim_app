'use client';

import { Plus, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';

import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DataTable } from '@/components/common/data-table';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { FilterSelect, Toolbar } from '@/components/common/toolbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import type { TeachingAssignment, TeachingFilter } from '@/data/contracts';
import { clockToday } from '@/data/mock/clock';
import { useClassOptions } from '@/features/students/hooks';
import { useEndTeaching, useTeachingAssignments, useTeachingStaffOptions } from '@/features/teaching/hooks';
import { isTeachingClosed, teachingRowState } from '@/features/teaching/subjects';
import { TeachingEditDialog } from '@/features/teaching/components/teaching-edit-dialog';
import { TeachingFormDialog } from '@/features/teaching/components/teaching-form-dialog';
import { useTeachingColumns } from '@/features/teaching/components/use-teaching-columns';
import { useI18n } from '@/i18n';

/** «Dars yuklamasi» (TZ P14): kim qaysi sinfda qaysi fandan dars beradi — fan o'qituvchisi huquqlarining yagona manbai. */
export default function TeachingPage() {
  const { t } = useI18n();
  const [classId, setClassId] = useState<string | undefined>();
  const [staffId, setStaffId] = useState<string | undefined>();
  const [showEnded, setShowEnded] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<TeachingAssignment | null>(null);
  const [ending, setEnding] = useState<TeachingAssignment | null>(null);

  const filter = useMemo<TeachingFilter>(() => ({ classId, staffId, status: showEnded ? 'all' : 'active' }), [classId, staffId, showEnded]);
  const rows = useTeachingAssignments(filter);
  const classes = useClassOptions();
  const teachers = useTeachingStaffOptions();
  const end = useEndTeaching();
  const today = clockToday();

  const actions = useMemo(() => ({ today, onEdit: setEditing, onEnd: setEnding }), [today]);
  const columns = useTeachingColumns(actions);
  const unassigned = (rows.data ?? []).filter((r) => r.subject === null && !isTeachingClosed(teachingRowState(r, today))).length;
  const filtered = Boolean(classId || staffId);

  const addButton = (
    <Button onClick={() => setCreateOpen(true)}>
      <Plus />
      {t('teaching.add')}
    </Button>
  );

  return (
    <>
      <PageHeader title={t('teaching.title')} subtitle={t('teaching.subtitle')} actions={addButton} />

      {unassigned > 0 && (
        <p role="status" className="mb-4 flex items-start gap-2.5 rounded-xl bg-warning/10 px-4 py-3 text-sm text-warning ring-1 ring-inset ring-warning/20">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {t('teaching.unassigned', { count: unassigned })}
        </p>
      )}

      <Toolbar>
        <FilterSelect
          value={classId}
          onChange={setClassId}
          options={(classes.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
          allLabel={t('teaching.filters.allClasses')}
          ariaLabel={t('teaching.filters.class')}
          className="sm:w-44"
        />
        <FilterSelect
          value={staffId}
          onChange={setStaffId}
          options={(teachers.data ?? []).map((s) => ({ value: s.id, label: s.fullName }))}
          allLabel={t('teaching.filters.allTeachers')}
          ariaLabel={t('teaching.filters.teacher')}
          className="sm:w-72"
        />
        <label className="flex h-10 cursor-pointer items-center gap-2.5 rounded-xl border border-border/70 bg-white/70 px-3 text-sm shadow-soft transition-colors hover:border-primary/40 dark:bg-white/[0.04]">
          <Switch checked={showEnded} onCheckedChange={setShowEnded} aria-label={t('teaching.filters.showEnded')} />
          {t('teaching.filters.showEnded')}
        </label>
      </Toolbar>

      {(classes.isError || teachers.isError) && (
        <p role="alert" className="mb-4 flex items-center gap-2.5 rounded-xl bg-destructive/10 px-4 py-2.5 text-sm text-destructive ring-1 ring-inset ring-destructive/20">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">{t('teaching.filters.loadError')}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (classes.isError) void classes.refetch();
              if (teachers.isError) void teachers.refetch();
            }}
          >
            {t('common.retry')}
          </Button>
        </p>
      )}

      {rows.isError ? (
        <Card>
          <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />
        </Card>
      ) : (
        <DataTable
          columns={columns}
          rows={rows.data}
          rowKey={(r) => r.id}
          loading={rows.isLoading}
          emptyTitle={filtered ? t('teaching.empty.filtered') : t('teaching.empty.title')}
          emptyDescription={filtered ? t('teaching.empty.filteredText') : t('teaching.empty.text')}
          emptyAction={filtered ? undefined : addButton}
        />
      )}

      <TeachingFormDialog open={createOpen} onOpenChange={setCreateOpen} />
      <TeachingEditDialog target={editing} onOpenChange={(open) => !open && setEditing(null)} />
      <ConfirmDialog
        open={Boolean(ending)}
        onOpenChange={(open) => !open && setEnding(null)}
        title={t('teaching.end.title')}
        description={
          ending
            ? t('teaching.end.text', {
                name: ending.staffName,
                class: ending.className,
                subject: ending.subjectName ?? (ending.subject ? t(`enums.schoolSubject.${ending.subject}`) : t('teaching.noSubject')),
              })
            : undefined
        }
        confirmLabel={t('teaching.end.confirm')}
        destructive
        loading={end.isPending}
        onConfirm={() => {
          if (!ending) return;
          end.mutate(ending.id, { onSuccess: () => setEnding(null) });
        }}
      />
    </>
  );
}
