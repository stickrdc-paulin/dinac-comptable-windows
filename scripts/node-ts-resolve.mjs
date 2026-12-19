/** Permet à node --test d’importer des .ts dont les imports relatifs omettent l’extension. */
export async function resolve(specifier, context, nextResolve) {
  if (
    specifier.startsWith(".") &&
    !/\.(ts|tsx|js|mjs|cjs|json)$/.test(specifier)
  ) {
    try {
      return await nextResolve(`${specifier}.ts`, context);
    } catch {
      /* repli sur la résolution par défaut */
    }
  }
  return nextResolve(specifier, context);
}
