"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import {
  formatMontantDevise,
  formatPaireMontants,
} from "@/lib/currency";
import type { SoldesFondsNatif } from "@/lib/projet-fonds";
import type {
  ExecutionBudgetResume,
  IndicateursProjet,
  PointEvolution,
} from "@/lib/statistiques-projet";
import { montantDeviseTri } from "@/lib/tri-tableau";

type AxeOption = { id: string; code: string; libelle: string };
type ExerciceOption = {
  id: string;
  code: string;
  libelle: string;
  dateDebut: string;
  dateFin: string;
  cloture: boolean;
};

type Props = {
  exerciceCode: string;
  dateDebut: string;
  dateFin: string;
  axeProjetId: string;
  exercices: ExerciceOption[];
  projets: AxeOption[];
  indicateurs: IndicateursProjet[];
  totaux: SoldesFondsNatif;
  evolution: PointEvolution[];
  execution: ExecutionBudgetResume;
};

const COULEUR_RECUS = "#2a4a6b";
const COULEUR_DEPENSES = "#8b2e2e";
const COULEUR_DISPO = "#1f5c3a";
const COULEUR_BUDGET = "#5a6573";

function maxAbs(vals: number[]) {
  let m = 0;
  for (const v of vals) {
    const a = Math.abs(Number(v || 0));
    if (a > m) m = a;
  }
  return m || 1;
}

/** Libellé d’axe déterministe (évite l’écart d’hydratation de toLocaleString). */
function axeNombre(n: number): string {
  const v = Math.round(Number(n || 0));
  const neg = v < 0;
  const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
  return neg ? `-${s}` : s;
}

