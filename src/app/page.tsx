import Image from "next/image";
import Link from "next/link";
import { AppFrame } from "@/components/AppFrame";
import { MODULES } from "@/lib/modules";

const PARTENAIRES = [
  {
    niveau: 1,
    role: "Financeur / acheteur",
    nom: "UNESCO",
    detail:
      "Bureau de Kinshasa — marché UNESCO/RDC/ED/DN/03/2026. Finance l’acquisition, le Cloud et le suivi contractuel.",
    logo: "/partners/unesco.png",
    alt: "Logo UNESCO",
  },
  {
    niveau: 2,
    role: "Bénéficiaire métier",
    nom: "DINAC",
    detail:
      "Direction nationale des infrastructures scolaires (Kinshasa). Utilise le logiciel au quotidien pour tenir les comptes.",
    logo: "/partners/dinac.png",
    alt: "Logo DINAC",
  },
  {
    niveau: 3,
    role: "Éditeur / prestataire",
    nom: "STICK RDC",
    detail:
      "Fournit le logiciel, l’hébergement Cloud, la formation et le support pour les 5 utilisateurs nominatifs.",
    logo: "/partners/stick-rdc.png",
    alt: "Logo STICK RDC",
  },
] as const;

export default async function HomePage() {
  return (
    <AppFrame>
      <h1>Accueil</h1>
      <p className="page-sub">
        Logiciel de comptabilité DINAC — 5 utilisateurs · français · Cloud
        dédié
      </p>

      <div className="panel home-desktop-cta download-cta">
        <h2>Applications Windows &amp; Android</h2>
        <p>
          Travaillez aussi hors ligne après une connexion Internet pour valider
          votre compte. Les données se synchronisent automatiquement au retour
          du réseau (même schéma Windows / Android).
        </p>
        <div className="download-cta-actions">
          <a
            className="btn"
            href="https://github.com/stickrdc-paulin/dinac-comptable-windows/releases/latest/download/DINAC-Comptable-Setup.exe"
          >
            Télécharger Windows
          </a>
          <a
            className="btn"
            href="https://github.com/stickrdc-paulin/dinac-comptable-android/releases/latest/download/DINAC-Comptable.apk"
          >
            Télécharger Android (APK)
          </a>
        </div>
        <div className="download-cta-actions download-cta-secondary">
          <a
            className="btn secondary"
            href="https://github.com/stickrdc-paulin/dinac-comptable-windows/releases/latest"
            target="_blank"
            rel="noreferrer"
          >
            Releases Windows
          </a>
          <a
            className="btn secondary"
            href="https://github.com/stickrdc-paulin/dinac-comptable-android/releases/latest"
            target="_blank"
            rel="noreferrer"
          >
            Releases Android
          </a>
        </div>
        <p className="muted download-cta-note">
          Même schéma : login en ligne → offline → sync auto · éditeur STICK RDC
          SARLU · Windows sans cert EV = SmartScreen « éditeur inconnu » · Android
          hors Play = autoriser sources inconnues
        </p>
      </div>

      <div className="panel home-intro">
        <h2>Rôle du logiciel</h2>
        <p>
          DINAC Comptable sert à <strong>enregistrer, contrôler et restituer</strong>{" "}
          les opérations comptables de la DINAC : plan de comptes, saisie en
          partie double, journaux, grand livre, balance, tiers, banque, états et
          exports.
        </p>
        <p>
          Ce n’est pas un site vitrine : c’est un <strong>outil de travail</strong>{" "}
          pour les agents autorisés. Le cycle courant est{" "}
          <Link href="/ecritures">saisie</Link> →{" "}
          <Link href="/journaux">journaux</Link> →{" "}
          <Link href="/grand-livre">grand livre</Link> →{" "}
          <Link href="/balance">balance</Link>.
        </p>
        <p className="muted" style={{ marginBottom: 0 }}>
          Périmètre figé offre STICK · hors scope : connexion des écoles.
        </p>
      </div>

      <div className="panel">
        <h2>Partenaires — 3 niveaux</h2>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Chaîne institutionnelle du marché (pas d’affiliation Sage ni de marque
          tierce hors partenaires).
        </p>
        <div className="partner-levels">
          {PARTENAIRES.map((p) => (
            <article key={p.niveau} className="partner-card">
              <div className="partner-level">Niveau {p.niveau}</div>
              <div className="partner-logo-wrap">
                <Image
                  src={p.logo}
                  alt={p.alt}
                  width={220}
                  height={100}
                  className="partner-logo"
                  unoptimized
                />
              </div>
              <h3>{p.nom}</h3>
              <div className="badge">{p.role}</div>
              <p>{p.detail}</p>
            </article>
          ))}
        </div>
      </div>

      <div className="panel">
        <h2>Fonctions disponibles</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Fonction</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m) => (
              <tr key={m.slug}>
                <td>
                  <Link href={`/${m.slug}`}>{m.titre}</Link>
                </td>
                <td>
                  {m.statut === "actif" ? (
                    <span className="badge ok">Disponible</span>
                  ) : (
                    <span className="badge warn">Prochaine livraison</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppFrame>
  );
}
