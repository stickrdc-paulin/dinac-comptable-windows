"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  alerteSousSmig,
  coeffDepuisMontantsAbsolus,
  isSmigDefined,
  salairesDepuisCoeff,
  type RhSmig,
} from "@/lib/rh-smig";
import type { RhComptesParams } from "@/lib/rh-comptes";

type BaremeEchelon = {
  id: string;
  classification: string;
  echelon: string;
  libelle: string | null;
  coeff_smig: string | null;
  salaire_base_jour: string | null;
  salaire_base_mois: string | null;
};

type CompteOpt = {
  id: string;
  numero: string;
  libelle: string;
  classe: number;
};

function money(v: number) {
  return v.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function resetFormFields() {
  return {
    classification: "",
    echelon: "",
    libelle: "",
    coeff: "1",
  };
}

export function ParametresRhClient({
  bareme: initialBareme,
  smig: initialSmig,
  rhComptes: initialRhComptes,
  comptes,
  canWrite,
}: {
  bareme: BaremeEchelon[];
  smig: RhSmig;
  rhComptes: RhComptesParams;
  comptes: CompteOpt[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [bareme, setBareme] = useState(initialBareme);
  const [smig, setSmig] = useState(initialSmig);
  const [compteTreso, setCompteTreso] = useState(
    initialRhComptes.compteTresorerieSalairesId || ""
  );
  const [compteCharge, setCompteCharge] = useState(
    initialRhComptes.compteChargeSalairesId || ""
  );
  const [compteAPayer, setCompteAPayer] = useState(
    initialRhComptes.compteSalairesAPayerId || ""
  );
  const [smigMois, setSmigMois] = useState(
    initialSmig.montantMois != null ? String(initialSmig.montantMois) : ""
  );
  const [smigJour, setSmigJour] = useState(
    initialSmig.montantJour != null ? String(initialSmig.montantJour) : ""
  );
  const [smigHeure, setSmigHeure] = useState(
    initialSmig.montantHeure != null ? String(initialSmig.montantHeure) : ""
  );
  const [smigDevise, setSmigDevise] = useState(initialSmig.devise || "CDF");
  const [smigNotes, setSmigNotes] = useState(initialSmig.notes || "");
  const [convertirBareme, setConvertirBareme] = useState(true);
  const [editId, setEditId] = useState<string | null>(null);
  const [classification, setClassification] = useState("");
  const [echelon, setEchelon] = useState("");
  const [libelle, setLibelle] = useState("");
  const [coeff, setCoeff] = useState("1");
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");
  const smigOk = isSmigDefined(smig);
  const enEdition = editId != null;
  const comptesTreso = useMemo(
    () => comptes.filter((c) => Number(c.classe) === 5 || /^(52|53|54|55|57|58)/.test(c.numero)),
    [comptes]
  );
  const comptesCharge = useMemo(
    () => comptes.filter((c) => c.numero.startsWith("6")),
    [comptes]
  );
  const comptesReglement = useMemo(
    () =>
      comptes.filter(
        (c) => c.numero.startsWith("4") || Number(c.classe) === 5
      ),
    [comptes]
  );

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

  function viderFormulaireBareme() {
    setEditId(null);
    const r = resetFormFields();
    setClassification(r.classification);
    setEchelon(r.echelon);
    setLibelle(r.libelle);
    setCoeff(r.coeff);
  }

  function preparerModification(b: BaremeEchelon) {
    setErreur("");
    setMsg("");
    setEditId(b.id);
    setClassification(b.classification || "");
    setEchelon(b.echelon || "");
    setLibelle(b.libelle || "");
    let c =
      b.coeff_smig != null && Number(b.coeff_smig) > 0
        ? Number(b.coeff_smig)
        : null;
    if (c == null && smigOk) {
      c = coeffDepuisMontantsAbsolus({
        baseJour: b.salaire_base_jour != null ? Number(b.salaire_base_jour) : null,
        baseMois: b.salaire_base_mois != null ? Number(b.salaire_base_mois) : null,
        smig,
      });
    }
    setCoeff(c != null && c > 0 ? String(c) : "1");
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function sauverComptes(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    setMsg("");
    const res = await fetch("/api/rh/parametres-comptes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        compteTresorerieSalairesId: compteTreso || null,
        compteChargeSalairesId: compteCharge || null,
        compteSalairesAPayerId: compteAPayer || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Enregistrement des comptes RH impossible.");
      return;
    }
    const c = data.comptes || {};
    setCompteTreso(c.compteTresorerieSalairesId || "");
    setCompteCharge(c.compteChargeSalairesId || "");
    setCompteAPayer(c.compteSalairesAPayerId || "");
    setMsg(
      "Comptes RH enregistrés — trésorerie salaires utilisée pour le contrôle des fonds avant ordre masse."
    );
    router.refresh();
  }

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
        montantHeure: smigHeure === "" ? 0 : Number(smigHeure),
        devise: smigDevise,
        notes: smigNotes || undefined,
        convertirBareme,
        upgradeAgents: true,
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
    setSmigHeure(
      data.smig.montantHeure != null ? String(data.smig.montantHeure) : ""
    );
    const mig = data.migration;
    let extra = "";
    if (mig && (mig.convertis > 0 || mig.recalcules > 0)) {
      extra = ` Barème : ${mig.convertis} échelon(s) converti(s) en coefficients, ${mig.recalcules} recalculé(s).`;
    }
    const up = data.agentsUpgrade;
    if (up && up.corriges > 0) {
      extra += ` Fiches agents : ${up.corriges} ramenée(s) au plancher SMIG × 1.`;
    }
    setMsg(
      "SMIG enregistré — plancher SMIG × 1 appliqué (mois / jour / heure)." +
        extra
    );
    router.refresh();
  }

  async function sauverBareme(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setMsg("");
    if (!smigOk) {
      setErreur("Enregistrez d’abord le SMIG avant de saisir le barème.");
      return;
    }
    if (!(Number(coeff) + 0.0001 >= 1)) {
      setErreur(
        "Coefficient minimum = 1× SMIG. Aucun échelon sous le plancher légal."
      );
      return;
    }
    const res = await fetch("/api/rh/bareme", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        classification,
        echelon,
        libelle: libelle || undefined,
        coeffSmig: Number(coeff),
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
    const etaitEdition = enEdition;
    viderFormulaireBareme();
    setMsg(
      etaitEdition
        ? "Échelon mis à jour (salaire = coefficient × SMIG)."
        : "Échelon enregistré (salaire = coefficient × SMIG)."
    );
    router.refresh();
  }

  return (
    <>
      {erreur ? <p className="error">{erreur}</p> : null}
      {msg ? <p className="okmsg">{msg}</p> : null}

      <div className="panel">
        <h2>Comptes salaires</h2>
        <p className="muted">
          Compte de <strong>trésorerie destinée aux salaires</strong> (contrôle
          des fonds avant ordre masse), compte de charge et compte salaires à
          payer proposés à la comptabilisation. Pas de numéro figé — choisissez
          dans le plan.
        </p>
        {canWrite ? (
          <form className="grid-form" onSubmit={sauverComptes}>
            <label>
              Trésorerie salaires (classe 5)
              <select
                value={compteTreso}
                onChange={(e) => setCompteTreso(e.target.value)}
                required
              >
                <option value="">Choisir…</option>
                {comptesTreso.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.numero} — {c.libelle}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Charge salaires (classe 6)
              <select
                value={compteCharge}
                onChange={(e) => setCompteCharge(e.target.value)}
              >
                <option value="">Optionnel…</option>
                {comptesCharge.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.numero} — {c.libelle}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Salaires à payer / règlement
              <select
                value={compteAPayer}
                onChange={(e) => setCompteAPayer(e.target.value)}
              >
                <option value="">Optionnel…</option>
                {comptesReglement.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.numero} — {c.libelle}
                  </option>
                ))}
              </select>
            </label>
            <div className="actions">
              <button className="btn" type="submit">
                Enregistrer les comptes
              </button>
            </div>
          </form>
        ) : (
          <p className="muted">
            Consultation : trésorerie{" "}
            {compteTreso
              ? comptesTreso.find((c) => c.id === compteTreso)?.numero ||
                compteTreso
              : "non définie"}
            .
          </p>
        )}
      </div>

      <div className="panel">
        <h2>SMIG</h2>
        <p className="muted">
          Salaire minimum interprofessionnel garanti — <strong>plancher SMIG × 1</strong>{" "}
          pour toute fiche et tout ordre de paiement. Journalier = optionnel
          (sinon mensuel ÷ 26) ; horaire = optionnel (sinon jour ÷ 8). Enregistrer
          le SMIG recalcule le barème et remonte les fiches agents sous le
          plancher. Paiements :{" "}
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
              <br />
              Horaire :{" "}
              {smig.montantHeureEffectif != null
                ? `${money(smig.montantHeureEffectif)} ${smig.devise}`
                : "non défini"}
              {smig.montantHeure == null && smig.montantJourEffectif != null
                ? " (dérivé ÷ 8)"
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
              SMIG horaire (optionnel)
              <input
                className="num"
                inputMode="decimal"
                value={smigHeure}
                onChange={(e) => setSmigHeure(e.target.value)}
                placeholder="sinon jour ÷ 8"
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
              Convertir / recalculer le barème et remonter les fiches agents sous
              SMIG × 1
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
          Classification / échelon → <strong>coefficient × SMIG</strong>. Bouton{" "}
          <strong>Modifier</strong> : préremplit le formulaire pour une mise à
          jour ciblée sans tout retaper.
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
              {canWrite ? <th></th> : null}
            </tr>
          </thead>
          <tbody>
            {bareme.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 7 : 6} className="muted">
                  Aucun échelon — ajoutez-en ci-dessous.
                </td>
              </tr>
            ) : (
              bareme.map((b) => (
                <tr
                  key={b.id}
                  style={
                    editId === b.id
                      ? { outline: "2px solid #2f6fed", outlineOffset: "-2px" }
                      : undefined
                  }
                >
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
                  {canWrite ? (
                    <td>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => preparerModification(b)}
                      >
                        Modifier
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
        {canWrite ? (
          <form
            ref={formRef}
            className="grid-form"
            onSubmit={sauverBareme}
            style={{ marginTop: "0.75rem" }}
          >
            <h3 style={{ gridColumn: "1 / -1", margin: "0.25rem 0 0" }}>
              {enEdition
                ? `Modifier l’échelon ${classification}${echelon}`
                : "Nouvel échelon"}
            </h3>
            {enEdition ? (
              <p className="muted" style={{ gridColumn: "1 / -1", margin: 0 }}>
                Formulaire prérempli — ajustez le coefficient ou le libellé, puis
                enregistrez.{" "}
                <button
                  type="button"
                  className="btn secondary"
                  onClick={viderFormulaireBareme}
                >
                  Annuler la modification
                </button>
              </p>
            ) : null}
            <label>
              Classification
              <input
                name="classification"
                required
                placeholder="A"
                value={classification}
                onChange={(e) => setClassification(e.target.value)}
                disabled={!smigOk}
              />
            </label>
            <label>
              Échelon
              <input
                name="echelon"
                required
                placeholder="1"
                value={echelon}
                onChange={(e) => setEchelon(e.target.value)}
                disabled={!smigOk}
              />
            </label>
            <label>
              Libellé
              <input
                name="libelle"
                placeholder="Cadre A1"
                value={libelle}
                onChange={(e) => setLibelle(e.target.value)}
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
                · heure{" "}
                {apercuCoeff.baseHeure != null
                  ? money(apercuCoeff.baseHeure)
                  : "—"}{" "}
                {smig.devise} (min. coeff = 1)
              </p>
            ) : null}
            <div className="actions">
              <button className="btn" type="submit" disabled={!smigOk}>
                {enEdition ? "Enregistrer la modification" : "Ajouter l’échelon"}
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
