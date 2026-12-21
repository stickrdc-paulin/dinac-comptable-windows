import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { listAxes } from "@/lib/axes";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { listEcheancesSuivi } from "@/lib/echeances-db";
import { getExerciceCourant } from "@/lib/exercice";
import { canSaisirEcritures } from "@/lib/roles";
import { EcheancesClient } from "./EcheancesClient";

export const dynamic = "force-dynamic";

export default async function EcheancesPage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const exercice = await getExerciceCourant();
  const [suivi, axes] = await Promise.all([
    listEcheancesSuivi(exercice?.id || null),
    listAxes({ actifsSeuls: true }),
  ]);

  return (
    <AppFrame>
      <h1>Échéances et retards</h1>
      <p className="page-sub">
        Programmer une échéance, un rappel, un intérêt ou une pénalité.
        L’écriture n’est portée au bilan que lorsque c’est dû. Principal,
        intérêts et pénalités restent séparés. Comptes du plan uniquement.
        Même suivi pour les salaires, abonnements et fournisseurs déjà
        budgétisés. Un achat à crédit porte sa date d’échéance pour le
        suivi des paiements. Une échéance payée ou soldée sort des retards.
        Un achat déjà présent sans date reste visible, avec « Échéance à
        préciser », sans date inventée. CDF et USD restent séparés ; l’USD
        s’affiche avant le CDF, avec la devise à côté du montant.
      </p>
      <EcheancesClient
        initial={{
          ...suivi,
          comptes: suivi.comptes.map((c) => ({
            id: c.id,
            numero: c.numero,
            libelle: c.libelle || "",
          })),
        }}
        axes={axes
          .filter((a) => a.type_axe === "projet")
          .map((a) => ({ id: a.id, code: a.code, libelle: a.libelle }))}
        canWrite={user ? canSaisirEcritures(user.role) : false}
      />
    </AppFrame>
  );
}
