'use client';

import { Copy, Download, ExternalLink, FileImage, Info } from 'lucide-react';
import { useRef, useState } from 'react';
import QRCode from 'react-qr-code';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { SchoolPublicPageView } from '@/data/contracts';
import { isHttpMode } from '@/data/source';
import { useCopy } from '@/features/parents/hooks';
import { useI18n } from '@/i18n';
import { downloadBlob, printableQrSvg, svgBlob, svgToPngBlob } from '@/lib/qr-export';
import { cn } from '@/lib/utils';
import { TILE } from '../styles';

const QR_SIZE = 176;

/** Kartaga bosiladigan QR: ko'rish, havola va bosmaxona fayllari (SVG/PNG). */
export function CardQrPanel({ view }: { view: SchoolPublicPageView }) {
  const { t } = useI18n();
  const copy = useCopy();
  const qrBox = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<'svg' | 'png' | null>(null);
  const fileBase = `parvoz-karta-qr-${view.publicId}`;

  async function download(kind: 'svg' | 'png') {
    const svg = qrBox.current?.querySelector('svg');
    if (!svg) return;
    setBusy(kind);
    try {
      const markup = printableQrSvg(new XMLSerializer().serializeToString(svg));
      const blob = kind === 'svg' ? svgBlob(markup) : await svgToPngBlob(markup);
      downloadBlob(blob, `${fileBase}.${kind}`);
    } catch {
      toast.error(t('settings.publicPage.downloadFailed'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={cn('relative space-y-4 overflow-hidden p-4', TILE)}>
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_60%_at_50%_0%,hsl(var(--primary)/0.14),transparent_70%)]" />
      <p className="relative text-2xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{t('settings.publicPage.qrTitle')}</p>
      <div className="relative flex justify-center">
        <div ref={qrBox} className="rounded-2xl bg-white p-4 shadow-glass ring-1 ring-inset ring-border/60" data-testid="card-qr">
          <QRCode value={view.url} size={QR_SIZE} level="M" aria-label={view.url} />
        </div>
      </div>
      <p className="relative text-center font-mono text-sm font-semibold tracking-[0.18em]">{view.publicId}</p>
      <div className="relative flex gap-2">
        <Input value={view.url} readOnly onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" aria-label={t('settings.publicPage.qrTitle')} />
        <Button variant="outline" size="icon" onClick={() => void copy(view.url, 'settings.publicPage.copied')} aria-label={t('settings.publicPage.copy')} title={t('settings.publicPage.copy')}>
          <Copy />
        </Button>
        <Button asChild variant="outline" size="icon" title={t('settings.publicPage.open')}>
          <a href={view.url} target="_blank" rel="noopener noreferrer" aria-label={t('settings.publicPage.open')}>
            <ExternalLink />
          </a>
        </Button>
      </div>
      <div className="relative grid gap-2">
        <Button onClick={() => void download('svg')} loading={busy === 'svg'} disabled={busy !== null}>
          <Download />
          {t('settings.publicPage.downloadSvg')}
        </Button>
        <Button variant="outline" onClick={() => void download('png')} loading={busy === 'png'} disabled={busy !== null}>
          <FileImage />
          {t('settings.publicPage.downloadPng')}
        </Button>
      </div>
      <p className="relative flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
        <span>
          {t('settings.publicPage.qrHint')} {t('settings.publicPage.printTip')}
          {!isHttpMode && <> {t('settings.publicPage.demoHint')}</>}
        </span>
      </p>
    </div>
  );
}
