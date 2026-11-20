"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MODULES } from "@/lib/modules";
import { ROLE_LABELS, type Role } from "@/lib/roles";

type Props = {
  user: { nomComplet: string; login: string; role: Role };
  children: React.ReactNode;
};

export function AppShell({ user, children }: Props) {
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
          <small>UNESCO/RDC/ED/DN/03/2026</small>
        </div>
        <nav className="nav">
          <Link href="/" className={pathname === "/" ? "active" : ""}>
            Accueil
          </Link>
          {MODULES.map((m) => (
            <Link
              key={m.slug}
              href={`/${m.slug}`}
              className={`${pathname.startsWith(`/${m.slug}`) ? "active" : ""} ${
                m.statut === "stub" ? "stub" : ""
              }`}
            >
              {m.id}. {m.titre}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="main">
        <div className="topbar">
          <div className="muted">
            {user.nomComplet} · {ROLE_LABELS[user.role]} ({user.login})
          </div>
          <button type="button" className="btn secondary" onClick={deconnecter}>
            Déconnexion
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
