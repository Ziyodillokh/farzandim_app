'use client';

import { CalendarDays, Eye, TriangleAlert, UserRoundX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { ROLES } from '@/auth/permissions';
import { useCan, useSession } from '@/auth/use-session';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ServiceError } from '@/data/contracts';
import { useTeachingAssignments, useTeachingStaffOptions } from '@/features/teaching/hooks';
import { useI18n } from '@/i18n';
import { errorKey } from '@/lib/errors';
import { useUnsavedChangesGuard } from '@/lib/unsaved-changes';
import { useSaveTimetable, useTimetable, useTimetableClasses } from '../hooks';
import {
  type CellErrorKind,
  cellKey,
  filledCount,
  type Grid,
  lessonPeriods,
  mapSaveError,
  orphanLessons,
  type SaveErrorMap,
  setCell,
  toLessons,
  validateGrid,
} from '../lib/grid';
import { type TeacherCell, teacherCells, unresolvedCount } from '../lib/lesson-teachers';
import { useTimetableDraft } from '../use-timetable-draft';
import { CellEditorDialog, type CellTarget, type CellTeachers } from './cell-editor-dialog';
import { CopyClassDialog } from './copy-class-dialog';
import { CopyDayDialog } from './copy-day-dialog';
import { SubstitutionsSection } from './substitutions-section';
import { TimetableGrid } from './timetable-grid';
import { TimetableToolbar } from './timetable-toolbar';

const NO_ERRORS: Readonly<Record<string, CellErrorKind>> = {};
const NO_TEACHERS: Readonly<Record<string, TeacherCell>> = {};

/**
 * Sinf dars jadvali: ko'rish (`classes.view`), tahrirlash (`timetable.manage`), dars o'rinbosarlari (`timetable.manage` shu sinf
 * uchun: rahbariyat — har sinf, sinf rahbari — faqat o'z sinfi). Katakda fan va o'qituvchi tanlanadi; `teaching.manage` egasi
 * saqlasa, dars yuklamasi jadvaldan o'zi tuziladi (sinf rahbari — faqat shu sinfda dars beradiganlardan tanlaydi).
 */
