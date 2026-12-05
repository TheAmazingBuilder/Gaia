"use client";

/**
 * Gaïa - panneau Sécurité (Module 9) : sessions actives (SEC04) et
 * journal d'audit (SEC09). Les sections 2FA (SEC05) et suppression de
 * compte (SEC07) s'ajoutent ici dans les tranches suivantes.
 */
import * as React from "react";
import { Download, Fingerprint, KeyRound, Lock, MonitorSmartphone, Pencil, Plug, Scissors, ScrollText, Server, ShieldCheck, Trash2, TriangleAlert, Users, Webhook } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  useCallGaiaMcpTool,
  useCreateGaiaWorkspace,
  useGaiaPrivacySettings,
  useGaiaWorkspaces,
  useInviteGaiaWorkspaceMember,
  useUpdateGaiaPrivacySettings,
  useClipGaiaPage,
  useCreateGaiaApiKey,
  useCreateGaiaMcpServer,
  useCreateGaiaWebhook,
  useDeleteGaiaWebhook,
  useGaiaMcpServers,
  useGaiaMcpTools,
  useGaiaWebhooks,
  useDeleteGaiaAccount,
  useGaiaApiKeys,
  useRevokeGaiaApiKey,
  useDisableGaiaTotp,
  useEnableGaiaTotp,
  useGaiaTotpStatus,
  useSetupGaiaTotp,
  useDeleteGaiaPasskey,
  useGaiaPasskeys,
  useRegisterGaiaPasskey,
  useRenameGaiaPasskey,
  useGaiaAuditLogs,
  useGaiaSessions,
  useRevokeGaiaSession,
  useRevokeOtherGaiaSessions,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function SecurityPanel() {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const sessionsQuery = useGaiaSessions();
  const auditQuery = useGaiaAuditLogs();
  const revokeSession = useRevokeGaiaSession();
  const revokeOthers = useRevokeOtherGaiaSessions();

  const sessions = sessionsQuery.data?.sessions ?? [];
  const logs = auditQuery.data?.logs ?? [];
  // SEC14 : signalement des tentatives suspectes (échecs de connexion récents).
  const recentFailedLogins = logs.filter(
    (log) =>
      log.action === "auth.login_failed" &&
      Date.now() - new Date(log.createdAt).getTime() < 24 * 60 * 60 * 1000,
  ).length;
  const deleteAccount = useDeleteGaiaAccount();
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deletePassword, setDeletePassword] = React.useState("");
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const totpStatus = useGaiaTotpStatus();
  const setupTotp = useSetupGaiaTotp();
  const enableTotp = useEnableGaiaTotp();
  const disableTotp = useDisableGaiaTotp();
  const [totpSecret, setTotpSecret] = React.useState<string | null>(null);
  const [totpCode, setTotpCode] = React.useState("");
  const [recoveryCodes, setRecoveryCodes] = React.useState<string[] | null>(null);
  const [disablePassword, setDisablePassword] = React.useState("");
  const [totpError, setTotpError] = React.useState<string | null>(null);
  const passkeysQuery = useGaiaPasskeys();
  const registerPasskey = useRegisterGaiaPasskey();
  const renamePasskey = useRenameGaiaPasskey();
  const deletePasskey = useDeleteGaiaPasskey();
  const [passkeyLabel, setPasskeyLabel] = React.useState("");
  const [passkeyError, setPasskeyError] = React.useState<string | null>(null);
  const [editingPasskeyId, setEditingPasskeyId] = React.useState<string | null>(null);
  const [editingPasskeyLabel, setEditingPasskeyLabel] = React.useState("");
  const [passkeySupported, setPasskeySupported] = React.useState(false);
  React.useEffect(() => {
    void import("@simplewebauthn/browser").then((mod) => {
      setPasskeySupported(mod.browserSupportsWebAuthn());
    }).catch(() => setPasskeySupported(false));
  }, []);
  const passkeys = passkeysQuery.data?.passkeys ?? [];
  const passkeysActivated = passkeysQuery.data?.activated ?? true;
  const apiKeysQuery = useGaiaApiKeys();
  const createApiKey = useCreateGaiaApiKey();
  const revokeApiKey = useRevokeGaiaApiKey();
  const [apiKeyName, setApiKeyName] = React.useState("");
  const [apiKeyWrite, setApiKeyWrite] = React.useState(false);
  const [newApiKey, setNewApiKey] = React.useState<string | null>(null);
  const webhooksQuery = useGaiaWebhooks();
  const createWebhook = useCreateGaiaWebhook();
  const deleteWebhook = useDeleteGaiaWebhook();
  const [webhookUrl, setWebhookUrl] = React.useState("");
  const [webhookSecret, setWebhookSecret] = React.useState<string | null>(null);
  const mcpServersQuery = useGaiaMcpServers();
  const createMcpServer = useCreateGaiaMcpServer();
  const [mcpName, setMcpName] = React.useState("");
  const [mcpUrl, setMcpUrl] = React.useState("");
  const [selectedMcpServer, setSelectedMcpServer] = React.useState<string | null>(null);
  const mcpToolsQuery = useGaiaMcpTools(selectedMcpServer);
  const callMcpTool = useCallGaiaMcpTool();
  const [mcpToolName, setMcpToolName] = React.useState("");
  const [mcpToolArgs, setMcpToolArgs] = React.useState("{}");
  const [mcpResult, setMcpResult] = React.useState<string | null>(null);
  const clipPage = useClipGaiaPage();
  const [clipUrl, setClipUrl] = React.useState("");
  const [clipStatus, setClipStatus] = React.useState<string | null>(null);
  const workspacesQuery = useGaiaWorkspaces();
  const createWorkspace = useCreateGaiaWorkspace();
  const inviteMember = useInviteGaiaWorkspaceMember();
  const [workspaceName, setWorkspaceName] = React.useState("");
  const [inviteEmails, setInviteEmails] = React.useState<Record<string, string>>({});
  const privacyQuery = useGaiaPrivacySettings();
  const updatePrivacy = useUpdateGaiaPrivacySettings();
  const privacy = privacyQuery.data?.settings;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 py-6">
      {recentFailedLogins >= 3 ? (
        <p className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm">
          {tr("gaia.security.failedLoginsWarning")} ({recentFailedLogins})
        </p>
      ) : null}

      <section>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
          <MonitorSmartphone className="h-4 w-4" /> {tr("gaia.security.sessionsTitle")}
        </h2>
        <p className="mb-4 text-sm text-muted-foreground">{tr("gaia.security.sessionsHint")}</p>
        {sessionsQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">{tr("gaia.security.loading")}</p>
        ) : (
          <ul className="space-y-2">
            {sessions.map((session) => (
              <li
                key={session.id}
                className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {session.userAgent ?? tr("gaia.security.unknownDevice")}
                    {session.current ? (
                      <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary">
                        {tr("gaia.security.currentSession")}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {session.ip ?? " - "} · {tr("gaia.security.lastSeen")} {formatDate(session.lastSeenAt)}
                  </p>
                </div>
                {!session.current ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={revokeSession.isPending}
                    onClick={() => revokeSession.mutate(session.id)}
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" /> {tr("gaia.security.revoke")}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {sessions.length > 1 ? (
          <Button
            className="mt-3"
            size="sm"
            variant="outline"
            disabled={revokeOthers.isPending}
            onClick={() => revokeOthers.mutate()}
          >
            <ShieldCheck className="mr-1 h-3.5 w-3.5" /> {tr("gaia.security.revokeOthers")}
          </Button>
        ) : null}
      </section>

      <section>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
          <ScrollText className="h-4 w-4" /> {tr("gaia.security.auditTitle")}
        </h2>
        <p className="mb-4 text-sm text-muted-foreground">{tr("gaia.security.auditHint")}</p>
        {auditQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">{tr("gaia.security.loading")}</p>
        ) : logs.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tr("gaia.security.auditEmpty")}</p>
        ) : (
          <ul className="space-y-1.5">
            {logs.map((log) => (
              <li key={log.id} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">
                  <code className="text-xs">{log.action}</code>
                  {log.detail ? <span className="text-muted-foreground"> · {log.detail}</span> : null}
                  {log.ip ? <span className="text-muted-foreground"> · {log.ip}</span> : null}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatDate(log.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
          <KeyRound className="h-4 w-4" /> {tr("gaia.security.totpTitle")}
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">{tr("gaia.security.totpHint")}</p>
        {totpStatus.data?.enabled ? (
          <div className="space-y-2">
            <p className="text-sm font-medium text-primary">{tr("gaia.security.totpEnabled")}</p>
            <div className="flex gap-2">
              <Input
                type="password"
                value={disablePassword}
                onChange={(event) => setDisablePassword(event.target.value)}
                placeholder={tr("gaia.security.passwordPlaceholder")}
                autoComplete="current-password"
                className="max-w-xs"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={disableTotp.isPending || disablePassword === ""}
                onClick={async () => {
                  setTotpError(null);
                  try {
                    await disableTotp.mutateAsync(disablePassword);
                    setDisablePassword("");
                  } catch {
                    setTotpError(tr("gaia.security.totpError"));
                  }
                }}
              >
                {tr("gaia.security.totpDisable")}
              </Button>
            </div>
          </div>
        ) : totpSecret ? (
          <div className="space-y-2">
            <p className="text-sm">{tr("gaia.security.totpSecretHint")}</p>
            <code className="block break-all rounded bg-muted px-2 py-1 text-xs">{totpSecret}</code>
            <div className="flex gap-2">
              <Input
                value={totpCode}
                onChange={(event) => setTotpCode(event.target.value)}
                placeholder={tr("gaia.security.totpCodePlaceholder")}
                autoComplete="one-time-code"
                inputMode="numeric"
                className="max-w-xs"
              />
              <Button
                size="sm"
                disabled={enableTotp.isPending || totpCode === ""}
                onClick={async () => {
                  setTotpError(null);
                  try {
                    const result = await enableTotp.mutateAsync(totpCode);
                    setRecoveryCodes(result.recoveryCodes);
                    setTotpSecret(null);
                    setTotpCode("");
                  } catch {
                    setTotpError(tr("gaia.security.totpError"));
                  }
                }}
              >
                {tr("gaia.security.totpConfirm")}
              </Button>
            </div>
          </div>
        ) : (
          <Button
            size="sm"
            variant="outline"
            disabled={setupTotp.isPending}
            onClick={async () => {
              setTotpError(null);
              try {
                const result = await setupTotp.mutateAsync();
                setTotpSecret(result.secret);
              } catch {
                setTotpError(tr("gaia.security.totpError"));
              }
            }}
          >
            {tr("gaia.security.totpSetup")}
          </Button>
        )}
        {recoveryCodes ? (
          <div className="mt-3 rounded-lg border p-3">
            <p className="mb-2 text-sm font-medium">{tr("gaia.security.recoveryTitle")}</p>
            <ul className="grid grid-cols-2 gap-1 text-sm">
              {recoveryCodes.map((code) => (
                <li key={code}>
                  <code>{code}</code>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {totpError ? <p className="mt-2 text-sm text-destructive">{totpError}</p> : null}
      </section>

      <section>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
          <Fingerprint className="h-4 w-4" /> {tr("gaia.security.passkeysTitle")}
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">{tr("gaia.security.passkeysHint")}</p>
        {!passkeysActivated ? (
          <p className="rounded-lg border px-3 py-2 text-sm text-muted-foreground">
            {tr("gaia.security.passkeyNotActivated")}
          </p>
        ) : (
          <>
            {passkeys.length === 0 ? (
              <p className="mb-3 text-sm text-muted-foreground">{tr("gaia.security.passkeyEmpty")}</p>
            ) : (
              <ul className="mb-3 space-y-2">
                {passkeys.map((passkey) => (
                  <li key={passkey.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                    <div className="min-w-0">
                      {editingPasskeyId === passkey.id ? (
                        <div className="flex gap-2">
                          <Input
                            value={editingPasskeyLabel}
                            onChange={(event) => setEditingPasskeyLabel(event.target.value)}
                            className="max-w-48"
                          />
                          <Button
                            size="sm"
                            disabled={renamePasskey.isPending || editingPasskeyLabel.trim() === ""}
                            onClick={async () => {
                              setPasskeyError(null);
                              try {
                                await renamePasskey.mutateAsync({ id: passkey.id, label: editingPasskeyLabel.trim() });
                                setEditingPasskeyId(null);
                              } catch {
                                setPasskeyError(tr("gaia.security.passkeyError"));
                              }
                            }}
                          >
                            {tr("gaia.security.passkeySave")}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingPasskeyId(null)}>
                            {tr("gaia.security.cancel")}
                          </Button>
                        </div>
                      ) : (
                        <>
                          <p className="truncate text-sm font-medium">
                            {passkey.label}
                            <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary">
                              {passkey.deviceType === "multiDevice"
                                ? tr("gaia.security.passkeySynced")
                                : tr("gaia.security.passkeyDeviceOnly")}
                            </span>
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {tr("gaia.security.passkeyCreated")} {formatDate(passkey.createdAt)}
                            {" · "}
                            {passkey.lastUsedAt
                              ? `${tr("gaia.security.passkeyLastUsed")} ${formatDate(passkey.lastUsedAt)}`
                              : tr("gaia.security.passkeyNeverUsed")}
                          </p>
                        </>
                      )}
                    </div>
                    {editingPasskeyId !== passkey.id ? (
                      <div className="flex shrink-0 gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingPasskeyId(passkey.id);
                            setEditingPasskeyLabel(passkey.label);
                          }}
                        >
                          <Pencil className="mr-1 h-3.5 w-3.5" /> {tr("gaia.security.passkeyRename")}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={deletePasskey.isPending}
                          onClick={() => deletePasskey.mutate(passkey.id)}
                        >
                          <Trash2 className="mr-1 h-3.5 w-3.5" /> {tr("gaia.security.revoke")}
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {passkeySupported ? (
              <div className="flex flex-wrap gap-2">
                <Input
                  value={passkeyLabel}
                  onChange={(event) => setPasskeyLabel(event.target.value)}
                  placeholder={tr("gaia.security.passkeyLabelPlaceholder")}
                  className="max-w-xs"
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={registerPasskey.isPending || passkeyLabel.trim() === ""}
                  onClick={async () => {
                    setPasskeyError(null);
                    try {
                      const result = await registerPasskey.mutateAsync(passkeyLabel.trim());
                      if (!result.activated) {
                        setPasskeyError(tr("gaia.security.passkeyNotActivated"));
                        return;
                      }
                      setPasskeyLabel("");
                    } catch {
                      setPasskeyError(tr("gaia.security.passkeyError"));
                    }
                  }}
                >
                  <Fingerprint className="mr-1 h-3.5 w-3.5" />
                  {registerPasskey.isPending ? tr("gaia.security.passkeyRegistering") : tr("gaia.security.passkeyAdd")}
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{tr("gaia.security.passkeyUnsupported")}</p>
            )}
            {passkeyError ? <p className="mt-2 text-sm text-destructive">{passkeyError}</p> : null}
          </>
        )}
      </section>

      <section>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
          <Plug className="h-4 w-4" /> {tr("gaia.security.apiKeysTitle")}
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">{tr("gaia.security.apiKeysHint")}</p>
        <ul className="mb-3 space-y-2">
          {(apiKeysQuery.data?.keys ?? []).map((key) => (
            <li key={key.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {key.name} <code className="text-xs text-muted-foreground">{key.prefix}…</code>
                </p>
                <p className="text-xs text-muted-foreground">
                  {key.scopes.join(", ")}
                  {key.lastUsedAt ? ` · ${tr("gaia.security.lastSeen")} ${formatDate(key.lastUsedAt)}` : ""}
                </p>
              </div>
              <Button size="sm" variant="ghost" disabled={revokeApiKey.isPending} onClick={() => revokeApiKey.mutate(key.id)}>
                <Trash2 className="mr-1 h-3.5 w-3.5" /> {tr("gaia.security.revoke")}
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={apiKeyName}
            onChange={(event) => setApiKeyName(event.target.value)}
            placeholder={tr("gaia.security.apiKeyNamePlaceholder")}
            className="max-w-xs"
          />
          <label className="flex items-center gap-1.5 text-sm">
            <Checkbox checked={apiKeyWrite} onCheckedChange={(checked) => setApiKeyWrite(checked)} />
            {tr("gaia.security.apiKeyWriteScope")}
          </label>
          <Button
            size="sm"
            variant="outline"
            disabled={createApiKey.isPending || apiKeyName.trim() === ""}
            onClick={async () => {
              const result = await createApiKey.mutateAsync({
                name: apiKeyName.trim(),
                scopes: apiKeyWrite ? ["read", "write"] : ["read"],
              });
              setNewApiKey(result.key);
              setApiKeyName("");
            }}
          >
            {tr("gaia.security.apiKeyCreate")}
          </Button>
        </div>
        {newApiKey ? (
          <div className="mt-3 rounded-lg border p-3">
            <p className="mb-1 text-sm font-medium">{tr("gaia.security.apiKeyShownOnce")}</p>
            <code className="block break-all rounded bg-muted px-2 py-1 text-xs">{newApiKey}</code>
          </div>
        ) : null}
        <p className="mt-2 text-xs text-muted-foreground">
          <a className="underline" href="/api/v1/openapi.json" target="_blank" rel="noreferrer">
            {tr("gaia.security.apiDocsLink")}
          </a>
        </p>
      </section>


      <section>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
          <Webhook className="h-4 w-4" /> {tr("gaia.security.webhooksTitle")}
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">{tr("gaia.security.webhooksHint")}</p>
        <ul className="mb-3 space-y-2">
          {(webhooksQuery.data?.webhooks ?? []).map((hook) => (
            <li key={hook.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{hook.url}</p>
                <p className="text-xs text-muted-foreground">{hook.events.join(", ")}</p>
              </div>
              <Button size="sm" variant="ghost" disabled={deleteWebhook.isPending} onClick={() => deleteWebhook.mutate(hook.id)}>
                <Trash2 className="mr-1 h-3.5 w-3.5" /> {tr("gaia.security.revoke")}
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Input
            value={webhookUrl}
            onChange={(event) => setWebhookUrl(event.target.value)}
            placeholder="https://example.com/webhook"
            className="max-w-md"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={createWebhook.isPending || webhookUrl.trim() === ""}
            onClick={async () => {
              const result = await createWebhook.mutateAsync({
                url: webhookUrl.trim(),
                events: ["note.created", "note.updated", "note.deleted", "task.created", "task.completed"],
              });
              setWebhookSecret(result.secret);
              setWebhookUrl("");
            }}
          >
            {tr("gaia.security.webhookCreate")}
          </Button>
        </div>
        {webhookSecret ? (
          <div className="mt-3 rounded-lg border p-3">
            <p className="mb-1 text-sm font-medium">{tr("gaia.security.apiKeyShownOnce")}</p>
            <code className="block break-all rounded bg-muted px-2 py-1 text-xs">{webhookSecret}</code>
          </div>
        ) : null}
      </section>

      <section>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
          <Server className="h-4 w-4" /> {tr("gaia.security.mcpTitle")}
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">{tr("gaia.security.mcpHint")}</p>
        <p className="mb-3 text-xs text-muted-foreground">
          {tr("gaia.security.mcpServerHint")} <code>/api/mcp</code>
        </p>
        <ul className="mb-3 space-y-2">
          {(mcpServersQuery.data?.servers ?? []).map((server) => (
            <li key={server.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{server.name}</p>
                <p className="truncate text-xs text-muted-foreground">{server.url}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => setSelectedMcpServer(server.id)}>
                {tr("gaia.security.mcpListTools")}
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Input value={mcpName} onChange={(e) => setMcpName(e.target.value)} placeholder={tr("gaia.security.mcpNamePlaceholder")} className="max-w-48" />
          <Input value={mcpUrl} onChange={(e) => setMcpUrl(e.target.value)} placeholder="https://example.com/mcp" className="max-w-md" />
          <Button
            size="sm"
            variant="outline"
            disabled={createMcpServer.isPending || mcpName.trim() === "" || mcpUrl.trim() === ""}
            onClick={async () => {
              await createMcpServer.mutateAsync({ name: mcpName.trim(), url: mcpUrl.trim() });
              setMcpName("");
              setMcpUrl("");
            }}
          >
            {tr("gaia.security.mcpAdd")}
          </Button>
        </div>
        {selectedMcpServer ? (
          <div className="mt-3 space-y-2 rounded-lg border p-3">
            <p className="text-sm font-medium">{tr("gaia.security.mcpTools")}</p>
            {mcpToolsQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">{tr("gaia.security.loading")}</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {(mcpToolsQuery.data?.tools?.tools ?? []).map((tool) => (
                  <li key={tool.name}>
                    <button type="button" className="underline" onClick={() => setMcpToolName(tool.name)}>
                      <code>{tool.name}</code>
                    </button>
                    {tool.description ? <span className="text-muted-foreground"> - {tool.description}</span> : null}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <Input value={mcpToolName} onChange={(e) => setMcpToolName(e.target.value)} placeholder={tr("gaia.security.mcpToolPlaceholder")} className="max-w-48" />
              <Input value={mcpToolArgs} onChange={(e) => setMcpToolArgs(e.target.value)} placeholder='{"query":"…"}' className="max-w-md" />
              <Button
                size="sm"
                disabled={callMcpTool.isPending || mcpToolName.trim() === ""}
                onClick={async () => {
                  try {
                    const args = JSON.parse(mcpToolArgs || "{}") as Record<string, unknown>;
                    const result = await callMcpTool.mutateAsync({ serverId: selectedMcpServer, tool: mcpToolName.trim(), args });
                    setMcpResult(JSON.stringify(result.result, null, 2).slice(0, 4000));
                  } catch (error) {
                    setMcpResult(error instanceof Error ? error.message : "Error");
                  }
                }}
              >
                {tr("gaia.security.mcpCall")}
              </Button>
            </div>
            {mcpResult ? <pre className="max-h-64 overflow-auto rounded bg-muted p-2 text-xs">{mcpResult}</pre> : null}
          </div>
        ) : null}
      </section>

      <section>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
          <Scissors className="h-4 w-4" /> {tr("gaia.security.clipTitle")}
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">{tr("gaia.security.clipHint")}</p>
        <div className="flex flex-wrap gap-2">
          <Input value={clipUrl} onChange={(e) => setClipUrl(e.target.value)} placeholder="https://example.com/article" className="max-w-md" />
          <Button
            size="sm"
            variant="outline"
            disabled={clipPage.isPending || clipUrl.trim() === ""}
            onClick={async () => {
              try {
                const result = await clipPage.mutateAsync({ url: clipUrl.trim() });
                setClipStatus(`${tr("gaia.security.clipDone")}: ${result.title}`);
                setClipUrl("");
              } catch {
                setClipStatus(tr("gaia.security.clipError"));
              }
            }}
          >
            {tr("gaia.security.clipButton")}
          </Button>
        </div>
        {clipStatus ? <p className="mt-2 text-sm">{clipStatus}</p> : null}
      </section>


      <section>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
          <Users className="h-4 w-4" /> {tr("gaia.collab.workspacesTitle")}
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">{tr("gaia.collab.workspacesHint")}</p>
        <ul className="mb-3 space-y-2">
          {(workspacesQuery.data?.workspaces ?? []).map((workspace) => (
            <li key={workspace.id} className="rounded-lg border px-3 py-2">
              <p className="text-sm font-medium">
                {workspace.name}{" "}
                <span className="text-xs text-muted-foreground">
                  ({workspace.members.length} {tr("gaia.collab.workspaceMembers")} · {workspace.notes.length} {tr("gaia.collab.workspaceNotes")})
                </span>
              </p>
              <p className="mb-2 text-xs text-muted-foreground">
                {workspace.members.map((m) => m.displayName || m.email).join(", ")}
              </p>
              <div className="flex gap-2">
                <Input
                  value={inviteEmails[workspace.id] ?? ""}
                  onChange={(e) => setInviteEmails((prev) => ({ ...prev, [workspace.id]: e.target.value }))}
                  placeholder="person@example.com"
                  className="max-w-56"
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={inviteMember.isPending || !(inviteEmails[workspace.id] ?? "").trim()}
                  onClick={async () => {
                    await inviteMember.mutateAsync({
                      workspaceId: workspace.id,
                      email: (inviteEmails[workspace.id] ?? "").trim(),
                    });
                    setInviteEmails((prev) => ({ ...prev, [workspace.id]: "" }));
                  }}
                >
                  {tr("gaia.collab.workspaceInvite")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <Input
            value={workspaceName}
            onChange={(e) => setWorkspaceName(e.target.value)}
            placeholder={tr("gaia.collab.workspaceNamePlaceholder")}
            className="max-w-56"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={createWorkspace.isPending || workspaceName.trim() === ""}
            onClick={async () => {
              await createWorkspace.mutateAsync(workspaceName.trim());
              setWorkspaceName("");
            }}
          >
            {tr("gaia.collab.workspaceCreate")}
          </Button>
        </div>
      </section>

      <section>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
          <Lock className="h-4 w-4" /> {tr("gaia.collab.privacyTitle")}
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">{tr("gaia.collab.privacyHint")}</p>
        <div className="space-y-2">
          {(
            [
              ["allowPublicPages", tr("gaia.collab.allowPublicPages")],
              ["showEmailToCollaborators", tr("gaia.collab.showEmailToCollaborators")],
              ["showActivity", tr("gaia.collab.showActivity")],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={privacy?.[key] ?? true}
                disabled={updatePrivacy.isPending || !privacy}
                onCheckedChange={(checked) => updatePrivacy.mutate({ [key]: checked })}
              />
              {label}
            </label>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
          <Download className="h-4 w-4" /> {tr("gaia.security.exportTitle")}
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">{tr("gaia.security.exportHint")}</p>
        <Button size="sm" variant="outline" asChild>
          <a href="/api/v1/gaia/export/workspace" download>
            <Download className="mr-1 h-3.5 w-3.5" /> {tr("gaia.security.exportButton")}
          </a>
        </Button>
      </section>

      <section className="rounded-lg border border-destructive/40 p-4">
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold text-destructive">
          <TriangleAlert className="h-4 w-4" /> {tr("gaia.security.deleteTitle")}
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">{tr("gaia.security.deleteHint")}</p>
        <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
          {tr("gaia.security.deleteButton")}
        </Button>
      </section>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("gaia.security.deleteTitle")}</DialogTitle>
            <DialogDescription>{tr("gaia.security.deleteConfirm")}</DialogDescription>
          </DialogHeader>
          <Input
            type="password"
            value={deletePassword}
            onChange={(event) => setDeletePassword(event.target.value)}
            placeholder={tr("gaia.security.passwordPlaceholder")}
            autoComplete="current-password"
          />
          {deleteError ? <p className="text-sm text-destructive">{deleteError}</p> : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              {tr("gaia.security.cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={deleteAccount.isPending || deletePassword === ""}
              onClick={async () => {
                setDeleteError(null);
                try {
                  await deleteAccount.mutateAsync(deletePassword);
                  window.location.href = "/";
                } catch {
                  setDeleteError(tr("gaia.security.deleteError"));
                }
              }}
            >
              {tr("gaia.security.deleteButton")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
