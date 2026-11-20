import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { StubModule } from "@/components/StubModule";

export default async function BalancePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <AppShell user={user}>
      <StubModule
        numero={5}
        titre="Balance"
        description="Agrégation débit/crédit par compte à brancher sur les écritures existantes."
      />
    </AppShell>
  );
}
