import { AppFrame } from "@/components/AppFrame";
import { StubModule } from "@/components/StubModule";

export default async function BanquePage() {
  return (
    <AppFrame>
      <StubModule
        titre="Rapprochement bancaire"
        description="Import de relevé et pointage des écritures bancaires — prochaine livraison."
      />
    </AppFrame>
  );
}
