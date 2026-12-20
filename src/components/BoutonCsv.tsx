"use client";

function echapper(valeur: string | number | null | undefined) {
  let texte = valeur == null ? "" : String(valeur);
  if (typeof valeur === "string" && /^[=+\-@]/.test(texte.trim())) {
    texte = `'${texte}`;
  }
  if (/[;"\n\r]/.test(texte)) return `"${texte.replace(/"/g, '""')}"`;
  return texte;
}

export function BoutonCsv({
  label = "Exporter CSV",
  nomFichier,
  entetes,
  lignes,
}: {
  label?: string;
  nomFichier: string;
  entetes: string[];
  lignes: Array<Array<string | number | null | undefined>>;
}) {
  return (
    <button
      type="button"
      className="btn secondary no-print"
      onClick={() => {
        const csv = [entetes, ...lignes]
          .map((ligne) => ligne.map(echapper).join(";"))
          .join("\r\n");
        const blob = new Blob(["\uFEFF" + csv], {
          type: "text/csv;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const lien = document.createElement("a");
        lien.href = url;
        lien.download = nomFichier;
        lien.click();
        URL.revokeObjectURL(url);
      }}
    >
      {label}
    </button>
  );
}
