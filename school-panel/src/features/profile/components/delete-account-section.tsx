'use client';

import { Lock, UserMinus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ServiceError } from '@/data/contracts';
import { requestAccountDeletion } from '@/data/http/security';
import { currentMe, httpSignOut, subscribeMe } from '@/data/http/session';
import { useI18n } from '@/i18n';
import { errorKey } from '@/lib/errors';
import { CollapsibleCard } from './collapsible-card';

/**
 * Direktor (xodimlarni boshqaradi) va psixolog (bolaning maxfiy ishi) hisoblari — faqat Parvoz operatori orqali; server
 * ham 409 qaytaradi (`StaffDeletionService`). Ruxsatlar `/auth/me` dan — rol matritsasi bilan bir xil.
 */
const OPERATOR_MANAGED = ['staff.manage', 'care.individual', 'assessments.manage'];

/** Profil: hisobni o'chirish so'rovi (TZ U08). Yuborilgach panel ham, «Parvoz Ustoz» ham darhol chiqadi. */
export function DeleteAccountSection() {
  const { t } = useI18n();
  const me = useSyncExternalStore(subscribeMe, currentMe, () => null);
  if (!me) return null;
  const operatorOnly = me.permissions.some((p) => OPERATOR_MANAGED.includes(p));
  return (
    <CollapsibleCard title={t('profile.security.deletion.title')}>
      {() =>
        operatorOnly ? (
          <p className="text-sm text-muted-foreground">{t('profile.security.deletion.operatorOnly')}</p>
        ) : (
          <DeletionForm />
        )
      }
    </CollapsibleCard>
  );
}

/** Backend forma xatosi `"password: errors.…"` — noto'g'ri joriy parol. */
const isPasswordError = (error: unknown) =>
  error instanceof ServiceError && error.code === 'VALIDATION' && error.message.startsWith('password:');

function DeletionForm() {
  const { t } = useI18n();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) {
      setPasswordError(t('profile.security.deletion.wrongPassword'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await requestAccountDeletion(password);
      toast.success(t('profile.security.deletion.sent'));
      // Sessiyalar serverda yopildi — panel ham chiqadi.
      await httpSignOut();
      router.replace('/login');
    } catch (err) {
      if (isPasswordError(err)) setPasswordError(t('profile.security.deletion.wrongPassword'));
      else if (err instanceof ServiceError && err.code === 'CONFLICT') setError(t('profile.security.deletion.operatorOnly'));
      else setError(t(errorKey(err)));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3">
      <p className="text-sm text-muted-foreground">{t('profile.security.deletion.what')}</p>
      <p className="text-sm text-muted-foreground">{t('profile.security.deletion.grace')}</p>
      <div className="space-y-1.5">
        <Label htmlFor="account-deletion-password">{t('profile.security.deletion.password')}</Label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="account-deletion-password"
            type="password"
            autoComplete="current-password"
            className="pl-9"
            value={password}
            disabled={busy}
            aria-invalid={Boolean(passwordError)}
            onChange={(e) => {
              setPassword(e.target.value);
              setPasswordError(null);
            }}
          />
        </div>
        {passwordError && <p className="text-xs text-destructive">{passwordError}</p>}
      </div>
      <div className="flex items-start gap-2">
        <Checkbox
          id="account-deletion-confirm"
          checked={confirmed}
          onCheckedChange={(v) => setConfirmed(v === true)}
          disabled={busy}
          className="mt-0.5"
        />
        <Label htmlFor="account-deletion-confirm" className="text-sm font-normal leading-snug">
          {t('profile.security.deletion.confirm')}
        </Label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" variant="destructive" disabled={!confirmed || busy}>
        <UserMinus className="h-4 w-4" aria-hidden />
        {t('profile.security.deletion.submit')}
      </Button>
    </form>
  );
}
