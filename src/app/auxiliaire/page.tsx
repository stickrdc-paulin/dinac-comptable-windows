import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { StubModule } from "@/components/StubModule";

export default async function AuxiliairePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <AppShell user={user}>
      <StubModule
        numero={6}
        titre="Comptabilité auxiliaire"
        description="Table tiers déjà créée ; CRUD fournisseurs / clients à venir."
      />
    </AppShell>
  );
}
