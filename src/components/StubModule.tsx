/** Conservé pour compat ; tous les modules 1–11 sont opérationnels. */
export function StubModule({
  titre,
  description,
}: {
  titre: string;
  description: string;
  numero?: number;
}) {
  return (
    <>
      <h1>{titre}</h1>
      <div className="panel">
        <p>{description}</p>
      </div>
    </>
  );
}
