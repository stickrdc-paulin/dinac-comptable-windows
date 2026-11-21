"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [erreur, setErreur] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setLoading(true);
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        login: fd.get("login"),
        password: fd.get("password"),
      }),
    });
    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErreur(data.erreur || "Échec de connexion.");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={onSubmit}>
        <h1>DINAC Comptable</h1>
        <p className="muted">
          Connexion nominative — 5 utilisateurs (offre STICK / DAO).
        </p>
        <div className="grid-form" style={{ gridTemplateColumns: "1fr" }}>
          <label>
            Identifiant
            <input name="login" autoComplete="username" required />
          </label>
          <label>
            Mot de passe
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
        </div>
        {erreur ? <p className="error">{erreur}</p> : null}
        <button className="btn btn-block" type="submit" disabled={loading}>
          {loading ? "Connexion…" : "Se connecter"}
        </button>
        <div className="download-cta login-download">
          <p className="download-cta-title">Applications hors ligne</p>
          <p className="muted download-cta-sub">
            Même priorité Windows / Android — login Internet une fois, puis sync
            auto.
          </p>
          <div className="download-cta-actions">
            <a
              className="btn btn-block"
              href="https://github.com/stickrdc-paulin/dinac-comptable-windows/releases/latest/download/DINAC-Comptable-Setup.exe"
            >
              Télécharger Windows
            </a>
            <a
              className="btn btn-block"
              href="https://github.com/stickrdc-paulin/dinac-comptable-android/releases/latest/download/DINAC-Comptable.apk"
            >
              Télécharger Android (APK)
            </a>
          </div>
          <p className="muted download-cta-note">
            Windows : SmartScreen « éditeur inconnu » sans cert EV · Android :
            autoriser l’install hors Play Store.
          </p>
        </div>
      </form>
    </div>
  );
}
