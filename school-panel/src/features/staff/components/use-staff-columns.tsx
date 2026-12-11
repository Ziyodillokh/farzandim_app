"use client";

import {
  KeyRound,
  Lock,
  LogOut,
  MoreHorizontal,
  Pencil,
  Power,
  PowerOff,
  QrCode,
  ShieldCheck,
  Smartphone,
  UserMinus,
  UserX,
} from "lucide-react";
import { useMemo } from "react";

import type { Column } from "@/components/common/data-table";
import { StaffAvatar } from "@/components/common/staff-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { StaffRow } from "@/data/mock/services/staff";
import { isHttpMode } from "@/data/source";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { accountMenu, appCodeMenu } from "../account";
import { RoleBadge } from "./role-badge";

const MAX_CLASS_BADGES = 3;

export type StaffActions = {
  canManage: boolean;
  /** «Parvoz Ustoz»ga ulash / chiqarish (`staff.appAccess` — direktor, admin; faqat haqiqiy rejim). */
  canAppAccess: boolean;
  selfId: string | null;
  onEdit: (row: StaffRow) => void;
  onToggleActive: (row: StaffRow) => void;
  onAccount: (row: StaffRow) => void;
  onRemoveAccount: (row: StaffRow) => void;
  onAppCode: (row: StaffRow) => void;
  onAppRevoke: (row: StaffRow) => void;
};

const appMenuEnabled = (actions: StaffActions) =>
  isHttpMode && actions.canAppAccess;

function RowMenu({ row, actions }: { row: StaffRow; actions: StaffActions }) {
  const { t } = useI18n();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("staff.actions.menu")}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        {appMenuEnabled(actions) && <AppItems row={row} actions={actions} />}
        {appMenuEnabled(actions) && actions.canManage && (
          <DropdownMenuSeparator />
        )}
        {actions.canManage && <ManageItems row={row} actions={actions} />}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AppItems({ row, actions }: { row: StaffRow; actions: StaffActions }) {
  const { t } = useI18n();
  // Direktor kodini faqat o'zi oladi (server ham 403 DIRECTOR_CODE_SELF_ONLY) — boshqaga nofaol, izoh bilan.
  const appCode = appCodeMenu(row, actions.selfId);
  return (
    <>
      <DropdownMenuItem
        disabled={!appCode.canIssue}
        onClick={() => actions.onAppCode(row)}
        className="items-start"
      >
        {appCode.note ? (
          <Lock className="mt-0.5 h-4 w-4" />
        ) : (
          <QrCode className="mt-0.5 h-4 w-4" />
        )}
        <span className="grid">
          {t("staff.app.connect")}
          {appCode.note && (
            <span className="max-w-[220px] text-2xs font-normal text-muted-foreground">
              {t("staff.app.directorSelfOnly")}
            </span>
          )}
        </span>
      </DropdownMenuItem>
      {row.appConnected && (
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onClick={() => actions.onAppRevoke(row)}
        >
          <LogOut className="h-4 w-4" />
          {t("staff.app.revoke")}
        </DropdownMenuItem>
      )}
    </>
  );
}

