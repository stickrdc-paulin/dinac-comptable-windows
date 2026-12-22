import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Ancienne adresse : la clôture de projet se fait désormais dans Paramètres → Projets. */
export default async function ClotureProjetPage({
  searchParams,
}: {
  searchParams: Promise<{ projet?: string; date?: string }>;
}) {
  const sp = await searchParams;
  const q = new URLSearchParams();
  if (sp.projet) q.set("projet", sp.projet);
  if (sp.date) q.set("date", sp.date);
  q.set("cloture", "1");
  redirect(`/parametres-projets?${q.toString()}#cloture-projet`);
}
