import Link from "next/link";
import { AppFrame } from "@/components/AppFrame";
import {
  ROLE_GUIDES,
  ROLE_LABELS,
  ROLES,
  type Role,
} from "@/lib/roles";
import { getCurrentUser } from "@/lib/auth";

const FAQ = [
  {
    id: "bi-devises",
    titre: "Deux devises sur une caisse / banque ?",
    corps: (
      <>
        <p>
          <strong>Modèle Stick</strong> : une caisse, une banque ou un mobile
          money = <em>un numéro</em> avec <strong>deux soldes</strong> (USD et
          CDF) — pas de sous-comptes ni de numéros séparés. Au{" "}
          <Link href="/plan-comptable">plan</Link>, choisir « Trésorerie
          bi-devises ». En saisie, la devise de la somme cible le bon solde. La{" "}
          <Link href="/balance">balance</Link> montre USD | CDF sur la même
          ligne (sans contrevaleur).
        </p>
      </>
    ),
  },
  {
    id: "echeances",
    titre: "Échéances, intérêts et retards ?",
    corps: (
      <>
        <p>
          Le menu <Link href="/echeances">Échéances et retards</Link> sert à
          programmer un emprunt ou un prêt (ex. 101000 / 161000), un
          abonnement, un salaire ou un fournisseur : date d’échéance, rappel,
          intérêt seulement pour un emprunt ou un prêt, pénalité seulement si
          un montant est saisi. Principal, intérêts et pénalités restent
          séparés. Les comptes viennent du plan. Rien n’est écrit avant
          l’échéance ; le jour dû, <strong>Porter au bilan</strong> constate
          en USD ou CDF natifs. Les salaires dont la date prévue est dépassée
          apparaissent en retard. Une ligne budgétisée 611 / 641 / 601 se lie
          à une échéance pour le même suivi. Un achat à crédit demande une
          date d’échéance ; elle apparaît ici pour le suivi des paiements.
          Une échéance payée ou soldée sort des retards. Un achat déjà
          présent sans date reste visible avec « Échéance à préciser ».
          Les soldes tiers encore ouverts apparaissent sur le même écran.
          Sur une ligne en retard, le logiciel propose Relancer, puis
          Finaliser la relance ou Régler. Le formulaire reprend le tiers,
          le montant, la devise, le projet, la ligne, la date et les jours
          de retard. Un règlement est bloqué si la trésorerie est
          insuffisante ou si le montant dépasse le solde ouvert. Rien n’est
          envoyé. Aucune pièce n’est écrite sans confirmation.
        </p>
      </>
    ),
  },
  {
    id: "saisie",
    titre: "Comment saisir une écriture ?",
    corps: (
      <>
        <ol>
          <li>
            Ouvrir{" "}
            <Link href="/saisie-assistee">Saisie des écritures</Link> (rôles
            Ordonnateur, Validateur ou Préparateur).
          </li>
          <li>
            Choisir d’abord une porte : Achats à crédit, Sortie, Entrée,
            Interne ou Report. La porte filtre les comptes et le parcours.
            Le journal suit la pièce, sans devenir l’écran d’entrée.
            Achats à crédit n’est pas une sortie de trésorerie.
            Sortie sert à régler un paiement. Entrée sert à recevoir des
            fonds, en choisissant le compte par son nom.
            Interne garde les comptes du plan autorisé. Report est réservé
            au Validateur. Sous le
            formulaire, Convertir dollars et francs, et Clôture restent
            repliés.
            Ajouter une ligne
            conserve comptes, montants, libellé, date et axes, et
            ajoute une autre contrepartie et un autre compte de
            trésorerie. Les lignes ajoutées n’ont pas de devise à choisir :
            elles suivent la devise de la pièce et le mode de règlement
            en devises.
            Une ligne vide ne bloque pas si la pièce est
            déjà équilibrée. Si la pièce n’est pas équilibrée, le montant
            manquant s’affiche avec la devise. Sur une trésorerie
            bi-devises, la devise de la somme choisit le solde USD ou
            CDF.
          </li>
          <li>
            Pas de conversion automatique à la saisie. Convertir des dollars
            et des francs est une pièce séparée, au{" "}
            <strong>cours fixé par la direction</strong> dans{" "}
            <Link href="/parametres-change">Taux de change</Link> (non
            éditable à la saisie). La pièce cède une devise et reçoit
            l&apos;autre sur le même compte de banque, de caisse ou de mobile
            money. Elle s&apos;équilibre en francs. Elle n&apos;enregistre ni
            gain ni perte.
          </li>
          <li>
            Enregistrer : l&apos;écriture est équilibrée automatiquement. Sur
            Windows / Android hors ligne, elle part en file sync puis remonte
            dès que le réseau revient. Aucun autre menu (RH, projets, taux de
            change, API) ne poste une écriture.
          </li>
          <li>
            Salaires : préparer et valider dans RH, saisir la pièce dans cette
            saisie, puis lier l&apos;écriture aux paiements.
          </li>
        </ol>
      </>
    ),
  },
  {
    id: "saisie-assistee",
    titre: "Comment utiliser la saisie des écritures ?",
    corps: (
      <>
        <p>
          Menu <Link href="/saisie-assistee">Saisie des écritures</Link> :
          brouillard, modèles d’écritures, abonnements comptables, saisie
          par lot et propositions depuis le relevé bancaire. On peut saisir
          une pièce directement au brouillard, reprendre un modèle, préparer
          les échéances dues, coller un lot, ou proposer une ligne de relevé.
          Une pièce reste au brouillard tant qu’elle n’est pas validée.
          Au brouillard, une pièce jointe ou un motif d’absence est demandé.
          Une pièce déjà présente, même date, même journal, même libellé et
          même montant, est signalée avant d’être placée une seconde fois.
          Une extourne se prépare au brouillard, sans toucher aux livres
          tant qu’elle n’est pas validée.
          Chaque devise USD ou CDF s’équilibre seule, sans conversion.
          Les journaux s’affichent avec leur code réel. Un journal créé
          ensuite apparaît dans la même porte.
        </p>
      </>
    ),
  },
  {
    id: "lettrage-comptes",
    titre: "Comment lettrer un compte du plan ?",
    corps: (
      <>
        <p>
          Menu <Link href="/lettrage-comptes">Lettrage des comptes</Link> :
          choisir un compte, puis lettrer ses mouvements à la main, proposer
          un pré-lettrage, ou proposer les rapprochements. USD avec USD, CDF
          avec CDF, sans conversion. Le pré-lettrage reste provisoire tant
          qu’il n’est pas passé en lettrage définitif. Un écart de règlement
          dans la même devise, sous le seuil, peut proposer une écriture
          d’écart. Rien n’est lettré tant que les rapprochements cochés ne
          sont pas validés. Le lettrage des tiers reste dans{" "}
          <Link href="/auxiliaire">Auxiliaire</Link>. Depuis le{" "}
          <Link href="/grand-livre">grand livre</Link>, un compte ouvert
          peut aussi ouvrir ce lettrage.
        </p>
      </>
    ),
  },
  {
    id: "relances",
    titre: "Comment suivre les relances des tiers ?",
    corps: (
      <>
        <p>
          Le menu <Link href="/relances">Relances</Link> ouvre le même
          suivi que <Link href="/echeances">Échéances et retards</Link>,
          à la liste des soldes tiers encore ouverts. USD et CDF restent
          séparés. Un solde ancien de 30 jours ou plus propose de relancer.
          Le texte est préparé, puis finalisé sans envoi. Si un règlement
          est nécessaire, la saisie s’ouvre préremplie et attend la
          confirmation.
        </p>
      </>
    ),
  },
  {
    id: "etats-suivi",
    titre: "Comment lire les états de suivi ?",
    corps: (
      <>
        <p>
          Menu <Link href="/etats-suivi">États de suivi</Link> : grand livre
          des tiers, balance des tiers, balance âgée, échéancier,
          justificatif de solde et soldes par projet. Les mouvements du
          tiers ou de son compte collectif sont repris, lorsque ce compte
          n’est utilisé que par ce tiers. USD et CDF restent
          séparés. L’écran n’écrit aucune pièce et ne lettre rien. La
          balance âgée range les montants encore ouverts selon l’âge de la
          date d’échéance, lorsqu’une échéance ouverte est liée à
          l’écriture, sinon selon la date d’écriture. Les remises à zéro de
          trésorerie restent hors de la balance âgée et de l’échéancier.
        </p>
      </>
    ),
  },
  {
    id: "statistiques",
    titre: "Où voir les statistiques et évolutions de projet ?",
    corps: (
      <>
        <p>
          Menu{" "}
          <Link href="/statistiques">Statistiques et évolutions</Link> :
          graphiques et tableaux pour l’évaluation de projet. Les montants
          sortent uniquement des écritures comptabilisées (ressources
          reçues, dépenses, fonds disponibles, exécution budgétaire). USD
          puis CDF natifs, sans conversion. Filtres : exercice, période et
          projet. Les tableaux se trient par clic sur le titre de colonne.
        </p>
      </>
    ),
  },
  {
    id: "cloture-exercice",
    titre: "Comment clôturer l’exercice ?",
    corps: (
      <>
        <p>
          Menu <Link href="/cloture-exercice">Clôture d’exercice</Link> :
          la clôture des devises suit le chapitre 22, puis
          clôturer les journaux (plus aucune pièce ensuite), puis
          lire l’assistant de reports à-nouveaux, puis ouvrir l’exercice
          suivant avec ces reports. Chaque report garde le projet d’origine.
          Les soldes USD restent en USD, les soldes CDF restent en CDF.
          Les reports gardent les quantités natives. Après une conversion, ils
          s’équilibrent en contrevaleur CDF. Référentiel SYCEBNL :
          pas de FEC ni de liasse française.
          Le volet Clôture de la saisie reste une pièce de fonds, distincte
          de cette clôture d’exercice. Les journaux portent un code court
          et leur nom : BQ Banque, CA Caisse, MM Mobile Money, OD Opérations
          diverses, AN Reports à-nouveaux, plus tout journal créé ensuite.
          Réservé à l’Ordonnateur et au Validateur.
        </p>
        <p>
          La clôture de projet se fait dans{" "}
          <Link href="/parametres-projets">Paramètres → Projets</Link>, avec
          les dates, la préparation, la prorogation et le suivi. Elle lit les
          soldes du projet, USD puis CDF, et produit le rapport d’exécution
          en dépenses et produits. Ce rapport reste consultable, exportable
          et imprimable. S’il reste des fonds non utilisés, l’ordonnateur
          choisit le retour au bailleur, la réaffectation aux fonds propres
          avec accord du bailleur, ou le transfert vers un autre projet.
          Sans reliquat, aucun choix n’est exigé. Un projet clos n’accepte
          plus d’écriture. La consultation reste ouverte. La clôture
          d’exercice reste distincte.
        </p>
      </>
    ),
  },
  {
    id: "fonds-tiers",
    titre: "Comment saisir les fonds reçus (subventions, dons, prêts) ?",
    corps: (
      <>
        <ol>
          <li>
            Menu Saisie →{" "}
            <Link href="/saisie-assistee">Saisie des écritures</Link>, porte
            Entrée, geste Recevoir des fonds. Choisir le compte par son nom.
          </li>
          <li>
            Les fonds arrivent sur <strong>Caisse en monnaie nationale</strong>{" "}
            (<strong>571000</strong>), <strong>Banques locales</strong> (
            <strong>521000</strong>) ou{" "}
            <strong>Monnaie électronique – téléphone portable</strong> (
            <strong>552000</strong>).
          </li>
          <li>
            Pour un projet de développement, choisir{" "}
            <strong>Fonds affectés aux investissements</strong> (
            <strong>162000</strong> à <strong>164000</strong>) ou{" "}
            <strong>Fonds d’administration</strong> (<strong>462000</strong> à{" "}
            <strong>464000</strong>), selon la destination. À l’emploi, les
            fonds d’administration passent en produit. Les autres ressources
            restent des produits selon leur nature.{" "}
            <strong>Cotisations des adhérents</strong> (
            <strong>701000</strong>) et <strong>Profits sur créances</strong> (
            <strong>751000</strong>) ne reçoivent plus de fonds. Le libellé
            officiel et le numéro restent affichés.
            Les produits (cl. 7) ne se saisissent <strong>pas au débit</strong>{" "}
            — sinon le solde d’exploitation devient déficitaire.
          </li>
          <li>
            N° de pièce / justificatif obligatoire sur les journaux de
            trésorerie.
          </li>
          <li>
            Avance logisticien : D <strong>409100</strong> / C caisse ; retour :
            D charge (+ D caisse si solde rendu) / C 409100 — même saisie
            d&apos;écritures.
          </li>
        </ol>
      </>
    ),
  },
  {
    id: "sync",
    titre: "Comment fonctionne la synchronisation ?",
    corps: (
      <>
        <ul>
          <li>
            <strong>Premier login</strong> : Internet obligatoire pour valider
            le compte (web, Windows ou Android).
          </li>
          <li>
            Ensuite vous travaillez sur le cache local hors ligne (Windows /
            Android).
          </li>
          <li>
            La sync est <strong>automatique</strong> au retour du réseau — pas
            de bouton « Synchroniser ».
          </li>
          <li>
            Sans réseau durable : export du jour (Windows · Fichier → Exporter
            le jour) pour un collègue qui importera puis synchronisera.
          </li>
          <li>
            Les droits de rôle s&apos;appliquent aussi hors ligne : une action
            refusée l&apos;est avant le sync serveur.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "gmail",
    titre: "Comment s’inscrire (Gmail ou UNESCO) ?",
    corps: (
      <>
        <ol>
          <li>
            Sur la page de connexion, deux chemins :{" "}
            <strong>Gmail</strong> (Google) ou <strong>UNESCO</strong> (code
            secret envoyé à une adresse <strong>@unesco.org</strong>). Les
            comptes démo login/mot de passe restent disponibles.
          </li>
          <li>
            UNESCO : après saisie de l’e-mail, un code à 6 chiffres arrive dans
            la boîte ; la validation du code crée la demande ou ouvre la
            session si le compte est déjà actif. Nouveau compte →{" "}
            <strong>en attente</strong> jusqu’à l’Ordonnateur.
          </li>
          <li>
            Gmail : « Continuer avec Google ». Nouveau compte →{" "}
            <strong>en attente</strong> (non opérationnel).
          </li>
          <li>
            L&apos;Ordonnateur ouvre{" "}
            <Link href="/utilisateurs">Droits / utilisateurs</Link> → section{" "}
            <strong>Demandes d&apos;enregistrement</strong>.
          </li>
          <li>
            Il choisit un des 5 niveaux (Ordonnateur, Validateur, Préparateur,
            Vérificateur, Lecteur) puis clique <strong>Valider</strong>.
          </li>
          <li>
            Après validation, la personne se reconnecte (Gmail ou UNESCO) et
            accède aux fonctions de son rôle.
          </li>
        </ol>
      </>
    ),
  },
  {
    id: "roles",
    titre: "Que peut faire chaque rôle ?",
    corps: (
      <>
        <p>
          Cinq comptes nominatifs (plafond DAO). Chaque utilisateur a un seul
          rôle. L&apos;Ordonnateur peut changer un rôle et valider les demandes
          Gmail dans <Link href="/utilisateurs">Droits / utilisateurs</Link>.
        </p>
        <p>
          Le budget prévisionnel est paramétré par l&apos;Ordonnateur ou le
          Validateur ; il ne bloque jamais la saisie d&apos;écritures.
        </p>
      </>
    ),
  },
  {
    id: "etats",
    titre: "Quels états financiers SYCEBNL ?",
    corps: (
      <>
        <ol>
          <li>
            <Link href="/etats?type=emplois-ressources">Emplois–ressources</Link>
          </li>
          <li>
            <Link href="/etats?type=execution-budgetaire">
              Exécution budgétaire
            </Link>{" "}
            (paramétrer le{" "}
            <Link href="/parametres-budget">budget prévisionnel</Link>)
          </li>
          <li>
            <Link href="/etats?type=reco-tresorerie">
              Réconciliation de trésorerie
            </Link>{" "}
            (classe 5)
          </li>
          <li>
            <Link href="/etats?type=bilan">Bilan</Link>
          </li>
          <li>
            <Link href="/etats?type=compte-exploitation">
              Compte d&apos;exploitation
            </Link>{" "}
            (hors amortissements / dépréciations ; solde des opérations attendu
            = 0)
          </li>
        </ol>
        <p>
          Tout voir : <Link href="/etats?type=tout">/etats?type=tout</Link> ·
          exports CSV dans <Link href="/export">Export</Link>.
        </p>
      </>
    ),
  },
  {
    id: "projets",
    titre: "Comment ajouter un projet ?",
    corps: (
      <>
        <p>
          Menu{" "}
          <Link href="/parametres-projets">Paramètres → Projets</Link> :
          créer un code, un libellé, cocher Actif, et saisir la date
          d’ouverture, le début de préparation, le début d’exécution et la
          date de fin. La préparation commence au plus tôt à l’ouverture et
          se termine au début d’exécution. Avant l’exécution, les fonds
          peuvent être reçus et seules les dépenses de préparation sont
          permises. Une dépense d’exécution est refusée avant le début
          d’exécution. À partir de l’exécution, les dépenses de préparation
          sont refusées et les dépenses d’exécution sont permises dans la
          période. La prorogation n’est possible que tant que le jour
          n’a pas dépassé la date de fin. Les projets actifs apparaissent
          ensuite à la saisie, au budget et dans les filtres des états. Un
          projet clos n’apparaît plus à la saisie ; sa consultation reste
          ouverte. La clôture du projet se fait sur le même écran, pas dans
          un menu séparé. Le code seed <strong>PRJ-DN03</strong> (DINAC) est protégé.
        </p>
      </>
    ),
  },
  {
    id: "windows-choix",
    titre: "Pourquoi le dialogue Windows / web revient-il ?",
    corps: (
      <>
        <p>
          Sur Windows, la page de connexion peut proposer : rester sur le web,
          ouvrir l&apos;application, ou télécharger la mise à jour. Ce dialogue
          (et la sonde d&apos;ouverture de l&apos;app) ne revient pas tant que
          votre choix est actif : <strong>même session navigateur</strong> et{" "}
          <strong>moins de 24 heures</strong>.
        </p>
        <ul>
          <li>
            Après 24 h, ou si vous fermez le navigateur (nouvelle session), le
            choix est à refaire.
          </li>
          <li>
            Le bouton « Revoir le choix » réaffiche immédiatement le dialogue.
          </li>
          <li>
            SmartScreen peut signaler « éditeur inconnu » sans certificat EV —
            l&apos;installateur reste celui de Stick RDC (GitHub Releases).
          </li>
        </ul>
      </>
    ),
  },
] as const;

export default async function AidePage() {
  const user = await getCurrentUser();
  const monRole: Role | null = user?.role ?? null;

  return (
    <AppFrame>
      <h1>Guide / FAQ</h1>
      <p className="page-sub">
        Parcours DINAC — saisie, sync, rôles, états. Pas d&apos;assistant IA :
        réponses figées à partir des guides de rôles et de la documentation
        produit.
      </p>

      {FAQ.map((f) => (
        <div key={f.id} className="panel" id={f.id}>
          <h2>{f.titre}</h2>
          <div className="aide-faq-body">{f.corps}</div>
          {f.id === "roles" ? (
            <div className="role-guides" style={{ marginTop: "0.75rem" }}>
              {ROLES.map((role) => {
                const g = ROLE_GUIDES[role];
                const mine = role === monRole;
                return (
                  <div
                    key={role}
                    className={`role-card${mine ? " role-card-me" : ""}`}
                  >
                    <h3>
                      {ROLE_LABELS[role]}
                      <span className="badge">{role}</span>
                      {mine ? <span className="badge">vous</span> : null}
                    </h3>
                    <p>{g.resume}</p>
                    <div className="role-cols">
                      <div>
                        <strong>Peut</strong>
                        <ul>
                          {g.peut.map((x) => (
                            <li key={x}>{x}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <strong>Ne peut pas</strong>
                        <ul>
                          {g.nePeutPas.map((x) => (
                            <li key={x}>{x}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ))}

      <div className="panel muted">
        <p style={{ marginBottom: 0 }}>
          Applications natives :{" "}
          <Link href="/#apps">téléchargements Windows / Android</Link> · support
          STICK RDC — sans mots de passe dans cette page.
        </p>
      </div>
    </AppFrame>
  );
}
