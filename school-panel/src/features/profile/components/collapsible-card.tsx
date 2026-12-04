'use client';

import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

/** Profil oynasidagi yig'iladigan bo'lim (parol, 2FA, «Qurilmalarim»). `children` — yopish funksiyasini oladi. */
export function CollapsibleCard({
  title,
  badge,
  children,
}: {
  title: string;
  badge?: ReactNode;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="rounded-2xl border p-3">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 text-left text-sm font-medium"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          {title}
          {badge}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id={panelId} className="mt-4">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
