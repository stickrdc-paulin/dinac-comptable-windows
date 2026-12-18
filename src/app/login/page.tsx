"use client";

import { FormEvent, Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DemoAccounts } from "@/components/DemoAccounts";
import { NativeAppOffer } from "@/components/NativeAppOffer";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";

function gmailMessage(
  code: string | null,
  email: string | null,
  msg: string | null
): { kind: "ok" | "err" | "info"; text: string } | null {
  if (!code) return null;
  switch (code) {
    case "inscrit":
      return {
        kind: "ok",
        text:
          `Demande enregistrée${email ? ` pour ${email}` : ""}. ` +
          `Un Ordonnateur doit valider votre compte et lui attribuer un rôle avant toute connexion.`,
      };
    case "attente":
      return {
        kind: "info",
        text:
          `Compte encore en attente de validation${email ? ` (${email})` : ""}. ` +
          `L’Ordonnateur doit valider et attribuer un rôle.`,
      };
    case "refuse":
      return {
        kind: "err",
        text: `Inscription refusée${email ? ` (${email})` : ""}. Contactez l’Ordonnateur.`,
      };
    case "domaine":
      return {
        kind: "err",
        text:
          msg ||
          `Seules les adresses e-mail UNESCO (@unesco.org) peuvent demander un compte` +
            (email ? ` — ${email} n’est pas autorisée` : "") +
            ". Les comptes démo restent disponibles ci-dessous.",
      };
    case "config":
      return {
        kind: "err",
        text:
          "Connexion Gmail non configurée sur le serveur (GOOGLE_CLIENT_ID / SECRET). " +
          "Les comptes démo restent disponibles ci-dessous.",
      };
    case "sessions":
      return {
        kind: "err",
        text:
          msg ||
          "Limite de sessions atteinte (max 2, catégories d’appareil différentes).",
      };
    case "erreur":
      return {
        kind: "err",
        text: msg || "Échec de la connexion Google.",
      };
    default:
      return null;
  }
}

function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [erreur, setErreur] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [loginVal, setLoginVal] = useState("");
  const [passVal, setPassVal] = useState("");
  const [gmailEnabled, setGmailEnabled] = useState<boolean | null>(null);
  const submitLock = useRef(false);

  useEffect(() => {
    const m = gmailMessage(
      search.get("gmail"),
      search.get("email"),
      search.get("msg")
    );
    if (m?.kind === "err") setErreur(m.text);
    if (m?.kind === "ok" || m?.kind === "info") setInfo(m.text);
  }, [search]);

  useEffect(() => {
    fetch("/api/auth/google/status")
      .then((r) => r.json())
      .then((d) => setGmailEnabled(Boolean(d?.enabled)))
      .catch(() => setGmailEnabled(false));
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setInfo("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          login: loginVal,
          password: passVal,
          client: "web",
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErreur(data.erreur || "Échec de connexion.");
        return;
      }
      router.push("/");
      router.refresh();
    } finally {
      endSubmit(submitLock, setLoading);
    }
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={onSubmit}>
        <h1>DINAC Comptable</h1>
        <p className="muted">
          Connexion nominative — comptes démo ou Google (adresse UNESCO
          @unesco.org, validation Ordonnateur).
        </p>

        <div className="gmail-login-block">
          <a
            className="btn btn-block btn-google"
            href="/api/auth/google/start?client=web"
          >
            Continuer avec Google
          </a>
          <p className="muted gmail-hint">
            Nouveau compte : uniquement avec une adresse e-mail UNESCO
            (@unesco.org). La demande reste en attente jusqu’à validation par
            l’Ordonnateur, qui attribue le rôle. Pas de mot de passe Google
            stocké. Les comptes démo ci-dessous restent utilisables.
            {gmailEnabled === false
              ? " (Credentials Google encore absents sur le serveur — bouton prêt dès configuration.)"
              : ""}
          </p>
        </div>

        <div className="login-divider" aria-hidden="true">
          <span>ou identifiant</span>
        </div>

        <div className="grid-form" style={{ gridTemplateColumns: "1fr" }}>
          <label>
            Identifiant
            <input
              name="login"
              autoComplete="username"
              required
              value={loginVal}
              onChange={(e) => setLoginVal(e.target.value)}
            />
          </label>
          <label>
            Mot de passe
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={passVal}
              onChange={(e) => setPassVal(e.target.value)}
            />
          </label>
        </div>
        {erreur ? <p className="error">{erreur}</p> : null}
        {info ? <p className="okmsg">{info}</p> : null}
        <button className="btn btn-block" type="submit" disabled={loading}>
          {loading ? "Connexion…" : "Se connecter"}
        </button>
        <DemoAccounts
          onPick={(login, password) => {
            setLoginVal(login);
            setPassVal(password);
          }}
        />
        <NativeAppOffer variant="login" />
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="login-wrap">
          <div className="login-card">
            <h1>DINAC Comptable</h1>
            <p className="muted">Chargement…</p>
          </div>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
