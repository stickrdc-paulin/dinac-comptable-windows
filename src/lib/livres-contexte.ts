import { AsyncLocalStorage } from "async_hooks";
import type { LivreCode } from "./livres";

export type LivreStore = {
  bypass: boolean;
  livre: LivreCode | null;
  declare: boolean;
};

export const livreAls = new AsyncLocalStorage<LivreStore>();

export function livreStoreCourant(): LivreStore | undefined {
  return livreAls.getStore();
}

/** Empêche une écriture dans le livre réel si le client n’a pas déclaré le livre. */
export function assertEcritureLivreAutorisee() {
  const store = livreAls.getStore();
  if (!store || store.bypass) return;
  if (store.livre === "reel" && !store.declare) {
    throw new Error("LIVRE_REEL_REFUSE");
  }
}

export function fixerLivreRequete(livre: LivreCode, declare = true) {
  livreAls.enterWith({ bypass: false, livre, declare });
}

export async function runWithLivre<T>(
  livre: LivreCode,
  fn: () => Promise<T>,
  declare = true
): Promise<T> {
  return livreAls.run({ bypass: false, livre, declare }, fn);
}

export async function runWithLivreBypass<T>(fn: () => Promise<T>): Promise<T> {
  const prev = livreAls.getStore();
  return livreAls.run(
    { bypass: true, livre: prev?.livre ?? null, declare: prev?.declare ?? true },
    fn
  );
}
