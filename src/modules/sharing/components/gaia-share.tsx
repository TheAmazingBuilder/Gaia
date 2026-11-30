"use client";

/**
 * Gaïa - dialogue de partage d'une note (Module 7) : visibilité
 * (privée/lien/public), partage privé par courriel avec permission,
 * liens révocables. Réservé au propriétaire (le serveur le vérifie).
 */
import * as React from "react";
import { Copy, Globe, Link2, Lock, Share2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useCreateGaiaShareLink,
  useGaiaNoteShares,
  useRevokeGaiaNoteShare,
  useRevokeGaiaShareLink,
  useSetGaiaNoteVisibility,
  useShareGaiaNote,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";

export function ShareNoteButton({ noteId }: { noteId: string }) {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const [open, setOpen] = React.useState(false);
  const sharesQuery = useGaiaNoteShares(open ? noteId : null);
  const shareNote = useShareGaiaNote(noteId);
  const revokeShare = useRevokeGaiaNoteShare(noteId);
  const createLink = useCreateGaiaShareLink(noteId);
  const revokeLink = useRevokeGaiaShareLink(noteId);
  const setVisibility = useSetGaiaNoteVisibility(noteId);
  const [email, setEmail] = React.useState("");
  const [permission, setPermission] = React.useState("view");
  const [linkPermission, setLinkPermission] = React.useState("view");
  const [newLink, setNewLink] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const data = sharesQuery.data;
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Presse-papiers indisponible : l'utilisateur peut copier manuellement.
    }
  };

  return (
    <>
      <button
        type="button"
        data-testid="gaia-share-button"
        aria-label={tr("gaia.share.button")}
        title={tr("gaia.share.button")}
        onClick={() => setOpen(true)}
        className="rounded-md p-2 text-muted-foreground hover:bg-muted"
      >
        <Share2 className="size-4" aria-hidden="true" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{tr("gaia.share.title")}</DialogTitle>
            <DialogDescription>{tr("gaia.share.hint")}</DialogDescription>
          </DialogHeader>

          <div>
            <p className="mb-2 text-sm font-medium">{tr("gaia.share.visibility")}</p>
            <div className="flex flex-wrap gap-2">
              {[
                { value: "private", icon: <Lock className="size-3.5" />, label: tr("gaia.share.private") },
                { value: "link", icon: <Link2 className="size-3.5" />, label: tr("gaia.share.link") },
                { value: "public", icon: <Globe className="size-3.5" />, label: tr("gaia.share.public") },
              ].map((option) => (
                <Button
                  key={option.value}
                  size="sm"
                  variant={data?.visibility === option.value ? "default" : "outline"}
                  disabled={setVisibility.isPending}
                  onClick={async () => {
                    setError(null);
                    try {
                      await setVisibility.mutateAsync(option.value);
                    } catch {
                      setError(tr("gaia.share.publicDisabled"));
                    }
                  }}
                >
                  {option.icon} {option.label}
                </Button>
              ))}
            </div>
            {data?.visibility === "public" && data.publicSlug ? (
              <div className="mt-2 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 text-xs">
                  {origin}/p/{data.publicSlug}
                </code>
                <Button size="sm" variant="ghost" onClick={() => void copy(`${origin}/p/${data.publicSlug}`)}>
                  <Copy className="size-3.5" />
                </Button>
              </div>
            ) : null}
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">{tr("gaia.share.people")}</p>
            <ul className="mb-2 space-y-1">
              {(data?.shares ?? []).map((share) => (
                <li key={share.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate">
                    {share.user.displayName || share.user.email}{" "}
                    <span className="text-xs text-muted-foreground">({tr(`gaia.share.perm.${share.permission}`)})</span>
                  </span>
                  <Button size="sm" variant="ghost" disabled={revokeShare.isPending} onClick={() => revokeShare.mutate(share.id)}>
                    <Trash2 className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={tr("gaia.share.emailPlaceholder")}
                className="max-w-56"
              />
              <Select value={permission} onValueChange={(v) => setPermission(v)}>
                <SelectTrigger aria-label={tr("gaia.share.permission")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="view">{tr("gaia.share.perm.view")}</SelectItem>
                  <SelectItem value="comment">{tr("gaia.share.perm.comment")}</SelectItem>
                  <SelectItem value="edit">{tr("gaia.share.perm.edit")}</SelectItem>
                </SelectContent>
              </Select>
              <Button
                size="sm"
                disabled={shareNote.isPending || email.trim() === ""}
                onClick={async () => {
                  setError(null);
                  try {
                    await shareNote.mutateAsync({ email: email.trim(), permission });
                    setEmail("");
                  } catch {
                    setError(tr("gaia.share.userNotFound"));
                  }
                }}
              >
                {tr("gaia.share.add")}
              </Button>
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">{tr("gaia.share.links")}</p>
            <ul className="mb-2 space-y-1">
              {(data?.links ?? []).map((link) => (
                <li key={link.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>
                    <code className="text-xs">/s/{link.prefix}…</code>{" "}
                    <span className="text-xs text-muted-foreground">({tr(`gaia.share.perm.${link.permission}`)})</span>
                  </span>
                  <Button size="sm" variant="ghost" disabled={revokeLink.isPending} onClick={() => revokeLink.mutate(link.id)}>
                    <Trash2 className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Select value={linkPermission} onValueChange={(v) => setLinkPermission(v)}>
                <SelectTrigger aria-label={tr("gaia.share.permission")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="view">{tr("gaia.share.perm.view")}</SelectItem>
                  <SelectItem value="comment">{tr("gaia.share.perm.comment")}</SelectItem>
                  <SelectItem value="edit">{tr("gaia.share.perm.edit")}</SelectItem>
                </SelectContent>
              </Select>
              <Button
                size="sm"
                variant="outline"
                disabled={createLink.isPending}
                onClick={async () => {
                  const result = await createLink.mutateAsync({ permission: linkPermission });
                  setNewLink(`${origin}${result.path}`);
                }}
              >
                {tr("gaia.share.createLink")}
              </Button>
            </div>
            {newLink ? (
              <div className="mt-2 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 text-xs">{newLink}</code>
                <Button size="sm" variant="ghost" onClick={() => void copy(newLink)}>
                  <Copy className="size-3.5" />
                </Button>
              </div>
            ) : null}
          </div>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
