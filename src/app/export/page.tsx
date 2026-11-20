import { AppFrame } from "@/components/AppFrame";
import { StubModule } from "@/components/StubModule";

export default async function ExportPage() {
  return (
    <AppFrame>
      <StubModule
        titre="Export"
        description="Export CSV / dump et procédure de restitution des données — prochaine livraison."
      />
    </AppFrame>
  );
}