function ManageItems({
  row,
  actions,
}: {
  row: StaffRow;
  actions: StaffActions;
}) {
  const { t } = useI18n();
  // Demo hisoblar qat'iy; haqiqiy rejimda faqat o'zini faolsizlantirib bo'lmaydi.
  const self = row.id === actions.selfId;
  const locked = isHttpMode ? self : Boolean(row.username) || self;
  // O'z qatorida: panel hisobi nofaol (izoh bilan), o'chirish yo'q — o'z paroli "Profilim" oynasida.
  const account = accountMenu(row, actions.selfId);
  const AccountIcon =
    account.note === "protected"
      ? ShieldCheck
      : account.note === "self"
        ? Lock
        : KeyRound;
  return (
    <>
      <DropdownMenuItem onClick={() => actions.onEdit(row)}>
        <Pencil className="h-4 w-4" />
        {t("common.edit")}
      </DropdownMenuItem>
      {isHttpMode && (
        <>
          <DropdownMenuItem
            disabled={!account.canSet}
            onClick={() => actions.onAccount(row)}
            className="items-start"
          >
            <AccountIcon className="mt-0.5 h-4 w-4" />
            <span className="grid">
              {t("staff.account.action")}
              {account.note && (
                <span className="max-w-[220px] text-2xs font-normal text-muted-foreground">
                  {t(
                    account.note === "self"
                      ? "staff.account.selfHint"
                      : "staff.account.protected",
                  )}
                </span>
              )}
            </span>
          </DropdownMenuItem>
          {account.canRemove && (
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={() => actions.onRemoveAccount(row)}
            >
              <UserX className="h-4 w-4" />
              {t("staff.account.remove")}
            </DropdownMenuItem>
          )}
        </>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem
        disabled={locked}
        onClick={() => actions.onToggleActive(row)}
        className={cn(
          "items-start",
          row.active && "text-destructive focus:text-destructive",
        )}
      >
        {locked ? (
          <Lock className="mt-0.5 h-4 w-4" />
        ) : row.active ? (
          <PowerOff className="mt-0.5 h-4 w-4" />
        ) : (
          <Power className="mt-0.5 h-4 w-4" />
        )}
        <span className="grid">
          {row.active
            ? t("staff.actions.deactivate")
            : t("staff.actions.activate")}
          {locked && (
            <span className="max-w-[220px] text-2xs font-normal text-muted-foreground">
              {self ? t("staff.selfLocked") : t("staff.demoLocked")}
            </span>
          )}
        </span>
      </DropdownMenuItem>
    </>
  );
}

/** Holat: faol / faol emas; xodim hisobini o'chirishni so'ragan (TZ U08) yoki ma'lumotlari o'chirilgan. */
function StatusBadge({ row }: { row: StaffRow }) {
  const { t, formatDate } = useI18n();
  if (row.anonymized) {
    return (
      <Badge variant="secondary" title={t("staff.anonymizedLocked")}>
        {t("staff.status.anonymized")}
      </Badge>
    );
  }
  if (row.deletionRequestedAt && row.anonymizeAfter) {
    return (
      <Badge
        variant="warning"
        title={t("staff.status.deletionHint", {
          date: formatDate(row.anonymizeAfter, "d MMMM yyyy"),
        })}
      >
        <UserMinus className="h-3 w-3" aria-hidden />
        {t("staff.status.deletionRequested")}
      </Badge>
    );
  }
  return (
    <Badge variant={row.active ? "success" : "secondary"}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {row.active ? t("staff.status.active") : t("staff.status.inactive")}
    </Badge>
  );
}

export function useStaffColumns(actions: StaffActions): Column<StaffRow>[] {
  const { t } = useI18n();
  return useMemo<Column<StaffRow>[]>(() => {
    const cols: Column<StaffRow>[] = [
      {
        key: "name",
        header: t("staff.columns.name"),
        sortKey: "name",
        cell: (r) => (
          <div
            className={cn(
              "flex items-center gap-3",
              !r.active && "opacity-60 grayscale",
            )}
          >
            <StaffAvatar
              name={r.fullName}
              photo={r.photo ?? null}
              portrait={r.portrait ?? null}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 font-medium">
                <span className="truncate">{r.fullName}</span>
                {r.username && (
                  <Badge variant="info" size="sm">
                    {t(isHttpMode ? "staff.loginBadge" : "staff.demoBadge", {
                      username: r.username,
                    })}
                  </Badge>
                )}
                {r.id === actions.selfId && (
                  <Badge size="sm">{t("staff.youBadge")}</Badge>
                )}
                {r.appConnected && (
                  <Badge
                    variant="success"
                    size="sm"
                    title={t("staff.app.badgeHint")}
                  >
                    <Smartphone className="h-3 w-3" aria-hidden />
                    {t("staff.app.badge")}
                  </Badge>
                )}
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {r.position}
              </p>
            </div>
          </div>
        ),
      },
      {
        key: "role",
        header: t("staff.columns.role"),
        sortKey: "role",
        cell: (r) => <RoleBadge role={r.role} />,
      },
      {
        key: "classes",
        header: t("staff.columns.classes"),
        cell: (r) =>
          r.classNames.length === 0 ? (
            <span className="text-muted-foreground">—</span>
          ) : (
            <div className="flex flex-wrap gap-1">
              {r.classNames.slice(0, MAX_CLASS_BADGES).map((name) => (
                <Badge key={name} variant="outline">
                  {name}
                </Badge>
              ))}
              {r.classNames.length > MAX_CLASS_BADGES && (
                <Badge variant="secondary">
                  +{r.classNames.length - MAX_CLASS_BADGES}
                </Badge>
              )}
            </div>
          ),
      },
      {
        key: "contact",
        header: t("staff.columns.contact"),
        cell: (r) => (
          <div className="min-w-0 text-sm">
            <p className="whitespace-nowrap tabular-nums">{r.phone}</p>
            {r.email && (
              <p className="truncate text-xs text-muted-foreground">
                {r.email}
              </p>
            )}
          </div>
        ),
      },
      {
        key: "status",
        header: t("staff.columns.status"),
        cell: (r) => <StatusBadge row={r} />,
      },
    ];
    if (actions.canManage || appMenuEnabled(actions)) {
      cols.push({
        key: "actions",
        header: "",
        className: "w-12 text-right",
        // Ma'lumotlari o'chirilgan xodim bilan amal yo'q (holat belgisida izoh).
        cell: (r) => (r.anonymized ? null : <RowMenu row={r} actions={actions} />),
      });
    }
    return cols;
  }, [t, actions]);
}
