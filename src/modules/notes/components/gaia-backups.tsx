"use client";

/**
 * Gaia - Module 11 tranche 10 : sauvegardes automatiques testées
 * (sans IA).
 *
 * Backup management panel: schedule settings (enabled, daily or
 * weekly, retention), cron trigger token, manual "back up now",
 * and the backup list (download, additive restore, delete). A
 * backup is the existing workspace export ZIP stored in the
 * private gaia-files bucket. There is no server-side scheduler:
 * an external scheduler calls the token URL, and the server runs
 * a backup only when one is due. The token follows the API key
 * contract: only its hash is stored, the URL is shown exactly
 * once after creation or regeneration. While the gaia_backups
 * tables do not exist yet (operator db push pending), the API
 * returns activated=false and this panel shows an "a activer"
 * state instead of an error.
 */
import * as React from "react";
import { Archive, Copy, Download, History, RefreshCw, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  gaiaErrorMessage,
  useCreateGaiaBackupToken,
  useDeleteGaiaBackup,
  useGaiaBackups,
  useRestoreGaiaBackup,
  useRunGaiaBackup,
  useUpdateGaiaBackupSchedule,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";
import { BACKUP_CRON_URL_PREFIX } from "@/modules/notes/types";

const RETENTION_OPTIONS = [3, 7, 14, 30];

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function BackupsPanel() {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const { toast } = useToast();
  const backupsQuery = useGaiaBackups();
  const runBackup = useRunGaiaBackup();
  const updateSchedule = useUpdateGaiaBackupSchedule();
  const createToken = useCreateGaiaBackupToken();
  const restoreBackup = useRestoreGaiaBackup();
  const deleteBackup = useDeleteGaiaBackup();

  const [newToken, setNewToken] = React.useState<string | null>(null);
  const [confirmRestoreId, setConfirmRestoreId] = React.useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);

  const data = backupsQuery.data;
  const schedule = data?.schedule ?? null;
  const backups = data?.backups ?? [];
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const cronUrl = newToken ? `${origin}${BACKUP_CRON_URL_PREFIX}${newToken}` : null;

  const copyCronUrl = async () => {
    if (!cronUrl) return;
    try {
      await navigator.clipboard.writeText(cronUrl);
      toast({ title: tr("gaia.backups.copied") });
    } catch {
      // Presse-papiers indisponible : l'utilisateur peut copier manuellement.
    }
  };

  const handleRunNow = () => {
    runBackup.mutate(undefined, {
      onSuccess: (result) => {
        if (result.backup?.status === "success") {
          toast({ title: tr("gaia.backups.runSuccess") });
        } else if (result.backup) {
          toast({
            title: tr("gaia.backups.runFailed"),
            description: result.backup.error ?? undefined,
            variant: "destructive",
          });
        } else {
          toast({ title: tr("gaia.backups.notActivatedTitle"), variant: "destructive" });
        }
      },
      onError: (err) =>
        toast({ title: gaiaErrorMessage(err), variant: "destructive" }),
    });
  };

  const handleCreateToken = () => {
    createToken.mutate(undefined, {
      onSuccess: (result) => {
        if (result.activated && result.token) {
          setNewToken(result.token);
          toast({
            title: tr(schedule ? "gaia.backups.tokenRegenerated" : "gaia.backups.tokenCreated"),
          });
        } else {
          toast({ title: tr("gaia.backups.notActivatedTitle"), variant: "destructive" });
        }
      },
      onError: (err) =>
        toast({ title: gaiaErrorMessage(err), variant: "destructive" }),
    });
  };

  const handleSettings = (settings: {
    enabled?: boolean;
    frequency?: "daily" | "weekly";
    retention?: number;
  }) => {
    updateSchedule.mutate(settings, {
      onError: (err) =>
        toast({ title: gaiaErrorMessage(err), variant: "destructive" }),
    });
  };

  const handleRestore = (backupId: string) => {
    if (confirmRestoreId !== backupId) {
      setConfirmRestoreId(backupId);
      return;
    }
    restoreBackup.mutate(backupId, {
      onSuccess: (result) => {
        setConfirmRestoreId(null);
        toast({
          title: tr("gaia.backups.restored"),
          description: `${result.imported} / ${result.skipped}`,
        });
      },
      onError: (err) =>
        toast({ title: gaiaErrorMessage(err), variant: "destructive" }),
    });
  };

  const handleDelete = (backupId: string) => {
    if (confirmDeleteId !== backupId) {
      setConfirmDeleteId(backupId);
      return;
    }
    deleteBackup.mutate(backupId, {
      onSuccess: () => {
        setConfirmDeleteId(null);
        toast({ title: tr("gaia.backups.deleted") });
      },
      onError: (err) =>
        toast({ title: gaiaErrorMessage(err), variant: "destructive" }),
    });
  };

  return (
    <section data-testid="gaia-backups" className="mx-auto w-full max-w-3xl space-y-4 py-6">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Archive className="h-4 w-4" /> {tr("gaia.backups.title")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{tr("gaia.backups.subtitle")}</p>
        <p className="mt-1 text-xs text-muted-foreground">{tr("gaia.backups.restoreHint")}</p>
      </div>

      {backupsQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : backupsQuery.isError ? (
        <p className="rounded-md border border-dashed px-3 py-5 text-center text-sm text-muted-foreground">
          {tr("gaia.backups.loadError")}
        </p>
      ) : data && !data.activated ? (
        <div className="rounded-lg border border-dashed px-3 py-8 text-center">
          <p className="text-sm font-medium">{tr("gaia.backups.notActivatedTitle")}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {tr("gaia.backups.notActivatedBody")}
          </p>
        </div>
      ) : (
        <div className="space-y-4 rounded-lg border bg-card px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {backups.length > 0
                ? `${tr("gaia.backups.lastBackupLabel")} ${formatDate(backups[0].createdAt)}`
                : tr("gaia.backups.emptyHint")}
            </p>
            <Button type="button" size="sm" disabled={runBackup.isPending} onClick={handleRunNow}>
              <Archive className="size-4" aria-hidden="true" />
              {tr("gaia.backups.backUpNow")}
            </Button>
          </div>

          {schedule ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <Checkbox
                  checked={schedule.enabled}
                  onCheckedChange={(checked) => handleSettings({ enabled: checked })}
                  aria-label={tr("gaia.backups.enabledLabel")}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {tr(schedule.enabled ? "gaia.backups.statusActive" : "gaia.backups.statusDisabled")}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {tr("gaia.backups.tokenPrefixLabel")} {schedule.prefix} -{" "}
                    {tr("gaia.backups.lastRunLabel")}{" "}
                    {schedule.lastRunAt
                      ? formatDate(schedule.lastRunAt)
                      : tr("gaia.backups.neverRun")}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={schedule.frequency}
                  onValueChange={(value) =>
                    handleSettings({ frequency: value as "daily" | "weekly" })
                  }
                >
                  <SelectTrigger
                    size="sm"
                    className="min-h-9"
                    aria-label={tr("gaia.backups.frequencyLabel")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">{tr("gaia.backups.frequencyDaily")}</SelectItem>
                    <SelectItem value="weekly">{tr("gaia.backups.frequencyWeekly")}</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={String(schedule.retention)}
                  onValueChange={(value) => handleSettings({ retention: Number(value) })}
                >
                  <SelectTrigger
                    size="sm"
                    className="min-h-9"
                    aria-label={tr("gaia.backups.retentionLabel")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RETENTION_OPTIONS.map((count) => (
                      <SelectItem key={count} value={String(count)}>
                        {count} {tr("gaia.backups.retentionUnit")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={createToken.isPending}
                  onClick={handleCreateToken}
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  {tr("gaia.backups.regenerateToken")}
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">{tr("gaia.backups.scheduleHint")}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={createToken.isPending}
                onClick={handleCreateToken}
              >
                <History className="size-4" aria-hidden="true" />
                {tr("gaia.backups.enableSchedule")}
              </Button>
            </div>
          )}

          {cronUrl ? (
            <div className="rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-3">
              <p className="mb-1 text-sm font-medium">{tr("gaia.backups.shownOnce")}</p>
              <p className="mb-2 text-xs text-muted-foreground">
                {tr("gaia.backups.cronHint")}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  readOnly
                  value={cronUrl}
                  aria-label={tr("gaia.backups.cronUrlLabel")}
                  className="min-w-0 flex-1 font-mono text-xs"
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Button type="button" size="sm" variant="outline" onClick={() => void copyCronUrl()}>
                  <Copy className="size-4" aria-hidden="true" />
                  {tr("gaia.backups.copyUrl")}
                </Button>
              </div>
            </div>
          ) : null}

          {backups.length > 0 ? (
            <ul className="divide-y">
              {backups.map((backup) => (
                <li key={backup.id} className="flex flex-wrap items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{backup.fileName}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {formatDate(backup.createdAt)} - {formatSize(backup.sizeBytes)} -{" "}
                      {backup.noteCount} {tr("gaia.backups.notesUnit")} -{" "}
                      {tr(backup.trigger === "scheduled" ? "gaia.backups.triggerScheduled" : "gaia.backups.triggerManual")}
                      {backup.status === "failed"
                        ? ` - ${tr("gaia.backups.statusFailed")}${backup.error ? `: ${backup.error}` : ""}`
                        : ""}
                    </p>
                  </div>
                  {backup.status === "success" ? (
                    <>
                      <Button type="button" size="sm" variant="ghost" asChild>
                        <a href={`/api/v1/gaia/backups/${backup.id}`} download>
                          <Download className="size-4" aria-hidden="true" />
                          {tr("gaia.backups.download")}
                        </a>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={confirmRestoreId === backup.id ? "default" : "ghost"}
                        disabled={restoreBackup.isPending}
                        onClick={() => handleRestore(backup.id)}
                      >
                        <History className="size-4" aria-hidden="true" />
                        {tr(confirmRestoreId === backup.id ? "gaia.backups.restoreConfirm" : "gaia.backups.restore")}
                      </Button>
                    </>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant={confirmDeleteId === backup.id ? "destructive" : "ghost"}
                    disabled={deleteBackup.isPending}
                    onClick={() => handleDelete(backup.id)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    {tr(confirmDeleteId === backup.id ? "gaia.backups.deleteConfirm" : "gaia.backups.delete")}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </section>
  );
}
