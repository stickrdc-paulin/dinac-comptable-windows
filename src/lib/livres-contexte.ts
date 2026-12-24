import { AsyncLocalStorage } from "async_hooks";
import type { LivreCode } from "./livres";

export type LivreStore = {
  bypass: boolean;
  livre: LivreCode | null;
};

export const livreAls = new AsyncLocalStorage<LivreStore>();

export function livreStoreCourant(): LivreStore | undefined {
  return livreAls.getStore();
}

export function fixerLivreRequete(livre: LivreCode) {
  livreAls.enterWith({ bypass: false, livre });
}

export async function runWithLivre<T>(
  livre: LivreCode,
  fn: () => Promise<T>
): Promise<T> {
  return livreAls.run({ bypass: false, livre }, fn);
}

export async function runWithLivreBypass<T>(fn: () => Promise<T>): Promise<T> {
  const prev = livreAls.getStore();
  return livreAls.run(
    { bypass: true, livre: prev?.livre ?? null },
    fn
  );
}
