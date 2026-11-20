import Link from "next/link";

export function StubModule({
  numero,
  titre,
  description,
}: {
  numero: number;
  titre: string;
  description: string;
}) {
  return (
    <>
      <h1>
        Module {numero} — {titre}
      </h1>
      <div className="panel">
        <p>
          <span className="badge warn">Stub</span> Structure prête pour la
          prochaine tranche. {description}
        </p>
        <p className="muted">
          Modules déjà opérationnels :{" "}
          <Link href="/plan-comptable">plan comptable</Link>,{" "}
          <Link href="/ecritures">partie double</Link>,{" "}
          <Link href="/grand-livre">grand livre</Link>.
        </p>
      </div>
    </>
  );
}
