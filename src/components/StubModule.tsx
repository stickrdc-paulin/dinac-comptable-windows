import Link from "next/link";

export function StubModule({
  titre,
  description,
}: {
  titre: string;
  description: string;
  /** @deprecated numéros de module retirés de l’UI */
  numero?: number;
}) {
  return (
    <>
      <h1>{titre}</h1>
      <div className="panel">
        <p>
          <span className="badge warn">Prochaine livraison</span> {description}
        </p>
        <p className="muted">
          Déjà disponibles :{" "}
          <Link href="/plan-comptable">plan comptable</Link>,{" "}
          <Link href="/ecritures">saisie d&apos;écritures</Link>,{" "}
          <Link href="/journaux">journaux</Link>,{" "}
          <Link href="/grand-livre">grand livre</Link>,{" "}
          <Link href="/balance">balance</Link>.
        </p>
      </div>
    </>
  );
}
