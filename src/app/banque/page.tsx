import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { StubModule } from "@/components/StubModule";

export default async function BanquePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <AppShell user={user}>
      <StubModule
        numero={7}
        titre="Rapprochement bancaire"
        description="Table comptes_bancaires prête ; pointage relevés vs écritures ensuite."
      />
    </AppShell>
  );
}
