import { AppFrame } from "@/components/AppFrame";
import { StubModule } from "@/components/StubModule";

export default async function EtatsPage() {
  return (
    <AppFrame>
      <StubModule
        titre="États financiers"
        description="Formats d'états à valider avec la DINAC — prochaine livraison."
      />
    </AppFrame>
  );
}
