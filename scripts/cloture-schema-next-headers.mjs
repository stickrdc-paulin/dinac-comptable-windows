/** Résout next/headers vers le simulacre du test de schéma de clôture. */
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "next/headers") {
    return {
      shortCircuit: true,
      url: new URL("./cloture-schema-next-headers-impl.mjs", import.meta.url).href,
    };
  }
  return nextResolve(specifier, context);
}
