"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { alerteSousSmig, type RhSmig } from "@/lib/rh-smig";

type BaremeEchelon = {
  id: string;
  classification: string;
  echelon: string;
  libelle: string | null;
  salaire_base_jour: string | null;
  salaire_base_mois: string | null;
};

function money(v: number) {
  return v.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function ParametresRhClient({
  bareme: initialBareme,
  smig: initialSmig,
  canWrite,
}: {
  bareme: BaremeEchelon[];
  smig: RhSmig;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [bareme, setBareme] = useState(initialBareme);
  const [smig, setSmig] = useState(initialSmig);
  const [smigMois, setSmigMois] = useState(
    initialSmig.montantMois != null ? String(initialSmig.montantMois) : ""
  );
  const [smigJour, setSmigJour] = useState(
    initialSmig.montantJour != null ? String(initialSmig.montantJour) : ""
  );
  const [smigDevise, setSmigDevise] = useState(initialSmig.devise || "CDF");
  const [smigNotes, setSmigNotes] = useState(initialSmig.notes || "");
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");

  const alertesBareme = useMemo(() => {
    return bareme
      .map((b) => {
        const a = alerteSousSmig({
          baseJour:
            b.salaire_base_jour != null ? Number(b.salaire_base_jour) : null,
          baseMois:
            b.salaire_base_mois != null ? Number(b.salaire_base_mois) : null,
          smig,
        });
        return a
          ? { id: b.id, label: `${b.classification}${b.echelon}`, texte: a }
          : null;
      })
      .filter(Boolean) as { id: string; label: string; texte: string }[];
  }, [bareme, smig]);

  async function sauverSmig(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    setMsg("");
    const res = await fetch("/api/rh/smig", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        montantMois: smigMois === "" ? 0 : Number(smigMois),
        montantJour: smigJour === "" ? 0 : Number(smigJour),
        devise: smigDevise,
        notes: smigNotes || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Enregistrement SMIG impossible.");
      return;
    }
    setSmig(data.smig);
    setSmigMois(
      data.smig.montantMois != null ? String(data.smig.montantMois) : ""
    );
    setSmigJour(
      data.smig.montantJour != null ? String(data.smig.montantJour) : ""
    );
    setMsg(
      "SMIG enregistré — référence pour le barème et le contrôle des salaires."
    );
    router.refresh();
  }

  async function creerBareme(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setMsg("");
    const form = e.currentTarget;
    const fd = new FormData(form);
    const res = await fetch("/api/rh/bareme", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        classification: String(fd.get("classification") || ""),
        echelon: String(fd.get("echelon") || ""),
        libelle: String(fd.get("libelle") || "") || undefined,
        salaireBaseJour: fd.get("salaireBaseJour")
          ? Number(fd.get("salaireBaseJour"))
          : undefined,
        salaireBaseMois: fd.get("salaireBaseMois")
          ? Number(fd.get("salaireBaseMois"))
          : undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Barème refusé.");
      return;
    }
    if (data.echelon) {
      setBareme((prev) => {
        const rest = prev.filter(
          (b) =>
            !(
              b.classification === data.echelon.classification &&
              b.echelon === data.echelon.echelon
            )
        );
        return [...rest, data.echelon].sort(
          (a, b) =>
            a.classification.localeCompare(b.classification, "fr") ||
            a.echelon.localeCompare(b.echelon, "fr")
        );
      });
    }
    form.reset();
    setMsg("Échelon enregistré.");
    router.refresh();
  }

  return (
    <>
      {erreur ? <p className="error">{erreur}</p> : null}
      {msg ? <p className="okmsg">{msg}</p> : null}

      <div className="panel">
        <h2>SMIG</h2>
        <p className="muted">
          Salaire minimum interprofessionnel garanti — paramètre éditable.
          Sert de référence pour le barème et le contrôle des salaires. Les
          paiements se gèrent dans{" "}
          <Link href="/rh">RH — paiements salaires</Link>.
        </p>
        <div className="grid-form" style={{ marginBottom: "0.75rem" }}>
          <div>
            <strong>Consultation</strong>
            <p className="muted" style={{ margin: "0.25rem 0 0" }}>
              Mensuel :{" "}
              {smig.montantMois != null
                ? `${money(smig.montantMois)} ${smig.devise}`
                : "non défini"}
              <br />
              Journalier :{" "}
              {smig.montantJourEffectif != null
                ? `${money(smig.montantJourEffectif)} ${smig.devise}`
                : "non défini"}
              {smig.montantJour == null && smig.montantMois != null
                ? " (dérivé ÷ 26)"
                : ""}
              {smig.modifieLe ? (
                <>
                  <br />
                  Dernière mise à jour :{" "}
                  {smig.modifieLe.slice(0, 16).replace("T", " ")}
                </>
              ) : null}
            </p>
          </div>
        </div>
        {canWrite ? (
          <form className="grid-form" onSubmit={sauverSmig}>
            <label>
              SMIG mensuel
              <input
                className="num"
                inputMode="decimal"
                value={smigMois}
                onChange={(e) => setSmigMois(e.target.value)}
                placeholder="ex. 183950"
              />
            </label>
            <label>
              SMIG journalier (optionnel)
              <input
                className="num"
                inputMode="decimal"
                value={smigJour}
                onChange={(e) => setSmigJour(e.target.value)}
                placeholder="sinon mensuel ÷ 26"
              />
            </label>
            <label>
              Devise
              <select
                value={smigDevise}
                onChange={(e) => setSmigDevise(e.target.value)}
              >
                <option value="CDF">CDF</option>
                <option value="USD">USD</option>
              </select>
            </label>
            <label>
              Notes
              <input
                value={smigNotes}
                onChange={(e) => setSmigNotes(e.target.value)}
                placeholder="ex. décret / circulaire"
              />
            </label>
            <div className="actions">
              <button className="btn" type="submit">
                Enregistrer le SMIG
              </button>
            </div>
          </form>
        ) : (
          <p className="muted">Consultation seule — modification réservée RH.</p>
        )}
      </div>

      <div className="panel">
        <h2>Barème salarial</h2>
        <p className="muted">
          Classification / échelon → taux. Sur la fiche agent (section RH),
          choisir un échelon préremplit le salaire de base ; le taux reste
          ensuite modifiable manuellement.
        </p>
        {alertesBareme.length > 0 ? (
          <p className="error">
            Sous SMIG :{" "}
            {alertesBareme.map((a) => `${a.label} (${a.texte})`).join(" ; ")}
          </p>
        ) : smig.montantMois || smig.montantJourEffectif ? (
          <p className="okmsg">Aucun échelon sous le SMIG actuel.</p>
        ) : null}
        <table className="table">
          <thead>
            <tr>
              <th>Class.</th>
              <th>Échelon</th>
              <th>Libellé</th>
              <th>Base jour</th>
              <th>Base mois</th>
            </tr>
          </thead>
          <tbody>
            {bareme.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  Aucun échelon — ajoutez-en ci-dessous.
                </td>
              </tr>
            ) : (
              bareme.map((b) => (
                <tr key={b.id}>
                  <td>{b.classification}</td>
                  <td>{b.echelon}</td>
                  <td>{b.libelle || "—"}</td>
                  <td>
                    {b.salaire_base_jour != null
                      ? money(Number(b.salaire_base_jour))
                      : "—"}
                  </td>
                  <td>
                    {b.salaire_base_mois != null
                      ? money(Number(b.salaire_base_mois))
                      : "—"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {canWrite ? (
          <form
            className="grid-form"
            onSubmit={creerBareme}
            style={{ marginTop: "0.75rem" }}
          >
            <label>
              Classification
              <input name="classification" required placeholder="A" />
            </label>
            <label>
              Échelon
              <input name="echelon" required placeholder="1" />
            </label>
            <label>
              Libellé
              <input name="libelle" placeholder="Cadre A1" />
            </label>
            <label>
              Base / jour
              <input name="salaireBaseJour" type="number" step="0.01" min="0" />
            </label>
            <label>
              Base / mois
              <input name="salaireBaseMois" type="number" step="0.01" min="0" />
            </label>
            <div className="actions">
              <button className="btn" type="submit">
                Ajouter / maj échelon
              </button>
            </div>
          </form>
        ) : null}
      </div>

      <p className="muted">
        <Link href="/rh">→ Aller aux paiements salaires (RH)</Link>
      </p>
    </>
  );
}
