'use client';

import { Copy, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
import QRCode from 'react-qr-code';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ServiceError } from '@/data/contracts';
import { disableTotp, enableTotp, setupTotp, type TotpSetup } from '@/data/http/security';
import { currentMe, reloadMe, subscribeMe } from '@/data/http/session';
import { useCopy } from '@/features/parents/hooks';
import { useI18n } from '@/i18n';
import { errorKey } from '@/lib/errors';
import { CollapsibleCard } from './collapsible-card';

const QR_SIZE = 168;
const CODE_LENGTH = 6;

/** Backend forma xatosi `"<maydon>: errors.…"` — qaysi maydonga tegishli. */
const isFieldError = (error: unknown, field: string) =>
  error instanceof ServiceError && error.code === 'VALIDATION' && error.message.startsWith(`${field}:`);

/** Kalitni o'qish oson bo'lsin: 4 tadan guruh. */
const groupSecret = (secret: string) => secret.match(/.{1,4}/g)?.join(' ') ?? secret;

/** Profil: 2FA (TOTP) holati, yoqish (QR + kod) va o'chirish (parol bilan). */
export function TwoFactorSection() {
  const { t } = useI18n();
  const me = useSyncExternalStore(subscribeMe, currentMe, () => null);
  // Panel 2FA vaqtincha o'chiq (server `totpAvailable: false`) — kirishda kod so'ralmaydi, bo'lim chalg'itmasin.
  if (!me || me.totpAvailable === false) return null;
  const enabled = me.totpEnabled;
  return (
    <CollapsibleCard
      title={t('profile.security.twoFactor.title')}
      badge={<Badge variant={enabled ? 'success' : 'warning'}>{t(enabled ? 'profile.security.twoFactor.on' : 'profile.security.twoFactor.off')}</Badge>}
    >
      {(close) =>
        enabled ? (
          <DisableForm onDone={close} />
        ) : (
          <EnableFlow onDone={close} lead={me.permissions.includes('staff.appAccess')} />
        )
      }
    </CollapsibleCard>
  );
}

export function EnableFlow({ onDone, lead }: { onDone: () => void; lead: boolean }) {
  const { t } = useI18n();
  const copy = useCopy();
  const [setup, setSetup] = useState<TotpSetup | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try {
      setSetup(await setupTotp());
    } catch (err) {
      // Boshqa oynada yoqilgan bo'lsa — holat yangilanadi.
      if (err instanceof ServiceError && err.code === 'CONFLICT') await reloadMe().catch(() => undefined);
      else toast.error(t(errorKey(err)));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (code.length !== CODE_LENGTH) {
      setError(t('profile.security.twoFactor.invalidCode'));
      return;
    }
    setBusy(true);
    try {
      await enableTotp(code);
      toast.success(t('profile.security.twoFactor.enabled'));
      onDone();
    } catch (err) {
      if (isFieldError(err, 'code')) setError(t('profile.security.twoFactor.invalidCode'));
      else toast.error(t(errorKey(err)));
    } finally {
      setBusy(false);
    }
  };

  if (!setup) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{t('profile.security.twoFactor.why')}</p>
        {lead && <p className="text-sm font-medium">{t('profile.security.twoFactor.whyLead')}</p>}
        <Button type="button" onClick={() => void start()} disabled={busy}>
          <ShieldCheck className="h-4 w-4" />
          {t('profile.security.twoFactor.start')}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4">
      <p className="text-sm">{t('profile.security.twoFactor.step1')}</p>
      <div className="mx-auto w-fit rounded-xl bg-white p-3">
        <QRCode value={setup.otpauthUrl} size={QR_SIZE} level="M" aria-label={t('profile.security.twoFactor.step1')} />
      </div>
      <div className="space-y-1.5">
        <p className="text-xs text-muted-foreground">{t('profile.security.twoFactor.manual')}</p>
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 break-all rounded-lg bg-muted px-2 py-1.5 font-mono text-xs">{groupSecret(setup.secret)}</code>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => void copy(setup.secret, 'profile.security.twoFactor.copied')}
            aria-label={t('profile.security.twoFactor.copy')}
            title={t('profile.security.twoFactor.copy')}
          >
            <Copy className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="totp-enable-code">{t('profile.security.twoFactor.step2')}</Label>
        <div className="relative">
          <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="totp-enable-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={CODE_LENGTH}
            className="pl-9 font-mono tracking-[0.3em]"
            value={code}
            aria-label={t('profile.security.twoFactor.code')}
            aria-invalid={Boolean(error)}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH));
              setError(null);
            }}
          />
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone} disabled={busy}>
          {t('profile.security.twoFactor.cancel')}
        </Button>
        <Button type="submit" disabled={busy}>
          {t('profile.security.twoFactor.enable')}
        </Button>
      </div>
    </form>
  );
}

function DisableForm({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError(t('profile.security.twoFactor.wrongPassword'));
      return;
    }
    setBusy(true);
    try {
      await disableTotp(password);
      toast.success(t('profile.security.twoFactor.disabled'));
      onDone();
    } catch (err) {
      if (isFieldError(err, 'password')) setError(t('profile.security.twoFactor.wrongPassword'));
      else toast.error(t(errorKey(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4">
      <p className="text-sm text-muted-foreground">{t('profile.security.twoFactor.disableHint')}</p>
      <div className="space-y-1.5">
        <Label htmlFor="totp-disable-password">{t('profile.security.twoFactor.password')}</Label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="totp-disable-password"
            type="password"
            autoComplete="current-password"
            className="pl-9"
            value={password}
            aria-invalid={Boolean(error)}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
          />
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
      <div className="flex justify-end">
        <Button type="submit" variant="destructive" disabled={busy}>
          {t('profile.security.twoFactor.disable')}
        </Button>
      </div>
    </form>
  );
}
