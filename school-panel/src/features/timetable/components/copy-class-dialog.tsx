'use client';

import { TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { BellPeriod, TimetableTeacherOption } from '@/data/contracts';
import { useI18n } from '@/i18n';
import { errorKey } from '@/lib/errors';
import { useTimetable } from '../hooks';
import { copyClassGrid, type Grid } from '../lib/grid';

/**
 * Boshqa sinf jadvalini shu sinfga 1:1 ko'chirish (parallel sinflar: 9H1 → 9H2). Natija qoralamaga tushadi — saqlash sahifada;
 * `teaching.manage` egasi saqlasa, ko'chirilgan o'qituvchilar bo'yicha dars yuklamasi o'zi yangilanadi.
 */
export function CopyClassDialog({
  classes,
  targetName,
  targetPeriods,
  targetTeachers,
  currentCount,
  canAssign,
  onApply,
  onClose,
}: {
  /** Manba bo'la oladigan sinflar (joriy sinfsiz). */
  classes: readonly { id: string; name: string }[];
  targetName: string;
  targetPeriods: readonly BellPeriod[];
  /** Sinf rahbari uchun: faqat shu o'qituvchilar ko'chiriladi. */
  targetTeachers: readonly TimetableTeacherOption[];
  currentCount: number;
  canAssign: boolean;
  onApply: (grid: Grid, sourceName: string) => void;
  onClose: () => void;
}) {
  const { t, tc } = useI18n();
  const [sourceId, setSourceId] = useState<string | null>(null);
  const source = useTimetable(sourceId);
  const sourceName = classes.find((c) => c.id === sourceId)?.name ?? '';

  const result = useMemo(() => {
    if (!source.data) return null;
    const allowed = new Set(targetTeachers.map((x) => x.staffId));
    return copyClassGrid(source.data, targetPeriods, (staffId) => canAssign || allowed.has(staffId));
  }, [source.data, targetPeriods, targetTeachers, canAssign]);
  const count = result ? Object.keys(result.grid).length : 0;
  const vars = { source: sourceName, target: targetName };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('timetable.copyClass.title')}</DialogTitle>
          <DialogDescription>{t('timetable.copyClass.description', vars)}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="tt-copy-class">{t('timetable.copyClass.from')}</Label>
            <Select value={sourceId ?? ''} onValueChange={setSourceId}>
              <SelectTrigger id="tt-copy-class">
                <SelectValue placeholder={t('timetable.copyClass.fromPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {sourceId && (
            <div className="space-y-1.5 text-sm" aria-live="polite">
              {source.isError ? (
                <p className="font-medium text-destructive">{t(errorKey(source.error))}</p>
              ) : !result ? (
                <p className="text-muted-foreground">{t('timetable.copyClass.loading')}</p>
              ) : count === 0 ? (
                <p className="font-medium text-destructive">{t('timetable.copyClass.emptySource')}</p>
              ) : (
                <>
                  <p className="font-medium">{tc('timetable.copyClass.summary', count, vars)}</p>
                  {currentCount > 0 && <Warning>{tc('timetable.copyClass.replace', currentCount, vars)}</Warning>}
                  {result.skipped > 0 && <Warning>{tc('timetable.copyClass.skipped', result.skipped, vars)}</Warning>}
                  <p className="text-xs text-muted-foreground">{t(canAssign ? 'timetable.copyClass.teachersAssign' : 'timetable.copyClass.teachersClass', vars)}</p>
                </>
              )}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="button" disabled={!result || count === 0} onClick={() => result && onApply(result.grid, sourceName)}>
            {t('timetable.copyClass.apply')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 font-medium text-warning">
      <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
      {children}
    </p>
  );
}
