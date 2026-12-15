"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  alerteSousSmig,
  isSmigDefined,
  salairesDepuisCoeff,
  type RhSmig,
} from "@/lib/rh-smig";

type BaremeEchelon = {
  id: string;
  classification: string;
  echelon: string;
  libelle: string | null;
  coeff_smig: string | null;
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
  const [convertirBareme, setConvertirBareme] = useState(true);
  const [coeff, setCoeff] = useState("1");
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");
  const smigOk = isSmigDefined(smig);

  const apercuCoeff = useMemo(() => {
    const c = Number(coeff);
    if (!(c > 0) || !smigOk) return null;
    return salairesDepuisCoeff(c, smig);
  }, [coeff, smig, smigOk]);

  const alertesBareme = useMemo(() => {
    return bareme
      .map((b) => {
        const a = alerteSousSmig({
          baseJour:
            b.salaire_base_jour != null ? Number(b.salaire_base_jour) : null,
          baseMois:
            b.salaire_base_mois != null ? Number(b.salaire_base_mois) : null,
          coeffSmig: b.coeff_smig != null ? Number(b.coeff_smig) : null,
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
        convertirBareme,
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
    const mig = data.migration;
    let extra = "";
    if (mig && (mig.convertis > 0 || mig.recalcules > 0)) {
      extra = ` Barème : ${mig.convertis} échelon(s) converti(s) en coefficients, ${mig.recalcules} recalculé(s).`;
    }
    setMsg(
      "SMIG enregistré — base de calcul du barème et contrôle des salaires." +
        extra
    );
    router.refresh();
  }

  async function creerBareme(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setMsg("");
    if (!smigOk) {
      setErreur("Enregistrez d’abord le SMIG avant de saisir le barème.");
      return;
    }
    const form = e.currentTarget;
    const fd = new FormData(form);
    const res = await fetch("/api/rh/bareme", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        classification: String(fd.get("classification") || ""),
        echelon: String(fd.get("echelon") || ""),
        libelle: String(fd.get("libelle") || "") || undefined,
        coeffSmig: Number(fd.get("coeffSmig") || coeff),
        forcerSousSmig: fd.get("forcerSousSmig") === "on",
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
    setCoeff("1");
    setMsg("Échelon enregistré (salaire = coefficient × SMIG).");
    router.refresh();
  }

  return (
    <>
      {erreur ? <p className="error">{erreur}</p> : null}
      {msg ? <p className="okmsg">{msg}</p> : null}

      <div className="panel">
        <h2>SMIG</h2>
        <p className="muted">
          Salaire minimum interprofessionnel garanti — <strong>base de calcul</strong>{" "}
          du barème. Journalier = saisie optionnelle, sinon mensuel ÷ 26. Les
          paiements se gèrent dans{" "}
          <Link href="/rh">RH — paiements salaires</Link>.
        </p>
        {!smigOk ? (
          <p className="error">
            SMIG non défini — aucun salaire inventé. Enregistrez le SMIG avant
            le barème ou la paie sur échelon.
          </p>
        ) : null}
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
                required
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
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.4rem",
                gridColumn: "1 / -1",
              }}
            >
              <input
                type="checkbox"
                checked={convertirBareme}
                onChange={(e) => setConvertirBareme(e.target.checked)}
              />
              Convertir / recalculer le barème (montants absolus → coefficients ×
              SMIG)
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
          Classification / échelon → <strong>coefficient × SMIG</strong>. Sur la
          fiche agent (RH), choisir un échelon préremplit le salaire calculé ;
          le taux reste ensuite modifiable.
        </p>
        {!smigOk ? (
          <p className="error">
            Barème verrouillé tant que le SMIG n’est pas enregistré. Les montants
            absolus historiques restent visibles mais ne sont pas recalculés.
          </p>
        ) : null}
        {alertesBareme.length > 0 ? (
          <p className="error">
            Sous SMIG :{" "}
            {alertesBareme.map((a) => `${a.label} (${a.texte})`).join(" ; ")}
          </p>
        ) : smigOk ? (
          <p className="okmsg">Aucun échelon sous le SMIG actuel.</p>
        ) : null}
        <table className="table">
          <thead>
            <tr>
              <th>Class.</th>
              <th>Échelon</th>
              <th>Libellé</th>
              <th>Coeff. SMIG</th>
              <th>Base jour</th>
              <th>Base mois</th>
            </tr>
          </thead>
          <tbody>
            {bareme.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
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
                    {b.coeff_smig != null
                      ? `${Number(b.coeff_smig).toLocaleString("fr-FR", {
                          maximumFractionDigits: 4,
                        })}×`
                      : smigOk
                        ? "à convertir"
                        : "—"}
                  </td>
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
              <input
                name="classification"
                required
                placeholder="A"
                disabled={!smigOk}
              />
            </label>
            <label>
              Échelon
              <input
                name="echelon"
                required
                placeholder="1"
                disabled={!smigOk}
              />
            </label>
            <label>
              Libellé
              <input
                name="libelle"
                placeholder="Cadre A1"
                disabled={!smigOk}
              />
            </label>
            <label>
              Coefficient × SMIG
              <input
                name="coeffSmig"
                type="number"
                step="0.0001"
                min="0.0001"
                required
                value={coeff}
                onChange={(e) => setCoeff(e.target.value)}
                disabled={!smigOk}
                placeholder="1 = SMIG"
              />
            </label>
            {apercuCoeff ? (
              <p className="muted" style={{ gridColumn: "1 / -1", margin: 0 }}>
                Aperçu : jour{" "}
                {apercuCoeff.baseJour != null
                  ? money(apercuCoeff.baseJour)
                  : "—"}{" "}
                · mois{" "}
                {apercuCoeff.baseMois != null
                  ? money(apercuCoeff.baseMois)
                  : "—"}{" "}
                {smig.devise}
              </p>
            ) : null}
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.4rem",
                gridColumn: "1 / -1",
              }}
            >
              <input
                type="checkbox"
                name="forcerSousSmig"
                disabled={!smigOk}
              />
              Autoriser exceptionnellement un coefficient &lt; 1 (sous SMIG)
            </label>
            <div className="actions">
              <button className="btn" type="submit" disabled={!smigOk}>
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
