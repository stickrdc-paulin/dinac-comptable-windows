/** Conversion USD ↔ CDF sur le même compte de trésorerie. Aucun compte inventé. */

export type SensChangeApp = "USD_VERS_CDF" | "CDF_VERS_USD";

export type CompteTresoApp = {
  id: string;
  numero: string;
  libelle: string;
  classe?: number;
  actif?: boolean;
};

function roundMoney(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

export function estCompteTresoConversion(c: CompteTresoApp) {
  if (c.actif === false) return false;
  const n = String(c.numero || "");
  return Number(c.classe) === 5 || /^(52|53|54|55|57|58)/.test(n);
}

export function lignesConversionTreso(opts: {
  compteTresoId: string;
  sens: SensChangeApp;
  montantSource: number;
  tauxDirectionUsd: number;
  libelle?: string;
}) {
  const montantSource = roundMoney(opts.montantSource);
  const taux = Number(opts.tauxDirectionUsd);
  if (!opts.compteTresoId) throw new Error("COMPTES_CHANGE_MANQUANTS");
  if (!(montantSource > 0)) throw new Error("MONTANT_INVALIDE");
  if (!(taux > 0)) throw new Error("TAUX_MANQUANT");
  const montantUsd =
    opts.sens === "USD_VERS_CDF"
      ? montantSource
      : roundMoney(montantSource / taux);
  const montantCdf =
    opts.sens === "USD_VERS_CDF"
      ? roundMoney(montantSource * taux)
      : montantSource;
  if (!(montantUsd > 0) || !(montantCdf > 0)) throw new Error("MONTANT_INVALIDE");
  const deviseSaisie = opts.sens === "USD_VERS_CDF" ? "USD" : "CDF";
  const ligne = (
    debit: number,
    credit: number,
    devise: "USD" | "CDF"
  ) => ({
    compteId: opts.compteTresoId,
    debit: roundMoney(debit),
    credit: roundMoney(credit),
    devise,
    taux_cdf: devise === "USD" ? taux : 1,
    montant_saisi: montantSource,
    devise_saisie: deviseSaisie,
    libelle: opts.libelle,
  });
  const lignes =
    opts.sens === "USD_VERS_CDF"
      ? [ligne(0, montantUsd, "USD"), ligne(montantCdf, 0, "CDF")]
      : [ligne(0, montantCdf, "CDF"), ligne(montantUsd, 0, "USD")];
  return { lignes, montantUsd, montantCdf, tauxApplique: taux };
}

export function htmlConversionTreso(opts: {
  comptes: CompteTresoApp[];
  tauxDirectionUsd: number | null;
  esc: (v: string) => string;
}): string {
  const comptes = (opts.comptes || []).filter(estCompteTresoConversion);
  const options = comptes
    .map(
      (c) =>
        `<option value="${opts.esc(String(c.id))}">${opts.esc(String(c.libelle))} · ${opts.esc(String(c.numero))}</option>`
    )
    .join("");
  const taux =
    opts.tauxDirectionUsd && opts.tauxDirectionUsd > 0
      ? `${opts.esc(String(opts.tauxDirectionUsd))} FC pour 1 USD`
      : "absent — l’ordonnateur doit le fixer";
  return `<p class="hint">Convertir sur le même compte de banque, de caisse ou de mobile money. Céder des dollars pour recevoir des francs, ou l’inverse. Le cours est celui fixé par la direction. Cette pièce n’enregistre ni gain ni perte. Les soldes natifs restent visibles.</p>
    <div><label>Banque, caisse ou mobile money</label>
      <select name="compteChangeId" id="change-compte" required>
        <option value="">— choisir le compte —</option>${options}
      </select>
    </div>
    <div><label>Sens de la conversion</label>
      <select name="sensChange" id="change-sens">
        <option value="USD_VERS_CDF">Céder des dollars, recevoir des francs</option>
        <option value="CDF_VERS_USD">Céder des francs, recevoir des dollars</option>
      </select>
    </div>
    <div><label>Montant cédé</label>
      <input name="montantChange" id="change-montant" type="number" step="0.01" min="0.01" required placeholder="0,00"/>
    </div>
    <p class="hint">Cours du jour : <strong>${taux}</strong></p>`;
}