export function TimetablePage() {
  const { t } = useI18n();
  const can = useCan();
  const session = useSession();
  const canManage = can('timetable.manage');
  const canAssign = can('teaching.manage');
  const classes = useTimetableClasses();
  const [pickedClass, setPickedClass] = useState<string | null>(null);
  const classId = pickedClass ?? classes.data?.[0]?.id ?? null;
  const timetable = useTimetable(classId);
  const draft = useTimetableDraft(classId, timetable.data);
  const save = useSaveTimetable(classId);
  // O'qituvchi tanlovi: maktabning o'qituvchilari va ochiq yuklamalari (faqat `teaching.manage` — sinf rahbariga sinf o'qituvchilari).
  const staffOptions = useTeachingStaffOptions(canAssign);
  const assignments = useTeachingAssignments({ status: 'active' }, canAssign);
  const guard = useUnsavedChangesGuard(draft.isDirty);

  const [editing, setEditing] = useState<CellTarget | null>(null);
  const [copying, setCopying] = useState(false);
  const [copyingClass, setCopyingClass] = useState(false);
  const [pendingClass, setPendingClass] = useState<string | null>(null);
  const [saveErrors, setSaveErrors] = useState<SaveErrorMap | null>(null);

  const periods = useMemo(() => lessonPeriods(timetable.data?.shift.periods ?? []), [timetable.data]);
  const periodNos = useMemo(() => periods.map((p) => p.no), [periods]);
  const orphans = useMemo(() => (timetable.data ? orphanLessons(timetable.data.lessons, timetable.data.shift.periods).length : 0), [timetable.data]);
  const selectedClass = classes.data?.find((c) => c.id === classId);
  const className = selectedClass?.name ?? '';
  const otherClasses = useMemo(() => (classes.data ?? []).filter((c) => c.id !== classId), [classes.data, classId]);
  const canSubstitute = Boolean(
    canManage && session && selectedClass && (ROLES[session.role].scope === 'SCHOOL' || selectedClass.homeroomStaffId === session.staffId),
  );
  const teacherMap = useMemo(() => (timetable.data ? teacherCells(timetable.data.lessons, draft.draft) : NO_TEACHERS), [timetable.data, draft.draft]);
  const unresolved = useMemo(() => (timetable.data ? unresolvedCount(timetable.data.lessons, timetable.data.shift.periods) : 0), [timetable.data]);
  const classTeachers = useMemo(() => timetable.data?.teachers ?? [], [timetable.data]);
  const cellTeachers = useMemo<CellTeachers | null>(
    () =>
      editing
        ? {
            resolved: teacherMap[cellKey(editing.weekday, editing.period.no)],
            classTeachers,
            staff: canAssign ? staffOptions.data : undefined,
            assignments: canAssign ? assignments.data : undefined,
            draft: draft.draft,
          }
        : null,
    [editing, teacherMap, classTeachers, canAssign, staffOptions.data, assignments.data, draft.draft],
  );

  const switchClass = (id: string) => {
    setPickedClass(id);
    setSaveErrors(null);
    setPendingClass(null);
  };
  const requestClass = (id: string) => {
    if (id === classId) return;
    if (draft.isDirty) setPendingClass(id);
    else switchClass(id);
  };

  const changeGrid = (updater: (grid: Grid) => Grid) => {
    draft.update(updater);
    setSaveErrors(null);
  };

  const onApplyCell = (target: CellTarget, next: Parameters<typeof setCell>[3]) => {
    changeGrid((grid) => setCell(grid, target.weekday, target.period.no, next));
    setEditing(null);
  };

  const onSave = async () => {
    if (!timetable.data) return;
    const invalid = validateGrid(draft.draft, periods);
    if (Object.keys(invalid).length > 0) {
      setSaveErrors({ cells: invalid, hasUnmapped: false });
      toast.error(t('timetable.invalidCells'));
      return;
    }
    const lessons = toLessons(draft.draft, timetable.data.shift.periods);
    try {
      const saved = await save.mutateAsync(lessons);
      setSaveErrors(null);
      const sync = saved.teachingSync;
      toast.success(t('timetable.saved'), {
        description: sync && sync.created + sync.ended > 0 ? t('timetable.loadSynced', { created: sync.created, ended: sync.ended }) : undefined,
      });
    } catch (error) {
      if (error instanceof ServiceError && error.code === 'VALIDATION') {
        setSaveErrors(mapSaveError(error.message, lessons));
        toast.error(t('timetable.saveFailed'));
      } else {
        toast.error(t(errorKey(error)));
      }
    }
  };

  const header = (
    <PageHeader
      title={t('timetable.title')}
      subtitle={t('timetable.subtitle')}
      badge={
        !canManage && (
          <Badge variant="info" className="gap-1">
            <Eye className="h-3 w-3" aria-hidden />
            {t('timetable.readOnly')}
          </Badge>
        )
      }
    />
  );

  if (classes.isError) return <>{header}<ErrorState error={classes.error} onRetry={() => void classes.refetch()} /></>;
  if (classes.isSuccess && classes.data.length === 0) {
    return <>{header}<Card><EmptyState icon={<CalendarDays />} title={t('timetable.noClasses')} /></Card></>;
  }

  const fieldErrors = saveErrors?.cells ?? NO_ERRORS;
  const editingValue = editing ? draft.draft[cellKey(editing.weekday, editing.period.no)] : undefined;
  const ready = Boolean(timetable.data) && draft.isReady;

  return (
    <>
      {header}
      <Card className="space-y-5 p-5">
        <TimetableToolbar
          classes={classes.data ?? []}
          classId={classId ?? ''}
          onClassChange={requestClass}
          shiftName={timetable.data?.shift.name ?? null}
          lessonCount={filledCount(draft.draft)}
          canManage={canManage}
          isDirty={draft.isDirty}
          isSaving={save.isPending}
          onCopy={() => setCopying(true)}
          onCopyClass={otherClasses.length > 0 && ready ? () => setCopyingClass(true) : undefined}
          onDiscard={() => {
            draft.discard();
            setSaveErrors(null);
          }}
          onSave={() => void onSave()}
        />

        {!canManage && <p className="text-sm text-muted-foreground">{t('timetable.readOnlyHint')}</p>}
        {saveErrors?.hasUnmapped && (
          <p role="alert" className="flex items-center gap-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
            {t(Object.keys(saveErrors.cells).length > 0 ? 'timetable.saveFailed' : 'timetable.saveFailedGeneral')}
          </p>
        )}
        {canAssign && unresolved > 0 && (
          <p role="status" className="flex items-center gap-2 rounded-xl bg-warning/10 px-3 py-2 text-sm text-warning">
            <UserRoundX className="h-4 w-4 shrink-0" aria-hidden />
            {t(classTeachers.length === 0 ? 'timetable.unresolvedNoTeachers' : 'timetable.unresolved', { count: unresolved })}
          </p>
        )}
        {orphans > 0 && (
          <p role="status" className="flex items-center gap-2 rounded-xl bg-warning/10 px-3 py-2 text-sm text-warning">
            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
            {t('timetable.orphan', { count: orphans })}
          </p>
        )}

        {timetable.isError ? (
          <ErrorState error={timetable.error} onRetry={() => void timetable.refetch()} />
        ) : !ready ? (
          <Skeleton className="h-[26rem] rounded-2xl" />
        ) : periods.length === 0 ? (
          <EmptyState icon={<CalendarDays />} title={t('timetable.noPeriods')} />
        ) : (
          <TimetableGrid periods={periods} grid={draft.draft} teachers={teacherMap} errors={fieldErrors} readOnly={!canManage} className={className} onEdit={(weekday, period) => setEditing({ weekday, period })} />
        )}
      </Card>

      {canSubstitute && classId && timetable.data && (
        <SubstitutionsSection key={classId} classId={classId} className={className} lessons={timetable.data.lessons} />
      )}

      {editing && (
        <CellEditorDialog
          key={cellKey(editing.weekday, editing.period.no)}
          target={editing}
          value={editingValue}
          teachers={cellTeachers ?? { resolved: undefined, classTeachers, draft: draft.draft }}
          canAssign={canAssign}
          onApply={(next) => onApplyCell(editing, next)}
          onClose={() => setEditing(null)}
        />
      )}
      {copying && (
        <CopyDayDialog
          grid={draft.draft}
          periodNos={periodNos}
          onClose={() => setCopying(false)}
          onApply={(next) => {
            changeGrid(() => next);
            setCopying(false);
          }}
        />
      )}
      {copyingClass && timetable.data && (
        <CopyClassDialog
          classes={otherClasses}
          targetName={className}
          targetPeriods={timetable.data.shift.periods}
          targetTeachers={classTeachers}
          currentCount={filledCount(draft.draft)}
          canAssign={canAssign}
          onClose={() => setCopyingClass(false)}
          onApply={(next, sourceName) => {
            changeGrid(() => next);
            setCopyingClass(false);
            toast.success(t('timetable.copyClass.done', { source: sourceName }));
          }}
        />
      )}
      <ConfirmDialog
        open={pendingClass !== null || guard.pendingRoute !== null}
        onOpenChange={(open) => {
          if (open) return;
          setPendingClass(null);
          guard.stay();
        }}
        title={t('timetable.leave.title')}
        description={t('timetable.leave.description')}
        confirmLabel={t('timetable.leave.confirm')}
        destructive
        onConfirm={() => {
          if (pendingClass) switchClass(pendingClass);
          else guard.proceed();
        }}
      />
    </>
  );
}
