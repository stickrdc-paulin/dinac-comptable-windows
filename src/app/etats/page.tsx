import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { StubModule } from "@/components/StubModule";

export default async function EtatsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <AppShell user={user}>
      <StubModule
        numero={8}
        titre="États financiers"
        description="Formats à valider avec la DINAC à la commande / recette."
      />
    </AppShell>
  );
}
