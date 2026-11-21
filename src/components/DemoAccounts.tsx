"use client";

import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";

type Props = {
  /** Remplit les champs name=login / name=password du formulaire parent */
  onPick?: (login: string, password: string) => void;
};

export function DemoAccounts({ onPick }: Props) {
  function fill(login: string, password: string) {
    if (onPick) {
      onPick(login, password);
      return;
    }
    const form = document.querySelector("form.login-card") as HTMLFormElement | null;
    const loginEl = form?.querySelector(
      'input[name="login"]'
    ) as HTMLInputElement | null;
    const passEl = form?.querySelector(
      'input[name="password"]'
    ) as HTMLInputElement | null;
    if (loginEl) {
      loginEl.value = login;
      loginEl.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (passEl) {
      passEl.value = password;
      passEl.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  return (
    <div className="demo-accounts" aria-label="Comptes démo">
      <p className="demo-accounts-title">Comptes démo</p>
      <p className="muted demo-accounts-hint">
        Version d’exposition — cliquez pour préremplir (à changer en production).
      </p>
      <ul className="demo-accounts-list">
        {DEMO_ACCOUNTS.map((a) => (
          <li key={a.login}>
            <button
              type="button"
              className="demo-account-btn"
              onClick={() => fill(a.login, a.password)}
            >
              <span className="demo-account-login">{a.login}</span>
              <span className="demo-account-pass">{a.password}</span>
              <span className="demo-account-role">{a.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
