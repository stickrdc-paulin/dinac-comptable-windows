"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DemoAccounts } from "@/components/DemoAccounts";
import { NativeAppOffer } from "@/components/NativeAppOffer";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";

export default function LoginPage() {
  const router = useRouter();
  const [erreur, setErreur] = useState("");
  const [loading, setLoading] = useState(false);
  const [loginVal, setLoginVal] = useState("");
  const [passVal, setPassVal] = useState("");
  const submitLock = useRef(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          login: loginVal,
          password: passVal,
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
          Connexion nominative — 5 utilisateurs (offre STICK / DAO).
        </p>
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
