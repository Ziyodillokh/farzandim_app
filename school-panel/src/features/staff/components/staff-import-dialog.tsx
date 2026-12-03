'use client';

import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, FileUp } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { api } from '@/data/api';
import { STAFF_IMPORT_MAX_ROWS, type StaffImportResult } from '@/data/schemas/staff-import';
import { useClasses } from '@/features/classes/hooks';
import { type TKey, useI18n } from '@/i18n';
import { errorKey } from '@/lib/errors';
import { XlsxReadError } from '@/lib/xlsx-read';
import { downloadStaffTemplate, mapStaffSheet, readStaffFile, type StaffSheet } from '../import-file';
import { STAFF_TEMPLATE_TEXT } from '../import-template-text';

type Loaded = StaffSheet & { fileName: string; check: StaffImportResult };

/** Fayl xatosi → tarjima kaliti (o'qish, format, hajm). */
function fileErrorKey(error: unknown): TKey {
  if (error instanceof XlsxReadError) return `staff.import.errors.${error.code}` as TKey;
  return errorKey(error);
}

export function StaffImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const classes = useClasses({});
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'checking' | 'running' | null>(null);

  const reset = () => {
    setLoaded(null);
    setError(null);
  };

  const close = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    reset();
    setBusy('checking');
    try {
      const sheet = mapStaffSheet(await readStaffFile(file));
      if (sheet.rows.length === 0) return setError(t('staff.import.errors.empty'));
      if (sheet.rows.length > STAFF_IMPORT_MAX_ROWS) return setError(t('staff.import.errors.tooMany', { max: STAFF_IMPORT_MAX_ROWS }));
      const check = await api.staff.importRows(sheet.rows, { dryRun: true });
      setLoaded({ ...sheet, fileName: file.name, check });
    } catch (e) {
      setError(t(fileErrorKey(e)));
    } finally {
      setBusy(null);
    }
  };

  const run = async () => {
    if (!loaded) return;
    setBusy('running');
    try {
      const result = await api.staff.importRows(loaded.rows);
      toast.success(t('staff.import.done', { count: result.created }));
      void queryClient.invalidateQueries();
      close(false);
    } catch (e) {
      toast.error(t(errorKey(e)));
    } finally {
      setBusy(null);
    }
  };

  const fileRow = (row: number) => loaded?.sourceRows[row - 1] ?? row;
  const ready = loaded?.check.ready ?? [];
  const skipped = loaded?.check.skipped ?? [];

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('staff.import.title')}</DialogTitle>
          <DialogDescription>{t('staff.import.hint')}</DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-3 rounded-xl border bg-muted/40 p-3">
          <FileSpreadsheet className="h-8 w-8 shrink-0 text-emerald-600" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{t('staff.import.templateTitle')}</p>
            <p className="text-xs text-muted-foreground">{t('staff.import.templateHint')}</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => downloadStaffTemplate(STAFF_TEMPLATE_TEXT[locale], classes.data ?? [])}
          >
            <Download />
            {t('staff.import.template')}
          </Button>
        </div>

        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors hover:border-primary/50 hover:bg-primary/5">
          <FileUp className="h-8 w-8 text-primary" />
          <span className="text-sm font-medium">
            {busy === 'checking' ? t('staff.import.reading') : (loaded?.fileName ?? t('staff.import.choose'))}
          </span>
          <input
            type="file"
            accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            disabled={busy !== null}
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>

        {error && <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

        {loaded && (
          <div className="space-y-3">
            {ready.length > 0 ? (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  {t('staff.import.ready', { count: ready.length })}
                </p>
                <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm">
                  {ready.map((r) => (
                    <li key={r.row} className="flex gap-2">
                      <span className="truncate font-medium">{r.fullName}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {t(`enums.role.${r.role}` as TKey)}
                        {r.classNames.length > 0 && ` · ${r.classNames.join(', ')}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="rounded-lg bg-muted p-3 text-sm">{t('staff.import.none')}</p>
            )}
            {skipped.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  {t('staff.import.skipped', { count: skipped.length })}
                </p>
                <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm">
                  {skipped.map((s) => (
                    <li key={s.row} className="flex gap-2">
                      <span className="shrink-0 tabular-nums text-muted-foreground">{t('staff.import.row', { row: fileRow(s.row) })}</span>
                      <span>{t(`staff.import.reasons.${s.reason}` as TKey, { value: s.value ?? '' })}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>
            {t('common.cancel')}
          </Button>
          <Button disabled={ready.length === 0 || busy === 'checking'} loading={busy === 'running'} onClick={run}>
            {t('staff.import.run', { count: ready.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
