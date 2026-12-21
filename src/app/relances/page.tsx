import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Relances reste un raccourci vers le suivi unique Échéances et retards. */
export default function RelancesPage() {
  redirect("/echeances#soldes-tiers");
}
