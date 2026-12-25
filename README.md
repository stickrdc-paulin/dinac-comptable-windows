# DINAC Comptable — MVP scaffold

**Marché :** UNESCO/RDC/ED/DN/03/2026  
**Bénéficiaire :** DINAC (Kinshasa)  
**Fournisseur :** STICK  

Logiciel de comptabilité web pour **5 utilisateurs nominatifs**, hébergé Cloud dédié (cible production), interface en **français**.

## Périmètre (verrouillé au démarrage)

| Décision | Contenu |
| --- | --- |
| Cadre | DAO clair + périmètre offre STICK |
| Stack | **PostgreSQL** sous Windows (offre STICK) · HTTPS · français |
| Modules 1–11 | Plan, partie double, journaux, grand livre, balance, auxiliaire, banque, états, droits 5 users, traçabilité, export |

### Services contractuels (à noter)

- **Hébergement Cloud + helpdesk / continuité : 24 mois** (clarification UNESCO).
- **Support & maintenance (art. 1.3 DAO) : 12 mois**.

### Hors scope (sauf avenant)

- Connexion des écoles.
- Option offline / mini-serveur (**+3 000 USD**) — **demandée par Stick** : socle en cours dans `../dinac-desktop/` + API `/api/sync/*` (voir store `docs/dinac-windows-sync.md`).

## Stack exacte (MVP local)

| Couche | Choix |
| --- | --- |
| App | **Next.js 15** (App Router) + **TypeScript** + React 19 |
| API | Routes `src/app/api/*` |
| Auth | Sessions cookie HTTP-only + `bcryptjs` (5 users / rôles) |
| Base | **PostgreSQL 18** (cluster local dédié port **55432**) |
| UI | CSS sobre, français, pas de landing marketing |

## Ce qui est opérationnel (modules 1–11)

1. **Plan comptable** — CRUD.
2. **Saisie d’écritures** — grille D/C, totaux, enchaînement, détail `/ecritures/[id]`.
3. **Journaux** — filtre journal + période.
4. **Grand livre** — mouvements + solde cumulé + période.
5. **Balance** — soldes D/C/solde.
6. **Auxiliaire (tiers)** — CRUD, compte collectif, lettrage simple.
7. **Rapprochement bancaire** — comptes banque, pointage, import relevé CSV.
8. **États** — compte de résultat, situation, balance.
9. **Droits / utilisateurs** — 5 comptes nominatifs.
10. **Traçabilité** — audit filtrable + export.
11. **Export** — CSV comptes / écritures / balance / tiers / audit.

Topbar **exercice ouvert** · UX familière Sage 100 (lecture seule) · Live : https://dinac.stickrdc.cd

## Prérequis

- Node.js 20+ (testé avec 24).
- PostgreSQL 18 installé (`C:\Program Files\PostgreSQL\18\bin` dans le PATH pour les scripts cluster).

## Démarrage local

```powershell
cd E:\STICKHOSTING\UNESCO_LOGICIEL_COMPTABLE_DN03_2026\dinac-comptable

# 1) Démarrer le cluster PostgreSQL dédié (si arrêté)
npm run db:start

# 2) Migrer + seed (première fois)
npm run db:migrate
npm run db:seed

# 3) Lancer l'app
npm run dev
```

Ouvrir : [http://127.0.0.1:3000](http://127.0.0.1:3000)

### Identifiants de démo (à changer en production)

L’écran de connexion affiche les logins et les mots de passe démo du seed local. Un clic préremplit le formulaire. Aucun mot de passe du live n’est affiché.

| Login | Mot de passe local | Rôle |
| --- | --- | --- |
| `admin` | `DinacAdmin2026!` | administrateur (Ordonnateur) |
| `validateur` | `DinacValid2026!` | validateur |
| `saisie1` | `DinacSaisie2026!` | saisie (Préparateur) |
| `tresorerie` | `DinacTreso2026!` | tresorerie (Vérificateur) |
| `lecture` | `DinacLecture2026!` | consultation (Lecteur) |

Configuration DB : fichier `.env.local` (voir `.env.example`).

```
DATABASE_URL=postgresql://dinac:dinac_local@127.0.0.1:55432/dinac
```

Arrêter le cluster : `npm run db:stop`.

## Sync desktop (tranche 1)

| Route | Rôle |
| --- | --- |
| `POST /api/auth/login` + `client: "desktop"` | Renvoie `{ utilisateur, token, expire_le }` (pas de cookie) |
| `GET /api/sync/status` | Heartbeat Bearer |
| `GET /api/sync/pull?entity=comptes&since=` | Pull incrémental plan comptable |
| `POST /api/sync/push` | `{ ops: [...] }` — idempotent via `sync_ops` |

Patch : `sql/patches/003_sync_ops.sql`. Client : `../dinac-desktop/`.  
**Live** : redeploy + migrate seulement si smoke desktop contre prod (sinon rester en local).

## Structure utile

```
dinac-comptable/
  sql/schema.sql          # modèle données
  sql/patches/003_sync_ops.sql
  scripts/migrate.mjs     # migration
  scripts/seed.mjs        # 5 users + plan minimal
  src/app/api/sync/       # pull / push / status
  src/app/*/              # modules 1–11
  src/lib/accounting.ts   # règle équilibre écriture
  .pgdata/                # données PostgreSQL locales (gitignored)
```

## Prochaines étapes (modules)

1. **Balance** (mod. 5) — soldes débit/crédit à une date.
2. **Journaux** (mod. 3) — filtres et édition par journal.
3. **Auxiliaire** (mod. 6) — CRUD tiers + lettrage simple.
4. **Banque** (mod. 7) — import relevé + pointage.
5. **États** (mod. 8) — formats validés DINAC.
6. **Export** (mod. 11) — CSV / dump ; procédure restitution données.
7. **HTTPS + Cloud dédié** — déploiement Windows / reverse proxy.
8. Formation 5 jours + recette UNESCO/DINAC.

## Git

Dépôt **local** initialisé dans ce dossier. Aucun remote GitHub dédié STICK au démarrage — **pas de push forcé**, pas de PR.

## Contact UNESCO

Aucun contact UNESCO dans ce travail de développement.
