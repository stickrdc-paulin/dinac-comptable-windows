"use client";

import { FormEvent, Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DemoAccounts } from "@/components/DemoAccounts";
import { NativeAppOffer } from "@/components/NativeAppOffer";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";

type AuthChoice = "choix" | "gmail" | "unesco" | "identifiant";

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
          "Pour le chemin UNESCO, utilisez une adresse @unesco.org. Sinon choisissez Gmail.",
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
  const [choice, setChoice] = useState<AuthChoice>("choix");
  const [gmailEnabled, setGmailEnabled] = useState<boolean | null>(null);
  const [unescoMailEnabled, setUnescoMailEnabled] = useState<boolean | null>(
    null
  );
  const [unescoEmail, setUnescoEmail] = useState("");
  const [unescoNom, setUnescoNom] = useState("");
  const [unescoCode, setUnescoCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const submitLock = useRef(false);

  useEffect(() => {
    const m = gmailMessage(
      search.get("gmail"),
      search.get("email"),
      search.get("msg")
    );
    if (m?.kind === "err") setErreur(m.text);
    if (m?.kind === "ok" || m?.kind === "info") setInfo(m.text);
    if (search.get("gmail")) setChoice("gmail");
  }, [search]);

  useEffect(() => {
    fetch("/api/auth/google/status")
      .then((r) => r.json())
      .then((d) => setGmailEnabled(Boolean(d?.enabled)))
      .catch(() => setGmailEnabled(false));
    fetch("/api/auth/unesco/status")
      .then((r) => r.json())
      .then((d) => setUnescoMailEnabled(Boolean(d?.enabled)))
      .catch(() => setUnescoMailEnabled(false));
  }, []);

  function backToChoix() {
    setChoice("choix");
    setErreur("");
    setInfo("");
    setCodeSent(false);
    setUnescoCode("");
  }

  async function onPasswordSubmit(e: FormEvent<HTMLFormElement>) {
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

  async function onSendUNESCOCode(e: FormEvent) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setInfo("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/unesco/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: unescoEmail,
          nomComplet: unescoNom,
          client: "web",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setErreur(data.erreur || "Impossible d’envoyer le code.");
        return;
      }
      setCodeSent(true);
      setInfo(data.message || "Code envoyé.");
    } finally {
      endSubmit(submitLock, setLoading);
    }
  }

  async function onVerifyUNESCOCode(e: FormEvent) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setInfo("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/unesco/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: unescoEmail,
          code: unescoCode,
          client: "web",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        setErreur(data.erreur || "Code invalide.");
        return;
      }
      if (data.statut === "connecte") {
        router.push("/");
        router.refresh();
        return;
      }
      setInfo(
        data.message ||
          "Demande enregistrée. Un Ordonnateur doit valider votre compte."
      );
      setCodeSent(false);
      setUnescoCode("");
    } finally {
      endSubmit(submitLock, setLoading);
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <h1>DINAC Comptable</h1>
        <p className="muted">
          Connexion nominative — inscription via <strong>Gmail</strong> ou{" "}
          <strong>UNESCO</strong> (validation Ordonnateur), ou comptes démo.
        </p>

        {choice !== "choix" ? (
          <button type="button" className="linkish" onClick={backToChoix}>
            ← Retour aux choix
          </button>
        ) : null}

        {choice === "choix" ? (
          <div className="auth-choices">
            <p className="auth-choices-title">Créer / ouvrir un compte</p>
            <button
              type="button"
              className="btn btn-block btn-google"
              onClick={() => {
                setChoice("gmail");
                setErreur("");
                setInfo("");
              }}
            >
              Continuer avec Gmail
            </button>
            <button
              type="button"
              className="btn btn-block btn-unesco"
              onClick={() => {
                setChoice("unesco");
                setErreur("");
                setInfo("");
                setCodeSent(false);
              }}
            >
              Continuer avec UNESCO
            </button>
            <p className="muted gmail-hint">
              Gmail : connexion Google. UNESCO : code secret envoyé à votre
              adresse @unesco.org. Nouveau compte → en attente jusqu’à
              validation par l’Ordonnateur.
              {gmailEnabled === false
                ? " (Gmail : credentials Google absents sur le serveur.)"
                : ""}
              {unescoMailEnabled === false
                ? " (UNESCO : envoi mail non prêt.)"
                : ""}
            </p>
            <div className="login-divider" aria-hidden="true">
              <span>ou identifiant démo</span>
            </div>
            <button
              type="button"
              className="btn btn-block btn-secondary"
              onClick={() => {
                setChoice("identifiant");
                setErreur("");
                setInfo("");
              }}
            >
              Identifiant / mot de passe
            </button>
          </div>
        ) : null}

        {choice === "gmail" ? (
          <div className="gmail-login-block">
            <a
              className="btn btn-block btn-google"
              href="/api/auth/google/start?client=web"
            >
              Continuer avec Google
            </a>
            <p className="muted gmail-hint">
              Compte Google (Gmail). Nouveau compte : en attente de validation
              par l’Ordonnateur, qui attribue le rôle. Pas de mot de passe
              Google stocké.
              {gmailEnabled === false
                ? " (Credentials Google encore absents sur le serveur.)"
                : ""}
            </p>
          </div>
        ) : null}

        {choice === "unesco" ? (
          <div className="unesco-login-block">
            {!codeSent ? (
              <form
                onSubmit={onSendUNESCOCode}
                className="grid-form unesco-form"
              >
                <label>
                  Adresse UNESCO (@unesco.org)
                  <input
                    type="email"
                    name="unesco_email"
                    autoComplete="email"
                    required
                    placeholder="prenom.nom@unesco.org"
                    value={unescoEmail}
                    onChange={(e) => setUnescoEmail(e.target.value)}
                  />
                </label>
                <label>
                  Nom complet (optionnel)
                  <input
                    name="unesco_nom"
                    autoComplete="name"
                    value={unescoNom}
                    onChange={(e) => setUnescoNom(e.target.value)}
                  />
                </label>
                <button
                  className="btn btn-block"
                  type="submit"
                  disabled={loading}
                >
                  {loading ? "Envoi…" : "Recevoir le code secret"}
                </button>
              </form>
            ) : (
              <form
                onSubmit={onVerifyUNESCOCode}
                className="grid-form unesco-form"
              >
                <p className="muted gmail-hint">
                  Code envoyé à <strong>{unescoEmail}</strong>. Saisissez les 6
                  chiffres reçus.
                </p>
                <label>
                  Code secret
                  <input
                    name="unesco_code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    pattern="[0-9]{6}"
                    maxLength={6}
                    placeholder="••••••"
                    value={unescoCode}
                    onChange={(e) =>
                      setUnescoCode(
                        e.target.value.replace(/\D/g, "").slice(0, 6)
                      )
                    }
                  />
                </label>
                <button
                  className="btn btn-block"
                  type="submit"
                  disabled={loading}
                >
                  {loading ? "Vérification…" : "Valider le code"}
                </button>
                <button
                  type="button"
                  className="btn btn-block btn-secondary"
                  disabled={loading}
                  onClick={() => {
                    setCodeSent(false);
                    setUnescoCode("");
                    setErreur("");
                    setInfo("");
                  }}
                >
                  Renvoyer un code
                </button>
              </form>
            )}
          </div>
        ) : null}

        {choice === "identifiant" ? (
          <form onSubmit={onPasswordSubmit}>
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
            <button className="btn btn-block" type="submit" disabled={loading}>
              {loading ? "Connexion…" : "Se connecter"}
            </button>
          </form>
        ) : null}

        {erreur ? <p className="error">{erreur}</p> : null}
        {info ? <p className="okmsg">{info}</p> : null}

        <DemoAccounts
          onPick={(login, password) => {
            setChoice("identifiant");
            setLoginVal(login);
            setPassVal(password);
            setErreur("");
            setInfo("");
          }}
        />
        <NativeAppOffer variant="login" />
      </div>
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
