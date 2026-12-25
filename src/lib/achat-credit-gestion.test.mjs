/**
 * Achat à crédit : refus de gestion, sans ouverture de change.
 * Run: node --import ./scripts/register-ts-resolve.mjs --test src/lib/achat-credit-gestion.test.mjs
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pieceEstAchatCredit } from "./achat-credit-echeance.ts";
import {
  messageLigneComptesIncompatibles,
  pieceCorrespondPrefixeLigne,
} from "./budget-saisie-regles.ts";
import {
  montantsReglementAuto,
  ouvrirChangeSurPiece,
  piecePortePositionsChange,
} from "./change-auto.ts";
import { refusEcriturePeriodeProjet } from "./projet-periode.ts";
import {
  controlerFondsProjetApresPiece,
  impactPieceFondsProjet,
} from "./projet-fonds-regles.ts";
import { proposerLigneDepense } from "./relances-suivi.ts";
import { refusAchatCredit } from "./saisie-journal.ts";

const comptesAchat = [
  { id: "601", numero: "601000", classe: 6 },
  { id: "641", numero: "641000", classe: 6 },
  { id: "401", numero: "401000", classe: 4 },
  { id: "521", numero: "521000", classe: 5 },
  { id: "478100", numero: "478100", classe: 4 },
  { id: "478200", numero: "478200", classe: 4 },
];

const comptesChange = new Map(
  comptesAchat.map((c) => [c.id, { id: c.id, numero: c.numero, classe: c.classe }])
);

const comptesImpact = new Map(
  comptesAchat.map((c) => [c.id, { numero: c.numero, classe: c.classe }])
);

const projet = {
  code: "PRJ-DN03",
  dateOuverture: "2026-01-01",
  dateDebutPreparation: "2026-01-15",
  dateDebutExecution: "2026-03-01",
  dateFin: "2026-12-31",
  clos: false,
};

function soldesProjet(natif) {
  return {
    prj: {
      axeId: "prj",
      fondsDecaisses: natif.recusCdf,
      fondsUtilises: natif.utilisesCdf,
      fondsDisponible: natif.disponibleCdf,
      sourceDecaisses: "ecritures",
      devise: "CDF",
      natif,
    },
  };
}

const achatCdf = [
  { compteId: "601", debit: 230000, credit: 0, devise: "CDF" },
  { compteId: "401", debit: 0, credit: 230000, devise: "CDF" },
];

describe("achat à crédit : refus de gestion", () => {
  it("refuse une ligne incompatible et une pièce mixte", () => {
    assert.equal(
      pieceCorrespondPrefixeLigne(["641000", "401000"], "601"),
      false
    );
    assert.match(
      String(
        messageLigneComptesIncompatibles({
          code: "ACH",
          libelle: "Achats",
          prefixe: "601",
          comptes: ["641000", "401000"],
        })
      ),
      /641000/
    );
    assert.equal(
      pieceCorrespondPrefixeLigne(["601000", "641000", "401000"], "601"),
      false
    );
    assert.match(
      String(
        messageLigneComptesIncompatibles({
          code: "ACH",
          libelle: "Achats",
          prefixe: "601",
          comptes: ["601000", "641000", "401000"],
        })
      ),
      /641000/
    );
    assert.match(
      String(
        refusAchatCredit(
          [
            { compteId: "601", debit: 100, credit: 0, devise: "USD" },
            { compteId: "401", debit: 0, credit: 100, devise: "CDF" },
          ],
          comptesAchat
        )
      ),
      /USD et CDF/
    );
  });

  it("constate un achat CDF avant les fonds sans bouger le disponible, sous plafond autorisé", () => {
    const impact = impactPieceFondsProjet(achatCdf, comptesImpact, "prj");
    assert.equal(impact.prj.deltaUtilisesCdf, 0);
    assert.equal(impact.prj.deltaUtilisesUsd, 0);
    assert.equal(impact.prj.deltaRecusCdf, 0);
    const check = controlerFondsProjetApresPiece({
      soldesAvant: soldesProjet({
        recusCdf: 0,
        recusUsd: 1000,
        utilisesCdf: 0,
        utilisesUsd: 0,
        disponibleCdf: 0,
        disponibleUsd: 1000,
      }),
      impact,
    });
    assert.equal(check.ok, true);
  });

  it("refuse une dépense hors période et un projet clos", () => {
    assert.equal(
      refusEcriturePeriodeProjet({
        projet,
        dateEcriture: "2026-02-10",
        nature: "depense",
        phaseLigne: "execution",
        aujourdhui: "2026-02-10",
      }),
      "DEPENSE_EXECUTION_AVANT_DEBUT:PRJ-DN03:2026-03-01"
    );
    assert.equal(
      refusEcriturePeriodeProjet({
        projet,
        dateEcriture: "2027-01-02",
        nature: "depense",
        phaseLigne: "execution",
        aujourdhui: "2026-12-20",
      }),
      "DATE_HORS_PERIODE_PROJET:PRJ-DN03:2026-01-01:2026-12-31"
    );
    assert.equal(
      refusEcriturePeriodeProjet({
        projet: { ...projet, clos: true },
        dateEcriture: "2026-06-01",
        nature: "depense",
        phaseLigne: "execution",
        aujourdhui: "2026-06-01",
      }),
      "PROJET_CLOS:PRJ-DN03"
    );
  });

  it("n’ouvre pas de change : ce n’est pas une sortie de trésorerie", () => {
    assert.equal(pieceEstAchatCredit(achatCdf, comptesAchat), true);
    assert.equal(refusAchatCredit(achatCdf, comptesAchat), null);
    const ouvert = ouvrirChangeSurPiece({
      lignes: achatCdf,
      comptesById: comptesChange,
      compteChangeUsdId: "478100",
      compteChangeCdfId: "478200",
      tauxDirectionUsd: 2300,
      soldeTresoCdf: 0,
      soldeTresoUsd: 1000,
      disponibleProjetCdf: 0,
      disponibleProjetUsd: 1000,
    });
    assert.equal(ouvert.ouvert, false);
    assert.equal(piecePortePositionsChange(ouvert.lignes, comptesChange), false);
    assert.deepEqual(
      ouvert.lignes.map((l) => l.compteId),
      ["601", "401"]
    );
  });
});

describe("achat à crédit : parcours accepté puis règlement", () => {
  it("accepte 601/401 sur ACH si les fonds CDF de la charge suffisent", () => {
    assert.equal(
      messageLigneComptesIncompatibles({
        code: "ACH",
        libelle: "Achats",
        prefixe: "601",
        comptes: ["601000", "401000"],
      }),
      null
    );
    const impact = impactPieceFondsProjet(achatCdf, comptesImpact, "prj");
    const check = controlerFondsProjetApresPiece({
      soldesAvant: soldesProjet({
        recusCdf: 230000,
        recusUsd: 0,
        utilisesCdf: 0,
        utilisesUsd: 0,
        disponibleCdf: 230000,
        disponibleUsd: 0,
      }),
      impact,
    });
    assert.equal(check.ok, true);
    assert.equal(
      refusEcriturePeriodeProjet({
        projet,
        dateEcriture: "2026-06-01",
        nature: "depense",
        phaseLigne: "execution",
        aujourdhui: "2026-06-01",
      }),
      null
    );
  });

  it("le règlement garde la ligne de l’achat et n’ouvre le change que si la trésorerie est dans l’autre devise", () => {
    const ligne = proposerLigneDepense({
      ligneOrigineId: "ach",
      projetId: "prj",
      prefixeCharge: "601",
      lignes: [
        {
          id: "ach",
          code: "ACH",
          libelle: "Achats",
          compte_prefixe: "601",
          axe_projet_id: "prj",
          type_ligne: "depense",
          actif: true,
        },
        {
          id: "pers",
          code: "PERS",
          libelle: "Personnel",
          compte_prefixe: "641",
          axe_projet_id: "prj",
          type_ligne: "depense",
          actif: true,
        },
      ],
    });
    assert.equal(ligne?.id, "ach");
    assert.equal(
      pieceCorrespondPrefixeLigne(["401000", "521000"], "601"),
      true
    );

    const memeDevise = montantsReglementAuto({
      sens: "PAIEMENT",
      deviseObligation: "CDF",
      montantObligation: 230000,
      tauxDirectionUsd: 2300,
      soldeTresoCdf: 230000,
      soldeTresoUsd: 0,
      disponibleProjetCdf: 0,
      disponibleProjetUsd: 1000,
      controlerFondsProjet: false,
    });
    assert.equal(memeDevise.ouvertAuto, false);
    assert.equal(memeDevise.montantCdf, 230000);
    assert.equal(memeDevise.montantUsd, 0);

    const autreDevise = montantsReglementAuto({
      sens: "PAIEMENT",
      deviseObligation: "CDF",
      montantObligation: 230000,
      tauxDirectionUsd: 2300,
      soldeTresoCdf: 0,
      soldeTresoUsd: 200,
      disponibleProjetCdf: 0,
      disponibleProjetUsd: 1000,
      controlerFondsProjet: false,
    });
    assert.equal(autreDevise.ouvertAuto, false);
    assert.equal(autreDevise.montantCdf, 230000);
    assert.equal(autreDevise.montantUsd, 0);

    const reglement = [
      { compteId: "401", debit: 230000, credit: 0, devise: "CDF" },
      { compteId: "521", debit: 0, credit: 230000, devise: "CDF" },
    ];
    const ouvertMeme = ouvrirChangeSurPiece({
      lignes: reglement,
      comptesById: comptesChange,
      compteChangeUsdId: "478100",
      compteChangeCdfId: "478200",
      tauxDirectionUsd: 2300,
      soldeTresoCdf: 230000,
      soldeTresoUsd: 0,
      disponibleProjetCdf: 0,
      disponibleProjetUsd: 0,
    });
    assert.equal(ouvertMeme.ouvert, false);

    const ouvertAutre = ouvrirChangeSurPiece({
      lignes: reglement,
      comptesById: comptesChange,
      compteChangeUsdId: "478100",
      compteChangeCdfId: "478200",
      tauxDirectionUsd: 2300,
      soldeTresoCdf: 0,
      soldeTresoUsd: 200,
      disponibleProjetCdf: 0,
      disponibleProjetUsd: 0,
    });
    assert.equal(ouvertAutre.ouvert, false);
    assert.equal(
      pieceCorrespondPrefixeLigne(["401000", "521000"], "601"),
      true
    );

    const impactReglement = impactPieceFondsProjet(
      ouvertAutre.lignes,
      comptesImpact,
      "prj"
    );
    assert.equal(impactReglement.prj.deltaUtilisesCdf, 230000);
    assert.equal(impactReglement.prj.deltaUtilisesUsd, 0);
    const sansFonds = controlerFondsProjetApresPiece({
      soldesAvant: soldesProjet({
        recusCdf: 0,
        recusUsd: 0,
        utilisesCdf: 0,
        utilisesUsd: 0,
        disponibleCdf: 0,
        disponibleUsd: 0,
      }),
      impact: impactReglement,
    });
    assert.equal(sansFonds.ok, false);
    const plafond = controlerFondsProjetApresPiece({
      soldesAvant: soldesProjet({
        recusCdf: 230000,
        recusUsd: 0,
        utilisesCdf: 0,
        utilisesUsd: 0,
        disponibleCdf: 230000,
        disponibleUsd: 0,
      }),
      impact: impactReglement,
    });
    assert.equal(plafond.ok, true);
  });
});
