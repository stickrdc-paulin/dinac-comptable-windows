"use client";

import { useEffect, useState } from "react";
import {
  NATIVE_APP,
  detectNativePlatform,
  downloadUrlFor,
  openNativeWithSession,
  platformLabel,
  probeNativeAppInstalled,
  type NativePlatform,
} from "@/lib/native-app";

type Choice = "web" | "app" | null;
type Props = {
  /** login = compact sous le formulaire ; home = panneau accueil */
  variant?: "login" | "home";
};

function readStoredChoice(): Choice {
  try {
    const v = sessionStorage.getItem(NATIVE_APP.choiceKey);
    if (v === "web" || v === "app") return v;
  } catch {
    /* ignore */
  }
  return null;
}

function storeChoice(c: Choice) {
  try {
    if (c) sessionStorage.setItem(NATIVE_APP.choiceKey, c);
  } catch {
    /* ignore */
  }
}

export function NativeAppOffer({ variant = "home" }: Props) {
  const [platform, setPlatform] = useState<NativePlatform>("other");
  const [ready, setReady] = useState(false);
  const [installed, setInstalled] = useState<boolean | null>(null);
  const [probing, setProbing] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [choice, setChoice] = useState<Choice>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const p = detectNativePlatform();
    setPlatform(p);
    const stored = readStoredChoice();
    setChoice(stored);
    setReady(true);
    if (p === "other") return;

    // Choix déjà fait cette session : pas de nouvelle tentative d’ouverture.
    if (stored) {
      setInstalled(stored === "app" ? null : false);
      return;
    }

    let cancelled = false;
    (async () => {
      setProbing(true);
      setDialogOpen(true);
      const ok = await probeNativeAppInstalled(p, 1400);
      if (cancelled) return;
      setInstalled(ok);
      setProbing(false);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready || platform === "other") {
    if (variant === "home" && ready) {
      return (
        <div className="panel download-cta">
          <h2>Applications hors ligne</h2>
          <p className="muted" style={{ marginBottom: 0 }}>
            Ouvrez ce site depuis Windows ou Android pour télécharger l’application
            adaptée à votre appareil.
          </p>
        </div>
      );
    }
    return null;
  }

  const label = platformLabel(platform);
  const downloadHref = downloadUrlFor(platform);
  const ctaText = installed
    ? `Ouvrir l’application ${label}`
    : `Télécharger ${label}${platform === "android" ? " (APK)" : ""}`;

  async function openOrDownload() {
    setBusy(true);
    // Si déjà connecté sur le web : reprendre la session dans l’app (Bearer).
    try {
      const hr = await fetch("/api/auth/handoff", { method: "POST" });
      if (hr.ok) {
        const data = await hr.json();
        if (data?.token) {
          openNativeWithSession(platform, data.token, data.expire_le);
          storeChoice("app");
          setChoice("app");
          setDialogOpen(false);
          setInstalled(true);
          setBusy(false);
          return;
        }
      }
    } catch {
      /* pas de session web — ouverture / install classique */
    }

    const found = await probeNativeAppInstalled(platform, 1200);
    setInstalled(found);
    if (found) {
      storeChoice("app");
      setChoice("app");
      setDialogOpen(false);
      setBusy(false);
      return;
    }
    window.location.href = downloadHref;
    storeChoice("app");
    setChoice("app");
    setDialogOpen(false);
    setBusy(false);
  }

  function stayOnWeb() {
    storeChoice("web");
    setChoice("web");
    setDialogOpen(false);
  }

  const note =
    platform === "windows"
      ? "Windows : SmartScreen peut afficher « éditeur inconnu » sans certificat EV."
      : "Android : autoriser l’installation hors Play Store.";

  return (
    <>
      {dialogOpen ? (
        <div className="app-offer-backdrop" role="presentation">
          <div
            className="app-offer-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dinac-app-offer-title"
          >
            <h2 id="dinac-app-offer-title">Continuer comment ?</h2>
            <p>
              {installed
                ? `L’application ${label} semble déjà installée — vous pouvez y reprendre votre session web.`
                : probing
                  ? `Vérification de l’application ${label}…`
                  : `Une application ${label} hors ligne est disponible. Connectez-vous sur le web puis « Ouvrir » pour reprendre la session, ou connectez-vous directement dans l’app.`}
            </p>
            <div className="app-offer-actions">
              <button type="button" className="btn" onClick={stayOnWeb}>
                Rester sur la version web
              </button>
              <button
                type="button"
                className="btn secondary"
                disabled={busy || probing}
                onClick={() => void openOrDownload()}
              >
                {busy
                  ? "Ouverture…"
                  : installed
                    ? `Ouvrir ${label}`
                    : `Installer ${label}`}
              </button>
            </div>
            <p className="muted app-offer-note">{note}</p>
          </div>
        </div>
      ) : null}

      <div
        className={
          variant === "home"
            ? "panel home-desktop-cta download-cta"
            : "download-cta login-download"
        }
      >
        {variant === "home" ? (
          <h2>Application {label}</h2>
        ) : (
          <p className="download-cta-title">Application {label}</p>
        )}
        <p className={variant === "home" ? undefined : "muted download-cta-sub"}>
          {installed
            ? `Application détectée — vous pouvez l’ouvrir depuis ce navigateur.`
            : `Travaillez hors ligne après une connexion Internet pour valider votre compte.`}
        </p>
        <div className="download-cta-actions">
          <button
            type="button"
            className={`btn${variant === "login" ? " btn-block" : ""}`}
            disabled={busy}
            onClick={() => void openOrDownload()}
          >
            {ctaText}
          </button>
          {choice === "web" ? (
            <button
              type="button"
              className={`btn secondary${variant === "login" ? " btn-block" : ""}`}
              onClick={() => setDialogOpen(true)}
            >
              Revoir le choix
            </button>
          ) : null}
        </div>
        <p className="muted download-cta-note">{note}</p>
      </div>
    </>
  );
}
