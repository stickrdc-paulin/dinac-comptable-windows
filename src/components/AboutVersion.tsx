"use client";

import { useState } from "react";

type CheckState =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "ok"; message: string }
  | { kind: "maj"; message: string }
  | { kind: "err"; message: string };

type Props = {
  version: string;
  build?: string;
};

/**
 * À propos web : version installée + vérification manuelle
 * (compare la page courante à GET /api/version).
 */
export function AboutVersion({ version, build = "" }: Props) {
  const [check, setCheck] = useState<CheckState>({ kind: "idle" });
  const localLabel = build ? `${version} (${build})` : version;

  async function verifierMaj() {
    setCheck({ kind: "busy" });
    try {
      const res = await fetch(`/api/version?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setCheck({
          kind: "err",
          message: "Impossible de joindre le serveur de version.",
        });
        return;
      }
      const data = (await res.json()) as {
        version?: string;
        build?: string;
      };
      const remoteVer = String(data.version || "");
      const remoteBuild = String(data.build || "");
      const sameVersion = remoteVer === version;
      const sameBuild = !build || !remoteBuild || remoteBuild === build;
      if (sameVersion && sameBuild) {
        setCheck({
          kind: "ok",
          message: `À jour — version ${remoteVer}${
            remoteBuild ? ` (${remoteBuild})` : ""
          }.`,
        });
        return;
      }
      setCheck({
        kind: "maj",
        message: `Nouvelle version serveur : ${remoteVer}${
          remoteBuild ? ` (${remoteBuild})` : ""
        }. Rechargez la page.`,
      });
    } catch {
      setCheck({
        kind: "err",
        message: "Vérification impossible (hors ligne ?).",
      });
    }
  }

  return (
    <div className="about-version" data-testid="about-version">
      <div className="about-version-row">
        <span className="muted">
          À propos · version web <strong>{localLabel}</strong>
        </span>
        <button
          type="button"
          className="btn secondary about-version-btn"
          disabled={check.kind === "busy"}
          onClick={() => void verifierMaj()}
        >
          {check.kind === "busy" ? "Vérification…" : "Vérifier les mises à jour"}
        </button>
        {check.kind === "maj" ? (
          <button
            type="button"
            className="btn about-version-btn"
            onClick={() => window.location.reload()}
          >
            Recharger
          </button>
        ) : null}
      </div>
      {check.kind === "ok" || check.kind === "maj" || check.kind === "err" ? (
        <p
          className={
            check.kind === "err"
              ? "error"
              : check.kind === "maj"
                ? "about-version-maj"
                : "muted"
          }
          style={{ margin: "0.35rem 0 0" }}
          role="status"
        >
          {check.message}
        </p>
      ) : null}
    </div>
  );
}
