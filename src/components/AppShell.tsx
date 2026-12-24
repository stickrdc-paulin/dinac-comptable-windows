"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MODULES, NAV_GROUPES } from "@/lib/modules";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import type { ExerciceCourant } from "@/lib/exercice";
import type { LivreCode } from "@/lib/livres";
import { ConnectionStatus } from "@/components/ConnectionStatus";
import { AboutVersion } from "@/components/AboutVersion";
import { ChoixLivre } from "@/components/ChoixLivre";

type Props = {
  user: { nomComplet: string; login: string; role: Role };
  exercice: ExerciceCourant | null;
  livre: LivreCode;
  peutChoisirLivre: boolean;
  appVersion: string;
  appBuild?: string;
  children: React.ReactNode;
};

export function AppShell({
  user,
  exercice,
  livre,
  peutChoisirLivre,
  appVersion,
  appBuild = "",
  children,
}: Props) {
  const pathname = usePathname();
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  /**
   * Déconnexion sans dépendre uniquement du JS React :
   * formulaire POST natif → /api/auth/logout?redirect=/login (303 + clear cookie).
   * Fallback fetch + hard redirect si le submit est intercepté.
   */
  async function deconnecterFetch() {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        headers: { Accept: "application/json" },
      });
    } catch {
      /* réseau coupé : on force quand même la sortie UI */
    }
    window.location.assign("/login");
  }

  return (
    <div className={`shell ${navOpen ? "nav-open" : ""}`}>
      <header className="mobile-bar">
        <button
          type="button"
          className="btn secondary mobile-nav-toggle"
          aria-expanded={navOpen}
          aria-controls="dinac-sidebar"
          onClick={() => setNavOpen((v) => !v)}
        >
          {navOpen ? "Fermer menu" : "Menu"}
        </button>
        <div className="mobile-bar-brand">DINAC Comptable</div>
        <form
          className="logout-form"
          method="POST"
          action="/api/auth/logout?redirect=/login"
        >
          <button type="submit" className="btn secondary">
            Quitter
          </button>
        </form>
      </header>
      {navOpen ? (
        <button
          type="button"
          className="nav-backdrop"
          aria-label="Fermer le menu"
          onClick={() => setNavOpen(false)}
        />
      ) : null}
      <aside className="sidebar" id="dinac-sidebar">
        <div className="brand">
          DINAC Comptable
          <small>Comptabilité · 5 utilisateurs</small>
        </div>
        <nav className="nav">
          <Link href="/" className={pathname === "/" ? "active" : ""}>
            Accueil
          </Link>
          {NAV_GROUPES.map((g) => {
            const items = MODULES.filter((m) => m.groupe === g.id);
            if (items.length === 0) return null;
            return (
              <div key={g.id} className="nav-group">
                <div className="nav-group-label">{g.label}</div>
                {items.map((m) => (
                  <Link
                    key={m.slug}
                    href={`/${m.slug}`}
                    className={`${pathname === `/${m.slug}` || pathname.startsWith(`/${m.slug}/`) ? "active" : ""} ${
                      (m.statut as string) === "prochaine" ? "stub" : ""
                    }`}
                  >
                    {m.titre}
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <AboutVersion version={appVersion} build={appBuild} />
        </div>
      </aside>
      <div className="main">
        <ConnectionStatus />
        <div className="topbar">
          <div className="topbar-left">
            <span className="exercice-chip" title={exercice?.libelle || "Aucun exercice"}>
              {exercice
                ? exercice.journauxClotures
                  ? `Exercice ${exercice.code} · journaux clos`
                  : `Exercice ${exercice.code} · ouvert`
                : "Aucun exercice ouvert"}
            </span>
            {exercice ? (
              <span className="muted topbar-dates">
                {exercice.dateDebut} → {exercice.dateFin}
              </span>
            ) : null}
            <ChoixLivre livre={livre} peutChoisir={peutChoisirLivre} />
          </div>
          <div className="topbar-right">
            <div className="muted topbar-user">
              {user.nomComplet} · {ROLE_LABELS[user.role]} ({user.login})
            </div>
            <form
              className="logout-form topbar-logout"
              method="POST"
              action="/api/auth/logout?redirect=/login"
            >
              <button
                type="submit"
                className="btn secondary"
                onClick={(e) => {
                  // Renforce le POST natif : fetch + sortie dure si JS OK
                  e.preventDefault();
                  void deconnecterFetch();
                }}
              >
                Déconnexion
              </button>
            </form>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
