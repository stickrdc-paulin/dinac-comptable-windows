"use client";

import { useEffect, useState } from "react";
import {
  NATIVE_APP,
  clearNativeAppChoice,
  detectNativePlatform,
  downloadOrUpdateNative,
  downloadUrlFor,
  openNativeApp,
  openNativeWithSession,
  platformLabel,
  probeNativeAppInstalled,
  readNativeAppChoice,
  storeNativeAppChoice,
  type NativeAppChoice,
  type NativePlatform,
} from "@/lib/native-app";
// NATIVE_APP.windowsLatestYml exposé dans le CTA Windows

type Choice = NativeAppChoice | null;
type Props = {
  /** login = compact sous le formulaire ; home = panneau accueil */
  variant?: "login" | "home";
};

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
    const stored = readNativeAppChoice();
    setChoice(stored);
    setReady(true);
    if (p === "other") return;

    // Dialogue bloquant seulement sur /login — pas sur l’accueil authentifié
    // (sinon le backdrop fixe intercepte Déconnexion / navigation).
    // Si choix actif (< 24 h + même session) : pas de dialogue ni de sonde dinac://.
    if (!stored && variant === "login") setDialogOpen(true);

    if (stored) {
      // Choix mémorisé : ne pas relancer le protocole custom (Chrome « Ouvrir DINAC ? »).
      setInstalled(stored === "app" ? true : null);
      return;
    }

    let cancelled = false;
    (async () => {
      setProbing(true);
      // Sonde courte ; n’entraîne pas un téléchargement.
      const ok = await probeNativeAppInstalled(p, 1100);
      if (cancelled) return;
      setInstalled(ok);
      setProbing(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [variant]);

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
  const updateLabel =
    platform === "android"
      ? "Mettre à jour / Télécharger APK"
      : "Télécharger la mise à jour";

  async function openApp() {
    setBusy(true);
    try {
      const hr = await fetch("/api/auth/handoff", { method: "POST" });
      if (hr.ok) {
        const data = await hr.json();
        if (data?.token) {
          openNativeWithSession(platform, data.token, data.expire_le);
          storeNativeAppChoice("app");
          setChoice("app");
          setDialogOpen(false);
          setInstalled(true);
          setBusy(false);
          return;
        }
      }
    } catch {
      /* pas de session web */
    }
    openNativeApp(platform);
    storeNativeAppChoice("app");
    setChoice("app");
    setDialogOpen(false);
    setInstalled(true);
    setBusy(false);
  }

  /** Toujours le fichier GitHub latest — jamais dinac:// */
  function downloadUpdate() {
    setBusy(true);
    storeNativeAppChoice("app");
    setChoice("app");
    setDialogOpen(false);
    downloadOrUpdateNative(platform);
    setBusy(false);
  }

  function stayOnWeb() {
    storeNativeAppChoice("web");
    setChoice("web");
    setDialogOpen(false);
  }

  function reviewChoice() {
    clearNativeAppChoice();
    setChoice(null);
    setDialogOpen(true);
    setInstalled(null);
    setProbing(true);
    void (async () => {
      const ok = await probeNativeAppInstalled(platform, 1100);
      setInstalled(ok);
      setProbing(false);
    })();
  }

  const note =
    platform === "windows"
      ? "Windows : SmartScreen peut afficher « éditeur inconnu » sans certificat EV."
      : "Android : « Mettre à jour » télécharge l’APK GitHub (remplace l’ancienne). « Ouvrir » lance l’app déjà installée.";

  const block = variant === "login" ? " btn-block" : "";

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
              {probing
                ? `Vérification de l’application ${label}…`
                : installed
                  ? `L’application ${label} semble installée. Utilisez « Ouvrir » pour la lancer, ou « Mettre à jour » pour télécharger la dernière version (APK / installateur).`
                  : `Téléchargez l’application ${label} (fichier latest GitHub), puis ouvrez-la après installation.`}
            </p>
            <div className="app-offer-actions">
              <button type="button" className="btn" onClick={stayOnWeb}>
                Rester sur la version web
              </button>
              {installed ? (
                <button
                  type="button"
                  className="btn secondary"
                  disabled={busy || probing}
                  onClick={() => void openApp()}
                >
                  Ouvrir {label}
                </button>
              ) : null}
              <button
                type="button"
                className="btn secondary"
                disabled={busy || probing}
                onClick={downloadUpdate}
              >
                {busy
                  ? "Téléchargement…"
                  : installed
                    ? updateLabel
                    : platform === "android"
                      ? "Télécharger APK (installer)"
                      : `Installer ${label}`}
              </button>
            </div>
            <p className="muted app-offer-note">{note}</p>
            {platform === "android" ? (
              <p className="muted app-offer-note">
                Fichier :{" "}
                <a href={downloadHref} download>
                  DINAC-Comptable.apk
                </a>
              </p>
            ) : null}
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
            ? `Application détectée — ouvrez-la, ou mettez à jour via le fichier latest.`
            : `Travaillez hors ligne après une connexion Internet pour valider votre compte.`}
        </p>
        <div className="download-cta-actions">
          {installed ? (
            <button
              type="button"
              className={`btn${block}`}
              disabled={busy}
              onClick={() => void openApp()}
            >
              Ouvrir l’application {label}
            </button>
          ) : null}
          <button
            type="button"
            className={`btn${installed ? " secondary" : ""}${block}`}
            disabled={busy}
            onClick={downloadUpdate}
          >
            {installed
              ? updateLabel
              : platform === "android"
                ? "Télécharger Android (APK)"
                : `Télécharger ${label}`}
          </button>
          {choice ? (
            <button
              type="button"
              className={`btn secondary${block}`}
              onClick={reviewChoice}
            >
              Revoir le choix
            </button>
          ) : null}
        </div>
        <p className="muted download-cta-note">{note}</p>
        {platform === "windows" ? (
          <p className="muted download-cta-note">
            Lien direct Setup :{" "}
            <a href={downloadHref} target="_blank" rel="noopener noreferrer">
              DINAC-Comptable-Setup.exe
            </a>
            {" · "}
            <a
              href={NATIVE_APP.windowsLatestYml}
              target="_blank"
              rel="noopener noreferrer"
            >
              latest.yml
            </a>
          </p>
        ) : null}
        {platform === "android" ? (
          <p className="muted download-cta-note">
            Lien direct APK :{" "}
            <a href={downloadHref} target="_blank" rel="noopener noreferrer">
              {downloadHref}
            </a>
          </p>
        ) : null}
      </div>
    </>
  );
}
