import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { StubModule } from "@/components/StubModule";
import { query } from "@/lib/db";

export default async function JournauxPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const journaux = await query<{
    code: string;
    libelle: string;
    type_journal: string;
  }>(`SELECT code, libelle, type_journal FROM journaux ORDER BY code`);

  return (
    <AppShell user={user}>
      <StubModule
        numero={3}
        titre="Journaux"
        description="Consultation minimale des journaux paramétrés ; écrans de filtrage par journal à venir."
      />
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Libellé</th>
              <th>Type</th>
            </tr>
          </thead>
          <tbody>
            {journaux.rows.map((j) => (
              <tr key={j.code}>
                <td>{j.code}</td>
                <td>{j.libelle}</td>
                <td>{j.type_journal}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