function BarresCompare({
  titre,
  devise,
  series,
}: {
  titre: string;
  devise: "USD" | "CDF";
  series: Array<{ label: string; recus: number; utilises: number; dispo: number }>;
}) {
  if (series.length === 0) {
    return (
      <div className="panel stats-chart">
        <h3>{titre}</h3>
        <p className="muted">Aucune écriture projet en {devise} sur la période.</p>
      </div>
    );
  }
  const max = maxAbs(
    series.flatMap((s) => [s.recus, s.utilises, Math.max(0, s.dispo)])
  );
  const barW = 14;
  const gap = 8;
  const groupW = barW * 3 + gap * 2;
  const padL = 48;
  const padR = 16;
  const padT = 16;
  const padB = 56;
  const h = 220;
  const plotH = h - padT - padB;
  const w = Math.max(320, padL + padR + series.length * (groupW + 24));

  return (
    <div className="panel stats-chart">
      <h3>{titre}</h3>
      <p className="page-sub stats-legend">
        <span className="stats-swatch" style={{ background: COULEUR_RECUS }} />
        Ressources reçues ·{" "}
        <span className="stats-swatch" style={{ background: COULEUR_DEPENSES }} />
        Dépenses ·{" "}
        <span className="stats-swatch" style={{ background: COULEUR_DISPO }} />
        Fonds disponibles
      </p>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={titre}
        className="stats-svg"
      >
        {[0.25, 0.5, 0.75, 1].map((f) => {
          const y = padT + plotH * (1 - f);
          return (
            <g key={f}>
              <line
                x1={padL}
                x2={w - padR}
                y1={y}
                y2={y}
                stroke="var(--line-soft)"
                strokeWidth={1}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fontSize={10}
                fill="var(--muted)"
              >
                {axeNombre(max * f)}
              </text>
            </g>
          );
        })}
        {series.map((s, i) => {
          const gx = padL + i * (groupW + 24) + 12;
          const bars = [
            { v: s.recus, c: COULEUR_RECUS },
            { v: s.utilises, c: COULEUR_DEPENSES },
            { v: Math.max(0, s.dispo), c: COULEUR_DISPO },
          ];
          return (
            <g key={s.label}>
              {bars.map((b, bi) => {
                const bh = (Math.abs(b.v) / max) * plotH;
                const x = gx + bi * (barW + gap);
                const y = padT + plotH - bh;
                return (
                  <rect
                    key={bi}
                    x={x}
                    y={y}
                    width={barW}
                    height={bh}
                    fill={b.c}
                  >
                    <title>
                      {s.label} — {formatMontantDevise(b.v, devise)}
                    </title>
                  </rect>
                );
              })}
              <text
                x={gx + groupW / 2 - gap}
                y={h - 12}
                textAnchor="middle"
                fontSize={11}
                fill="var(--ink)"
              >
                {s.label.length > 12 ? `${s.label.slice(0, 11)}…` : s.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function CourbeEvolution({
  titre,
  devise,
  points,
  cleRecus,
  cleUtilises,
  cleDispo,
}: {
  titre: string;
  devise: "USD" | "CDF";
  points: PointEvolution[];
  cleRecus: keyof PointEvolution;
  cleUtilises: keyof PointEvolution;
  cleDispo: keyof PointEvolution;
}) {
  if (points.length === 0) {
    return (
      <div className="panel stats-chart">
        <h3>{titre}</h3>
        <p className="muted">Pas de mouvement mensuel en {devise}.</p>
      </div>
    );
  }
  const vals = points.flatMap((p) => [
    Number(p[cleRecus] || 0),
    Number(p[cleUtilises] || 0),
    Number(p[cleDispo] || 0),
  ]);
  const max = maxAbs(vals);
  const padL = 52;
  const padR = 28;
  const padT = 20;
  const padB = 44;
  const h = 248;
  const w = Math.max(380, padL + padR + points.length * 64);
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  function xy(i: number, v: number) {
    const x =
      points.length === 1
        ? padL + plotW / 2
        : padL + (i / (points.length - 1)) * plotW;
    const y = padT + plotH * (1 - Math.max(0, v) / max);
    return { x, y };
  }

  function path(cle: keyof PointEvolution) {
    return points
      .map((p, i) => {
        const { x, y } = xy(i, Number(p[cle] || 0));
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }

  return (
    <div className="panel stats-chart">
      <h3>{titre}</h3>
      <p className="page-sub stats-legend">
        Cumuls issus des écritures ·{" "}
        <span className="stats-swatch" style={{ background: COULEUR_RECUS }} />
        Reçus ·{" "}
        <span className="stats-swatch" style={{ background: COULEUR_DEPENSES }} />
        Dépenses ·{" "}
        <span className="stats-swatch" style={{ background: COULEUR_DISPO }} />
        Disponibles
      </p>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={titre}
        className="stats-svg"
      >
        {[0.25, 0.5, 0.75, 1].map((f) => {
          const y = padT + plotH * (1 - f);
          return (
            <line
              key={f}
              x1={padL}
              x2={w - padR}
              y1={y}
              y2={y}
              stroke="var(--line-soft)"
              strokeWidth={1}
            />
          );
        })}
        <path d={path(cleRecus)} fill="none" stroke={COULEUR_RECUS} strokeWidth={2.2} />
        <path
          d={path(cleUtilises)}
          fill="none"
          stroke={COULEUR_DEPENSES}
          strokeWidth={2.2}
        />
        <path d={path(cleDispo)} fill="none" stroke={COULEUR_DISPO} strokeWidth={2.2} />
        {points.map((p, i) => {
          const { x } = xy(i, 0);
          return (
            <text
              key={p.periode}
              x={x}
              y={h - 12}
              textAnchor="middle"
              fontSize={10}
              fill="var(--muted)"
            >
              {p.libelle}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

function JaugeExecution({
  titre,
  prevision,
  realise,
  devise,
  taux,
}: {
  titre: string;
  prevision: number;
  realise: number;
  devise: "USD" | "CDF";
  taux: number | null;
}) {
  const pct =
    taux != null
      ? Math.max(0, Math.min(150, taux))
      : prevision === 0
        ? 0
        : Math.min(150, (realise / prevision) * 100);
  const w = 320;
  const h = 56;
  const track = 280;
  const fill = (Math.min(100, pct) / 100) * track;
  const over =
    pct > 100 ? ((Math.min(150, pct) - 100) / 50) * (track * 0.15) : 0;

  return (
    <div className="panel stats-chart">
      <h3>{titre}</h3>
      <p className="page-sub">
        Prévu {formatMontantDevise(prevision, devise)} · Réalisé{" "}
        {formatMontantDevise(realise, devise)}
        {taux != null ? ` · ${taux.toFixed(2).replace(".", ",")} %` : ""}
      </p>
      <svg viewBox={`0 0 ${w} ${h}`} className="stats-svg" role="img" aria-label={titre}>
        <rect
          x={20}
          y={18}
          width={track}
          height={16}
          rx={1}
          fill="var(--accent-soft)"
          stroke="var(--line)"
        />
        <rect x={20} y={18} width={fill} height={16} fill={COULEUR_RECUS} />
        {over > 0 ? (
          <rect
            x={20 + track}
            y={18}
            width={over}
            height={16}
            fill={COULEUR_DEPENSES}
          />
        ) : null}
        <line
          x1={20 + track}
          x2={20 + track}
          y1={12}
          y2={40}
          stroke={COULEUR_BUDGET}
          strokeWidth={1.5}
        />
      </svg>
    </div>
  );
}

export function StatistiquesClient({
  exerciceCode,
  dateDebut,
  dateFin,
  axeProjetId,
  exercices,
  projets,
  indicateurs,
  totaux,
  evolution,
  execution,
}: Props) {
  const router = useRouter();

  function apply(form: HTMLFormElement) {
    const fd = new FormData(form);
    const q = new URLSearchParams();
    const ex = String(fd.get("exercice") || "");
    const d = String(fd.get("dateDebut") || "");
    const f = String(fd.get("dateFin") || "");
    const projet = String(fd.get("axeProjetId") || "");
    if (ex) q.set("exercice", ex);
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
    if (projet) q.set("projet", projet);
    router.push(`/statistiques?${q.toString()}`);
  }

  const triProjets = useTriTableau(
    indicateurs,
    (l, cle) => {
      switch (cle) {
        case "code":
          return l.code;
        case "libelle":
          return l.libelle;
        case "recusUsd":
          return montantDeviseTri(l.natif.recusUsd, "USD");
        case "utilisesUsd":
          return montantDeviseTri(l.natif.utilisesUsd, "USD");
        case "dispoUsd":
          return montantDeviseTri(l.natif.disponibleUsd, "USD");
        case "recusCdf":
          return montantDeviseTri(l.natif.recusCdf, "CDF");
        case "utilisesCdf":
          return montantDeviseTri(l.natif.utilisesCdf, "CDF");
        case "dispoCdf":
          return montantDeviseTri(l.natif.disponibleCdf, "CDF");
        case "tauxUsd":
          return l.tauxUtilisationUsd ?? -1;
        case "tauxCdf":
          return l.tauxUtilisationCdf ?? -1;
        default:
          return "";
      }
    },
    {
      recusUsd: "nombre",
      utilisesUsd: "nombre",
      dispoUsd: "nombre",
      recusCdf: "nombre",
      utilisesCdf: "nombre",
      dispoCdf: "nombre",
      tauxUsd: "nombre",
      tauxCdf: "nombre",
    }
  );

  const triEvol = useTriTableau(
    evolution,
    (l, cle) => {
      switch (cle) {
        case "periode":
          return l.periode;
        case "recusUsd":
          return montantDeviseTri(l.cumuleRecusUsd, "USD");
        case "utilisesUsd":
          return montantDeviseTri(l.cumuleUtilisesUsd, "USD");
        case "dispoUsd":
          return montantDeviseTri(l.cumuleDisponibleUsd, "USD");
        case "recusCdf":
          return montantDeviseTri(l.cumuleRecusCdf, "CDF");
        case "utilisesCdf":
          return montantDeviseTri(l.cumuleUtilisesCdf, "CDF");
        case "dispoCdf":
          return montantDeviseTri(l.cumuleDisponibleCdf, "CDF");
        default:
          return "";
      }
    },
    {
      periode: "date",
      recusUsd: "nombre",
      utilisesUsd: "nombre",
      dispoUsd: "nombre",
      recusCdf: "nombre",
      utilisesCdf: "nombre",
      dispoCdf: "nombre",
    }
  );

  const triBudget = useTriTableau(
    execution.lignes,
    (l, cle) => {
      switch (cle) {
        case "code":
          return l.code;
        case "libelle":
          return l.libelle;
        case "type":
          return l.type_ligne || "";
        case "prevUsd":
          return montantDeviseTri(l.previsionnelUsd, "USD");
        case "realUsd":
          return montantDeviseTri(l.realisationUsd, "USD");
        case "prevCdf":
          return montantDeviseTri(l.previsionnel, "CDF");
        case "realCdf":
          return montantDeviseTri(l.realisationCdf, "CDF");
        case "tauxUsd":
          return l.tauxExecutionUsd ?? -1;
        case "tauxCdf":
          return l.tauxExecution ?? -1;
        default:
          return "";
      }
    },
    {
      prevUsd: "nombre",
      realUsd: "nombre",
      prevCdf: "nombre",
      realCdf: "nombre",
      tauxUsd: "nombre",
      tauxCdf: "nombre",
    }
  );

  const seriesUsd = indicateurs.map((i) => ({
    label: i.code,
    recus: i.natif.recusUsd,
    utilises: i.natif.utilisesUsd,
    dispo: i.natif.disponibleUsd,
  }));
  const seriesCdf = indicateurs.map((i) => ({
    label: i.code,
    recus: i.natif.recusCdf,
    utilises: i.natif.utilisesCdf,
    dispo: i.natif.disponibleCdf,
  }));

  function fmtTaux(t: number | null) {
    if (t == null) return "—";
    return `${t.toFixed(2).replace(".", ",")} %`;
  }

  return (
    <>
      <div className="panel no-print">
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            apply(e.currentTarget);
          }}
          onChange={(e) => {
            const t = e.target as HTMLElement;
            if (
              t instanceof HTMLSelectElement ||
              (t instanceof HTMLInputElement && t.type === "date")
            ) {
              apply(e.currentTarget);
            }
          }}
        >
          <label>
            Exercice
            <select name="exercice" defaultValue={exerciceCode}>
              {exercices.map((ex) => (
                <option key={ex.id} value={ex.code}>
                  {ex.code}
                  {ex.cloture ? " (clos)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date début
            <input type="date" name="dateDebut" defaultValue={dateDebut} />
          </label>
          <label>
            Date fin
            <input type="date" name="dateFin" defaultValue={dateFin} />
          </label>
          <label>
            Projet
            {projets.length > 0 ? (
              <select name="axeProjetId" defaultValue={axeProjetId}>
                <option value="">Tous les projets</option>
                {projets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.libelle}
                  </option>
                ))}
              </select>
            ) : (
              <span className="page-sub">
                Aucun projet —{" "}
                <Link href="/parametres-projets">Paramètres → Projets</Link>
              </span>
            )}
          </label>
          <button className="btn" type="submit">
            Afficher
          </button>
        </form>
      </div>

      <div className="panel stats-kpis">
        <h2>Synthèse (écritures comptabilisées)</h2>
        <div className="stats-kpi-grid">
          <div>
            <div className="muted">Ressources reçues</div>
            <strong>{formatPaireMontants(totaux.recusUsd, totaux.recusCdf)}</strong>
          </div>
          <div>
            <div className="muted">Dépenses</div>
            <strong>
              {formatPaireMontants(totaux.utilisesUsd, totaux.utilisesCdf)}
            </strong>
          </div>
          <div>
            <div className="muted">Fonds disponibles</div>
            <strong>
              {formatPaireMontants(totaux.disponibleUsd, totaux.disponibleCdf)}
            </strong>
          </div>
        </div>
      </div>

      <div className="stats-charts-grid">
        <BarresCompare
          titre="Par projet — USD"
          devise="USD"
          series={seriesUsd}
        />
        <BarresCompare
          titre="Par projet — CDF"
          devise="CDF"
          series={seriesCdf}
        />
        <CourbeEvolution
          titre="Évolution cumulée — USD"
          devise="USD"
          points={evolution}
          cleRecus="cumuleRecusUsd"
          cleUtilises="cumuleUtilisesUsd"
          cleDispo="cumuleDisponibleUsd"
        />
        <CourbeEvolution
          titre="Évolution cumulée — CDF"
          devise="CDF"
          points={evolution}
          cleRecus="cumuleRecusCdf"
          cleUtilises="cumuleUtilisesCdf"
          cleDispo="cumuleDisponibleCdf"
        />
        <JaugeExecution
          titre="Exécution budgétaire — USD"
          prevision={execution.totalPrevisionnelUsd}
          realise={execution.totalRealiseUsd}
          devise="USD"
          taux={execution.tauxGlobalUsd}
        />
        <JaugeExecution
          titre="Exécution budgétaire — CDF"
          prevision={execution.totalPrevisionnelCdf}
          realise={execution.totalRealiseCdf}
          devise="CDF"
          taux={execution.tauxGlobalCdf}
        />
      </div>

      <div className="panel">
        <h2>Fonds par projet</h2>
        <p className="page-sub">
          Soldes natifs issus des écritures (mêmes règles que Projets). Cliquez
          un titre de colonne pour trier.
        </p>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="code" tri={triProjets.tri} onTri={triProjets.changerTri}>
                Code
              </ThTri>
              <ThTri
                cle="libelle"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
              >
                Projet
              </ThTri>
              <ThTri
                cle="recusUsd"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Reçus USD
              </ThTri>
              <ThTri
                cle="utilisesUsd"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Dépenses USD
              </ThTri>
              <ThTri
                cle="dispoUsd"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Dispo. USD
              </ThTri>
              <ThTri
                cle="tauxUsd"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                % USD
              </ThTri>
              <ThTri
                cle="recusCdf"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Reçus CDF
              </ThTri>
              <ThTri
                cle="utilisesCdf"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Dépenses CDF
              </ThTri>
              <ThTri
                cle="dispoCdf"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                Dispo. CDF
              </ThTri>
              <ThTri
                cle="tauxCdf"
                tri={triProjets.tri}
                onTri={triProjets.changerTri}
                className="num"
              >
                % CDF
              </ThTri>
            </tr>
          </thead>
          <tbody>
            {triProjets.lignesTriees.length === 0 ? (
              <tr>
                <td colSpan={10} className="muted">
                  Aucun mouvement projet sur la période.
                </td>
              </tr>
            ) : (
              triProjets.lignesTriees.map((l) => (
                <tr key={l.axeId}>
                  <td>{l.code}</td>
                  <td>{l.libelle}</td>
                  <td className="num">
                    {formatMontantDevise(l.natif.recusUsd, "USD")}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.natif.utilisesUsd, "USD")}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.natif.disponibleUsd, "USD")}
                  </td>
                  <td className="num">{fmtTaux(l.tauxUtilisationUsd)}</td>
                  <td className="num">
                    {formatMontantDevise(l.natif.recusCdf, "CDF")}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.natif.utilisesCdf, "CDF")}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.natif.disponibleCdf, "CDF")}
                  </td>
                  <td className="num">{fmtTaux(l.tauxUtilisationCdf)}</td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>
                <strong>Total</strong>
              </td>
              <td className="num">
                <strong>{formatMontantDevise(totaux.recusUsd, "USD")}</strong>
              </td>
              <td className="num">
                <strong>{formatMontantDevise(totaux.utilisesUsd, "USD")}</strong>
              </td>
              <td className="num">
                <strong>
                  {formatMontantDevise(totaux.disponibleUsd, "USD")}
                </strong>
              </td>
              <td className="num" />
              <td className="num">
                <strong>{formatMontantDevise(totaux.recusCdf, "CDF")}</strong>
              </td>
              <td className="num">
                <strong>{formatMontantDevise(totaux.utilisesCdf, "CDF")}</strong>
              </td>
              <td className="num">
                <strong>
                  {formatMontantDevise(totaux.disponibleCdf, "CDF")}
                </strong>
              </td>
              <td className="num" />
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="panel">
        <h2>Évolution mensuelle (cumuls)</h2>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="periode" tri={triEvol.tri} onTri={triEvol.changerTri}>
                Mois
              </ThTri>
              <ThTri
                cle="recusUsd"
                tri={triEvol.tri}
                onTri={triEvol.changerTri}
                className="num"
              >
                Reçus USD
              </ThTri>
              <ThTri
                cle="utilisesUsd"
                tri={triEvol.tri}
                onTri={triEvol.changerTri}
                className="num"
              >
                Dépenses USD
              </ThTri>
              <ThTri
                cle="dispoUsd"
                tri={triEvol.tri}
                onTri={triEvol.changerTri}
                className="num"
              >
                Dispo. USD
              </ThTri>
              <ThTri
                cle="recusCdf"
                tri={triEvol.tri}
                onTri={triEvol.changerTri}
                className="num"
              >
                Reçus CDF
              </ThTri>
              <ThTri
                cle="utilisesCdf"
                tri={triEvol.tri}
                onTri={triEvol.changerTri}
                className="num"
              >
                Dépenses CDF
              </ThTri>
              <ThTri
                cle="dispoCdf"
                tri={triEvol.tri}
                onTri={triEvol.changerTri}
                className="num"
              >
                Dispo. CDF
              </ThTri>
            </tr>
          </thead>
          <tbody>
            {triEvol.lignesTriees.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  Aucune évolution sur la période.
                </td>
              </tr>
            ) : (
              triEvol.lignesTriees.map((l) => (
                <tr key={l.periode}>
                  <td>{l.libelle}</td>
                  <td className="num">
                    {formatMontantDevise(l.cumuleRecusUsd, "USD")}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.cumuleUtilisesUsd, "USD")}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.cumuleDisponibleUsd, "USD")}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.cumuleRecusCdf, "CDF")}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.cumuleUtilisesCdf, "CDF")}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.cumuleDisponibleCdf, "CDF")}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h2>Exécution budgétaire</h2>
        <p className="page-sub">
          Même source que{" "}
          <Link href="/etats?type=execution-budgetaire">
            États → Exécution budgétaire
          </Link>
          . USD puis CDF, sans conversion.
          {execution.sansBudget
            ? " Aucune ligne budgétaire pour ce filtre."
            : ""}
        </p>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="code" tri={triBudget.tri} onTri={triBudget.changerTri}>
                Code
              </ThTri>
              <ThTri
                cle="libelle"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
              >
                Ligne
              </ThTri>
              <ThTri cle="type" tri={triBudget.tri} onTri={triBudget.changerTri}>
                Type
              </ThTri>
              <ThTri
                cle="prevUsd"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
                className="num"
              >
                Prévu USD
              </ThTri>
              <ThTri
                cle="realUsd"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
                className="num"
              >
                Réalisé USD
              </ThTri>
              <ThTri
                cle="tauxUsd"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
                className="num"
              >
                % USD
              </ThTri>
              <ThTri
                cle="prevCdf"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
                className="num"
              >
                Prévu CDF
              </ThTri>
              <ThTri
                cle="realCdf"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
                className="num"
              >
                Réalisé CDF
              </ThTri>
              <ThTri
                cle="tauxCdf"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
                className="num"
              >
                % CDF
              </ThTri>
            </tr>
          </thead>
          <tbody>
            {triBudget.lignesTriees.length === 0 ? (
              <tr>
                <td colSpan={9} className="muted">
                  Aucune ligne budgétaire.
                </td>
              </tr>
            ) : (
              triBudget.lignesTriees.map((l) => (
                <tr key={l.id}>
                  <td>{l.code}</td>
                  <td>{l.libelle}</td>
                  <td>
                    {l.type_ligne === "ressource"
                      ? "Ressource"
                      : l.type_ligne === "depense"
                        ? "Dépense"
                        : "—"}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.previsionnelUsd, "USD")}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.realisationUsd, "USD")}
                  </td>
                  <td className="num">{fmtTaux(l.tauxExecutionUsd)}</td>
                  <td className="num">
                    {formatMontantDevise(l.previsionnel, "CDF")}
                  </td>
                  <td className="num">
                    {formatMontantDevise(l.realisationCdf, "CDF")}
                  </td>
                  <td className="num">{fmtTaux(l.tauxExecution)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
