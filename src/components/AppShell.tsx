"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MODULES, NAV_GROUPES } from "@/lib/modules";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import type { ExerciceCourant } from "@/lib/exercice";

type Props = {
  user: { nomComplet: string; login: string; role: Role };
  exercice: ExerciceCourant | null;
  children: React.ReactNode;
};

export function AppShell({ user, exercice, children }: Props) {
  const pathname = usePathname();
  const router = useRouter();

  async function deconnecter() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="shell">
      <aside className="sidebar">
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
                    className={`${pathname.startsWith(`/${m.slug}`) ? "active" : ""} ${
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
      </aside>
      <div className="main">
        <div className="topbar">
          <div className="topbar-left">
            <span className="exercice-chip" title={exercice?.libelle || "Aucun exercice"}>
              {exercice
                ? `Exercice ${exercice.code} · ouvert`
                : "Aucun exercice ouvert"}
            </span>
            {exercice ? (
              <span className="muted topbar-dates">
                {exercice.dateDebut} → {exercice.dateFin}
              </span>
            ) : null}
          </div>
          <div className="topbar-right">
            <div className="muted topbar-user">
              {user.nomComplet} · {ROLE_LABELS[user.role]} ({user.login})
            </div>
            <button type="button" className="btn secondary" onClick={deconnecter}>
              Déconnexion
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
