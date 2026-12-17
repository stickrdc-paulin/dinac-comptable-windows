"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { calculerBulletin } from "@/lib/rh";
import type { RhComptesParams } from "@/lib/rh-comptes";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";
import {
  alerteSousSmig,
  estSousSmig,
  isSmigDefined,
  type RhSmig,
} from "@/lib/rh-smig";

type Agent = {
  id: string;
  code: string;
  nom: string;
  actif: boolean;
  salaire_base_jour?: string | null;
  salaire_base_mois?: string | null;
  indemnite_logement?: string | null;
  indemnite_transport?: string | null;
  jours_ouvrables_defaut?: number;
};

type FondsInfo = {
  configure: boolean;
  fondsOk: boolean;
  message: string;
  solde: number | null;
  totalNet: number | null;
  manque: number | null;
  compte: { id: string; numero: string; libelle: string } | null;
};

function currentPeriode() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function money(v: number) {
  return v.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function netDepuisFiche(
  a: Agent,
  periode: string,
  jours: number,
  variable: number
) {
  return calculerBulletin({
    agent: {
      salaire_base_jour:
        a.salaire_base_jour != null ? Number(a.salaire_base_jour) : null,
      salaire_base_mois:
        a.salaire_base_mois != null ? Number(a.salaire_base_mois) : null,
      indemnite_logement:
        a.indemnite_logement != null ? Number(a.indemnite_logement) : 0,
      indemnite_transport:
        a.indemnite_transport != null ? Number(a.indemnite_transport) : 0,
      jours_ouvrables_defaut: a.jours_ouvrables_defaut ?? 26,
    },
    periode,
    joursPointes: jours,
    primes: variable,
  }).netAPayer;
}

export function PaiementMoisPanel({
  agents,
  rhComptes,
  canWrite,
  periodeInitiale,
  smig,
}: {
  agents: Agent[];
  rhComptes: RhComptesParams;
  canWrite: boolean;
  periodeInitiale?: string;
  smig: RhSmig;
}) {
  const router = useRouter();
  const lock = useRef(false);
  const [periode, setPeriode] = useState(
    periodeInitiale && /^\d{4}-\d{2}$/.test(periodeInitiale)
      ? periodeInitiale
      : currentPeriode()
  );
  const actifs = useMemo(() => agents.filter((a) => a.actif), [agents]);
  const [selected, setSelected] = useState<string[]>([]);
  const [joursMap, setJoursMap] = useState<Record<string, string>>({});
  const [varMap, setVarMap] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");
  const [fonds, setFonds] = useState<FondsInfo | null>(null);

  // Sélection initiale = actifs avec base ≥ SMIG
  useEffect(() => {
    const withBaseOk = actifs.filter((a) => {
      const hasBase =
        (a.salaire_base_jour != null && Number(a.salaire_base_jour) > 0) ||
        (a.salaire_base_mois != null && Number(a.salaire_base_mois) > 0);
      if (!hasBase) return false;
      if (!isSmigDefined(smig)) return true;
      return !estSousSmig({
        baseJour:
          a.salaire_base_jour != null ? Number(a.salaire_base_jour) : null,
        baseMois:
          a.salaire_base_mois != null ? Number(a.salaire_base_mois) : null,
        smig,
        exigerBase: true,
      });
    });
    setSelected(withBaseOk.map((a) => a.id));
    const j: Record<string, string> = {};
    for (const a of actifs) {
      j[a.id] = String(a.jours_ouvrables_defaut || 26);
    }
    setJoursMap(j);
  }, [actifs, smig]);

  const lignes = useMemo(() => {
    return selected
      .map((id) => {
        const a = actifs.find((x) => x.id === id);
        if (!a) return null;
        const jDef = a.jours_ouvrables_defaut || 26;
        const jRaw = Number(joursMap[id]);
        const jours = Number.isFinite(jRaw) && jRaw > 0 ? jRaw : jDef;
        const vRaw = Number(varMap[id] || 0);
        const variable = Number.isFinite(vRaw) && vRaw > 0 ? vRaw : 0;
        const net = netDepuisFiche(a, periode, jours, variable);
        return { agent: a, jours, variable, net };
      })
      .filter(Boolean) as {
      agent: Agent;
      jours: number;
      variable: number;
      net: number;
    }[];
  }, [selected, actifs, joursMap, varMap, periode]);

  const smigOk = isSmigDefined(smig);

  function agentSousSmig(a: Agent) {
    if (!smigOk) return false;
    return estSousSmig({
      baseJour:
        a.salaire_base_jour != null ? Number(a.salaire_base_jour) : null,
      baseMois:
        a.salaire_base_mois != null ? Number(a.salaire_base_mois) : null,
      smig,
      exigerBase: true,
    });
  }

  const sousSmigSelected = useMemo(() => {
    if (!smigOk) return [] as Agent[];
    return selected
      .map((id) => actifs.find((a) => a.id === id))
      .filter((a): a is Agent => {
        if (!a) return false;
        return estSousSmig({
          baseJour:
            a.salaire_base_jour != null ? Number(a.salaire_base_jour) : null,
          baseMois:
            a.salaire_base_mois != null ? Number(a.salaire_base_mois) : null,
          smig,
          exigerBase: true,
        });
      });
  }, [selected, actifs, smig, smigOk]);

  const totalNet = useMemo(
    () =>
      Math.round(lignes.reduce((s, l) => s + (l.net > 0 ? l.net : 0), 0) * 100) /
      100,
    [lignes]
  );
  const nbOk = lignes.filter((l) => l.net > 0).length;

  useEffect(() => {
    let cancelled = false;
    async function loadFonds() {
      const q = totalNet > 0 ? `?totalNet=${encodeURIComponent(String(totalNet))}` : "";
      const res = await fetch(`/api/rh/fonds-salaires${q}`);
      const data = await res.json().catch(() => null);
      if (cancelled || !data) return;
      setFonds({
        configure: !!data.configure,
        fondsOk: !!data.fondsOk,
        message: String(data.message || ""),
        solde: data.solde != null ? Number(data.solde) : null,
        totalNet: data.totalNet != null ? Number(data.totalNet) : null,
        manque: data.manque != null ? Number(data.manque) : null,
        compte: data.compte || null,
      });
    }
    loadFonds();
    return () => {
      cancelled = true;
    };
  }, [totalNet, rhComptes.compteTresorerieSalairesId]);

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toutSelectionner() {
    setSelected(actifs.map((a) => a.id));
  }

  function toutDeselectionner() {
    setSelected([]);
  }

  async function envoyerOrdre() {
    if (!beginSubmit(lock)) return;
    setBusy(true);
    setErreur("");
    setMsg("");
    try {
      const payload = {
        periode,
        lignes: lignes
          .filter((l) => l.net > 0)
          .map((l) => ({
            agentId: l.agent.id,
            joursPointes: l.jours,
            variableExceptionnel: l.variable > 0 ? l.variable : undefined,
          })),
      };
      const res = await fetch("/api/rh/paiements/ordre-masse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Envoi de l’ordre masse impossible.");
        if (data.fonds) {
          setFonds({
            configure: true,
            fondsOk: !!data.fonds.ok,
            message: String(data.erreur || ""),
            solde: data.fonds.solde != null ? Number(data.fonds.solde) : null,
            totalNet:
              data.fonds.totalNet != null ? Number(data.fonds.totalNet) : null,
            manque: data.fonds.manque != null ? Number(data.fonds.manque) : null,
            compte: data.fonds.compte || null,
          });
        }
        return;
      }
      setMsg(
        data.message ||
          `Ordre envoyé : ${data.paiements} agent(s), total ${money(Number(data.totalNet || 0))}.`
      );
      router.refresh();
    } finally {
      endSubmit(lock, setBusy);
    }
  }

  const smigBloque = sousSmigSelected.length > 0;
  const fondsBloque =
    !fonds?.configure ||
    !fonds.fondsOk ||
    !rhComptes.compteTresorerieSalairesId ||
    nbOk === 0 ||
    smigBloque;

  return (
    <div className="panel no-print" id="paiement-du-mois">
      <h2>Paiement du mois</h2>
      <p className="muted">
        Montants préremplis depuis les fiches agents (bases, indemnités, SMIG /
        barème). Ne saisissez que la période, les jours réellement travaillés et
        un variable exceptionnel si besoin — puis envoyez l’ordre de paiement
        aux finances en un clic.
      </p>

      {erreur ? <p className="error">{erreur}</p> : null}
      {msg ? <p className="okmsg">{msg}</p> : null}
      {smigBloque ? (
        <p className="error">
          Ordre bloqué — agent(s) sous le SMIG × 1 :{" "}
          {sousSmigSelected.map((a) => a.code).join(", ")}. Corrigez les fiches
          ou réenregistrez le SMIG (upgrade auto) dans{" "}
          <Link href="/parametres-rh">Paramètres RH</Link>.
        </p>
      ) : null}

      <div className="grid-form" style={{ marginBottom: "0.75rem" }}>
        <label>
          Période
          <input
            value={periode}
            onChange={(e) => setPeriode(e.target.value)}
            placeholder="AAAA-MM"
            pattern="\d{4}-(0[1-9]|1[0-2])"
          />
        </label>
        <div>
          <strong>Agents sélectionnés</strong>
          <p style={{ margin: "0.25rem 0 0" }}>
            {nbOk} / {actifs.length} · Total net{" "}
            <strong>{money(totalNet)}</strong>
          </p>
        </div>
        <div>
          <strong>Fonds salaires</strong>
          {!fonds ? (
            <p className="muted" style={{ margin: "0.25rem 0 0" }}>
              Vérification…
            </p>
          ) : !fonds.configure ? (
            <p className="error" style={{ margin: "0.25rem 0 0" }}>
              Compte trésorerie non configuré —{" "}
              <Link href="/parametres-rh">Paramètres RH</Link>
            </p>
          ) : fonds.fondsOk ? (
            <p className="okmsg" style={{ margin: "0.25rem 0 0" }}>
              <span className="badge ok">Fonds OK</span>{" "}
              {fonds.compte
                ? `${fonds.compte.numero} — ${fonds.compte.libelle}`
                : ""}
              {fonds.solde != null ? ` · solde ${money(fonds.solde)}` : ""}
            </p>
          ) : (
            <p className="error" style={{ margin: "0.25rem 0 0" }}>
              <span className="badge warn">Fonds insuffisants</span>{" "}
              {fonds.message}
            </p>
          )}
        </div>
      </div>

      {canWrite ? (
        <div className="actions" style={{ marginBottom: "0.55rem" }}>
          <button
            type="button"
            className="btn secondary"
            onClick={toutSelectionner}
          >
            Tous les actifs
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={toutDeselectionner}
          >
            Aucun
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy || fondsBloque}
            onClick={envoyerOrdre}
            title={
              smigBloque
                ? "Des agents sélectionnés sont sous le SMIG"
                : fondsBloque
                  ? "Sélectionnez des agents avec net > 0 et fonds suffisants"
                  : "Créer les lignes Validé pour les finances"
            }
          >
            {busy ? "Envoi…" : "Envoyer ordre aux finances"}
          </button>
        </div>
      ) : (
        <p className="muted">Consultation seule — envoi réservé RH.</p>
      )}

      <table className="table">
        <thead>
          <tr>
            {canWrite ? <th></th> : null}
            <th>Code</th>
            <th>Agent</th>
            <th>Jours</th>
            <th>Variable</th>
            <th className="num">Net (fiche)</th>
          </tr>
        </thead>
        <tbody>
          {actifs.length === 0 ? (
            <tr>
              <td colSpan={canWrite ? 6 : 5} className="muted">
                Aucun agent actif — créez les fiches ci-dessous.
              </td>
            </tr>
          ) : (
            actifs.map((a) => {
              const checked = selected.includes(a.id);
              const jDef = a.jours_ouvrables_defaut || 26;
              const jRaw = Number(joursMap[a.id]);
              const jours = Number.isFinite(jRaw) && jRaw > 0 ? jRaw : jDef;
              const vRaw = Number(varMap[a.id] || 0);
              const variable = Number.isFinite(vRaw) && vRaw > 0 ? vRaw : 0;
              const net = netDepuisFiche(a, periode, jours, variable);
              const incomplete =
                !(
                  (a.salaire_base_jour != null &&
                    Number(a.salaire_base_jour) > 0) ||
                  (a.salaire_base_mois != null && Number(a.salaire_base_mois) > 0)
                );
              const sousSmig = !incomplete && agentSousSmig(a);
              const motifSmig = sousSmig
                ? alerteSousSmig({
                    baseJour:
                      a.salaire_base_jour != null
                        ? Number(a.salaire_base_jour)
                        : null,
                    baseMois:
                      a.salaire_base_mois != null
                        ? Number(a.salaire_base_mois)
                        : null,
                    smig,
                    exigerBase: true,
                  })
                : null;
              return (
                <tr key={a.id}>
                  {canWrite ? (
                    <td>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(a.id)}
                        disabled={incomplete || sousSmig}
                        title={
                          sousSmig
                            ? motifSmig || "Sous SMIG — corrigez la fiche"
                            : incomplete
                              ? "Complétez la fiche (salaire de base)"
                              : undefined
                        }
                      />
                    </td>
                  ) : null}
                  <td>{a.code}</td>
                  <td>
                    {a.nom}
                    {incomplete ? (
                      <span className="muted"> — fiche incomplète</span>
                    ) : null}
                    {sousSmig ? (
                      <span className="error"> — sous SMIG</span>
                    ) : null}
                  </td>
                  <td>
                    <input
                      className="num"
                      type="number"
                      min="0"
                      step="0.5"
                      style={{ width: "5rem" }}
                      value={joursMap[a.id] ?? String(jDef)}
                      disabled={!canWrite || !checked}
                      onChange={(e) =>
                        setJoursMap((prev) => ({
                          ...prev,
                          [a.id]: e.target.value,
                        }))
                      }
                      aria-label={`Jours ${a.code}`}
                    />
                  </td>
                  <td>
                    <input
                      className="num"
                      type="number"
                      min="0"
                      step="0.01"
                      style={{ width: "7rem" }}
                      placeholder="0"
                      value={varMap[a.id] ?? ""}
                      disabled={!canWrite || !checked}
                      onChange={(e) =>
                        setVarMap((prev) => ({
                          ...prev,
                          [a.id]: e.target.value,
                        }))
                      }
                      aria-label={`Variable ${a.code}`}
                    />
                  </td>
                  <td className="num">
                    {net > 0 ? money(net) : incomplete ? "—" : money(0)}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
