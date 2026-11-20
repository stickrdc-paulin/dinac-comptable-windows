# DINAC Comptable — client Windows (tranche 1)

Prototype installable **Electron** qui parle à l’API web `dinac.stickrdc.cd` :

- Login Bearer (`client: "desktop"`)
- Lecture / création **plan comptable**
- File d’attente offline (`%AppData%\DINAC\…\outbox.jsonl`)
- Miroir NAS (chemin configurable)
- Détection online / offline + sync périodique

Cadrage : store Project `docs/dinac-windows-sync.md`.

## Prérequis

- Node 20+
- API sync déployée (`/api/sync/*` + login desktop) **ou** instance locale `dinac-comptable`
- Patch SQL `003_sync_ops.sql` appliqué sur PostgreSQL

## Démarrage

```bash
cd E:\STICKHOSTING\UNESCO_LOGICIEL_COMPTABLE_DN03_2026\dinac-desktop
npm install
npm run dev
```

Packaging Windows (dossier ou NSIS) :

```bash
npm run pack
# ou
npm run dist
```

Sortie : `release/`.

## Config

| Clé | Défaut | Rôle |
| --- | --- | --- |
| URL API | `https://dinac.stickrdc.cd` | Base HTTPS |
| Chemin NAS | vide | Ex. `\\NAS\DINAC` ou `D:\DINAC-sync` |
| Intervalle | 20 s | Pull/push auto |

## Ne pas

- Contacter UNESCO
- Uploader l’installeur sur le cPanel Verpex (quota)
- Redeploy live sans besoin smoke (endpoints additifs)
