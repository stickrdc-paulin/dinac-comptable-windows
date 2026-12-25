"use client";

import {
  KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  comptesDontNumeroCommence,
  resoudreCompteParSaisie,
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
  const [saisie, setSaisie] = useState(choisi ? libelleCompteChoix(choisi) : "");
  const [listeOuverte, setListeOuverte] = useState(false);
  const champRef = useRef<HTMLTextAreaElement>(null);
  const propositions = useMemo(
    () => comptesDontNumeroCommence(comptes, saisie).slice(0, 30),
    [comptes, saisie]
  );

  useEffect(() => {
    setSaisie(choisi ? libelleCompteChoix(choisi) : "");
  }, [choisi?.id, choisi?.numero, choisi?.libelle, value]);

  useEffect(() => {
    const champ = champRef.current;
    if (!champ) return;
    champ.style.height = "auto";
    const bordure = champ.offsetHeight - champ.clientHeight;
    champ.style.height = `${champ.scrollHeight + bordure}px`;
  }, [saisie]);

  function retenir(id: string) {
    const compte = comptes.find((c) => c.id === id);
    onChange(id);
    setSaisie(compte ? libelleCompteChoix(compte) : "");
    setListeOuverte(false);
  }

  function appliquerSaisie(brut: string) {
    setSaisie(brut);
    const exact = resoudreCompteParSaisie(comptes, brut);
    if (exact) {
      onChange(exact.id);
      setListeOuverte(false);
      return;
    }
    if (!brut.trim()) onChange("");
  }

  function surTouche(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "F4") {
      e.preventDefault();
      setListeOuverte(true);
      return;
    }
    if (e.key === "Tab" || e.key === "Enter") {
      if (e.key === "Enter") e.preventDefault();
      const exact = resoudreCompteParSaisie(comptes, saisie);
      const premier = propositions[0];
      if (exact) {
        retenir(exact.id);
        return;
      }
      if (premier && saisie.trim()) {
        retenir(premier.id);
      }
    }
    if (e.key === "Escape") setListeOuverte(false);
  }

  return (
    <div className="compte-numero-champ">
      <textarea
        ref={champRef}
        data-testid={testId}
        rows={1}
        value={saisie}
        title={choisi ? libelleCompteChoix(choisi) : undefined}
        onChange={(e) => appliquerSaisie(e.target.value)}
        onFocus={() => setListeOuverte(true)}
        onKeyDown={surTouche}
        placeholder={placeholder || "Nom ou numéro du compte"}
        autoComplete="off"
        disabled={disabled}
        required={required && !value}
        aria-label="Nom ou numéro du compte"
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
        <p className="compte-numero-choisi" data-testid={`${testId}-intitule`}>
          {libelleCompteChoix(choisi)}
        </p>
      ) : (
        <p className="muted">
          Choisir le compte par son nom. Le libellé officiel et le numéro
          restent affichés. Tab retient le choix. F4 ouvre la liste.
        </p>
      )}
      {listeOuverte && !disabled ? (
        <ul className="compte-numero-liste" data-testid={`${testId}-liste`}>
          {propositions.length === 0 ? (
            <li>Aucun compte de ce nom ni de ce numéro.</li>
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
