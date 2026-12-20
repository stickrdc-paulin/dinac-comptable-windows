"use client";

import { KeyboardEvent, useEffect, useMemo, useState } from "react";
import {
  comptesDontNumeroCommence,
  resoudreCompteParNumero,
} from "@/lib/saisie-journal";
import { libelleCompteChoix } from "@/lib/compte-hierarchie";

type CompteChoix = {
  id: string;
  numero: string;
  libelle: string;
  devise?: string | null;
};

export function CompteNumeroChamp({
  comptes,
  value,
  onChange,
  testId,
  disabled,
  required,
  placeholder,
}: {
  comptes: CompteChoix[];
  value: string;
  onChange: (id: string) => void;
  testId: string;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
}) {
  const choisi = comptes.find((c) => c.id === value) || null;
  const [saisie, setSaisie] = useState(choisi?.numero || "");
  const [listeOuverte, setListeOuverte] = useState(false);
  const propositions = useMemo(
    () => comptesDontNumeroCommence(comptes, saisie).slice(0, 12),
    [comptes, saisie]
  );

  useEffect(() => {
    setSaisie(choisi?.numero || "");
  }, [choisi?.numero, value]);

  function retenir(id: string) {
    const compte = comptes.find((c) => c.id === id);
    onChange(id);
    setSaisie(compte?.numero || "");
    setListeOuverte(false);
  }

  function appliquerSaisie(brut: string) {
    setSaisie(brut);
    const exact = resoudreCompteParNumero(comptes, brut);
    if (exact) {
      onChange(exact.id);
      setListeOuverte(false);
      return;
    }
    if (!brut.trim()) onChange("");
  }

  function surTouche(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "F4") {
      e.preventDefault();
      setListeOuverte(true);
      return;
    }
    if (e.key === "Tab" || e.key === "Enter") {
      const exact = resoudreCompteParNumero(comptes, saisie);
      const premier = propositions[0];
      if (exact) {
        retenir(exact.id);
        return;
      }
      if (premier && saisie.trim()) {
        if (e.key === "Enter") e.preventDefault();
        retenir(premier.id);
      }
    }
    if (e.key === "Escape") setListeOuverte(false);
  }

  return (
    <div className="compte-numero-champ">
      <input
        data-testid={testId}
        value={saisie}
        onChange={(e) => appliquerSaisie(e.target.value)}
        onFocus={() => setListeOuverte(true)}
        onKeyDown={surTouche}
        placeholder={placeholder || "Numéro de compte"}
        autoComplete="off"
        disabled={disabled}
        required={required && !value}
        aria-label="Numéro de compte"
      />
      <button
        type="button"
        className="btn secondary"
        disabled={disabled}
        onClick={() => setListeOuverte((v) => !v)}
      >
        Liste
      </button>
      {choisi ? (
        <p className="muted" data-testid={`${testId}-intitule`}>
          {libelleCompteChoix(choisi)}
        </p>
      ) : (
        <p className="muted">Taper le numéro, puis Tab. F4 ouvre la liste.</p>
      )}
      {listeOuverte && !disabled ? (
        <ul className="compte-numero-liste" data-testid={`${testId}-liste`}>
          {propositions.length === 0 ? (
            <li>Aucun compte de ce début de numéro.</li>
          ) : (
            propositions.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => retenir(c.id)}
                >
                  {libelleCompteChoix(c)}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
