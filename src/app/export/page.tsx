import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { StubModule } from "@/components/StubModule";

export default async function ExportPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <AppShell user={user}>
      <StubModule
        numero={11}
        titre="Export des données"
        description="Export CSV/SQL des comptes et écritures prévu ; propriété des données = DINAC."
      />
    </AppShell>
  );
}
