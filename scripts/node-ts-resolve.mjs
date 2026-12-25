/** Permet à node --test d’importer des .ts dont les imports relatifs omettent l’extension. */
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const srcRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");

async function resolveExisting(baseHref, context, nextResolve) {
  const essais = /\.(ts|tsx|js|mjs|cjs|json)$/.test(baseHref)
    ? [baseHref]
    : [`${baseHref}.ts`, `${baseHref}.tsx`, `${baseHref}.js`, `${baseHref}.mjs`, baseHref];
  let dernier;
  for (const essai of essais) {
    try {
      return await nextResolve(essai, context);
    } catch (erreur) {
      dernier = erreur;
    }
  }
  throw dernier;
}

function avecAttributJson(resolved, specifier) {
  const url = resolved?.url || "";
  const json = url.endsWith(".json") || String(specifier).endsWith(".json");
  if (!json) return resolved;
  if (contextHasJsonType(resolved)) return resolved;
  return {
    ...resolved,
    importAttributes: { ...(resolved.importAttributes || {}), type: "json" },
  };
}

function contextHasJsonType(resolved) {
  return resolved?.importAttributes?.type === "json";
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const cible = pathToFileURL(path.join(srcRoot, specifier.slice(2))).href;
    return avecAttributJson(
      await resolveExisting(cible, context, nextResolve),
      specifier
    );
  }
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
  return avecAttributJson(await nextResolve(specifier, context), specifier);
}
