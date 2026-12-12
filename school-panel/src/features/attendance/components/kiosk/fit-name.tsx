'use client';

import { useLayoutEffect, useRef } from 'react';

import { cn } from '@/lib/utils';

/** Ism ko'pi bilan shuncha qatorda (qoida: katta shriftda ko'pi bilan ikki qator, so'z bo'linmaydi). */
export const NAME_MAX_LINES = 2;
/** Shrift shundan kichraymaydi (px) — ism navbatchi turgan joydan o'qilsin. */
export const NAME_MIN_FONT_PX = 20;
const STEP_PX = 2;

/** Eng katta mos shrift: `base` dan boshlab `fits` rost bo'lguncha kichraytiradi, `min` dan pastga tushmaydi. */
export function fitFontSize(base: number, min: number, fits: (size: number) => boolean): number {
  let size = base;
  while (size > min && !fits(size)) size = Math.max(min, size - STEP_PX);
  return size;
}

/**
 * Matn necha qatorda: har qator bo'lagining yuqori chegarasi bo'yicha (`scrollHeight` emas — `line-height: 1` da
 * harf dumlari qatordan chiqib, ikki qatorni «uch» deb ko'rsatadi).
 */
export function lineCount(el: HTMLElement): number {
  const range = document.createRange();
  range.selectNodeContents(el);
  const tops = new Set<number>();
  for (const rect of range.getClientRects()) if (rect.width > 0) tops.add(Math.round(rect.top));
  return tops.size;
}

/**
 * Navbatchi ekranidagi katta ism: so'z o'rtasidan bo'linmaydi va ko'pi bilan ikki qatorda turadi; sig'masa
 * shrift kichrayadi («Madaminjonov Muxammadtemur» kartochka chetidan chiqib ketmaydi). Boshlang'ich o'lcham — CSS'dan.
 */
export function FitName({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const fit = () => {
      el.style.fontSize = '';
      const base = Number.parseFloat(getComputedStyle(el).fontSize);
      const size = fitFontSize(base, NAME_MIN_FONT_PX, (px) => {
        el.style.fontSize = `${px}px`;
        return el.scrollWidth <= el.clientWidth + 1 && lineCount(el) <= NAME_MAX_LINES;
      });
      el.style.fontSize = `${size}px`;
    };
    fit();
    // Shrift kech yuklansa yoki oyna o'lchami o'zgarsa — qayta o'lchanadi.
    void document.fonts?.ready.then(fit);
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [text]);

  return (
    <p ref={ref} className={cn('w-full [hyphens:none] [overflow-wrap:normal] [word-break:normal]', className)}>
      {text}
    </p>
  );
}
