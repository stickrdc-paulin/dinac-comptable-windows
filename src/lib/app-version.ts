/** Version build web DINAC (affichée + vérif. manuelle). */
import packageJson from "../../package.json";

export const APP_VERSION = String(
  process.env.NEXT_PUBLIC_APP_VERSION || packageJson.version || "0.0.0"
);

export const APP_BUILD_LABEL = String(
  process.env.NEXT_PUBLIC_APP_BUILD ||
    process.env.DINAC_BUILD_ID ||
    ""
).slice(0, 16);

export type VersionPayload = {
  version: string;
  build: string;
  nom: string;
  canal: "web";
};

export function versionPayload(): VersionPayload {
  return {
    version: APP_VERSION,
    build: APP_BUILD_LABEL,
    nom: "DINAC Comptable",
    canal: "web",
  };
}
