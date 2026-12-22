/** Session de test : le jeton est lu dans DINAC_TEST_BEARER, hors requête Next. */
export async function headers() {
  const jeton = String(process.env.DINAC_TEST_BEARER || "").trim();
  return {
    get(nom) {
      if (String(nom || "").toLowerCase() !== "authorization") return null;
      return jeton ? `Bearer ${jeton}` : null;
    },
  };
}

export async function cookies() {
  return {
    get() {
      return undefined;
    },
  };
}
