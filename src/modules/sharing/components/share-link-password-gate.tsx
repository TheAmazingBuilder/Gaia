"use client";

/**
 * Module 11 tranche 4 - écran de mot de passe d'un lien public protégé.
 * Aucun contenu de note n'arrive ici : le serveur ne rend la note
 * qu'après une vérification réussie (cookie httpOnly posé par
 * POST /api/s/[token]/unlock).
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ShareLinkPasswordGate({ token }: { token: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  const submit = async () => {
    setError(null);
    setPending(true);
    try {
      const response = await fetch(`/api/s/${encodeURIComponent(token)}/unlock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (response.ok) {
        router.refresh();
        return;
      }
      setError(
        response.status === 401 ? t("gaia.share.gateWrongPassword") : t("gaia.share.gateGenericError"),
      );
    } catch {
      setError(t("gaia.share.gateGenericError"));
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md items-center justify-center px-4">
      <div className="w-full rounded-xl border bg-card p-6 text-card-foreground shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Lock className="size-5 text-muted-foreground" aria-hidden="true" />
          <h1 className="text-lg font-semibold">{t("gaia.share.gateTitle")}</h1>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">{t("gaia.share.gateHint")}</p>
        <div className="flex flex-col gap-2">
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && password !== "" && !pending) void submit();
            }}
            placeholder={t("gaia.share.gatePasswordPlaceholder")}
            aria-label={t("gaia.share.gatePasswordPlaceholder")}
            autoComplete="current-password"
          />
          <Button disabled={pending || password === ""} onClick={() => void submit()}>
            {t("gaia.share.gateSubmit")}
          </Button>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
      </div>
    </main>
  );
}
