import { AppFrame } from "@/components/AppFrame";
import { StubModule } from "@/components/StubModule";

export default async function AuxiliairePage() {
  return (
    <AppFrame>
      <StubModule
        titre="Auxiliaire (tiers)"
        description="Fiches fournisseurs / clients et lettrage simple seront livrés ensuite. La table tiers est déjà créée en base."
      />
    </AppFrame>
  );
}
