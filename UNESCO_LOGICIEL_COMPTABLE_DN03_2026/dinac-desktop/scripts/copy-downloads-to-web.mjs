/**
 * Copie l'installeur + latest.yml vers dinac-comptable/public/downloads/
 * pour publication sur https://dinac.stickrdc.cd/downloads/
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.join(__dirname, "..");
const releaseDir = path.join(desktopRoot, "release");
const webDownloads = path.join(
  desktopRoot,
  "..",
  "dinac-comptable",
  "public",
  "downloads"
);

const pkg = JSON.parse(
  fs.readFileSync(path.join(desktopRoot, "package.json"), "utf8")
);
const version = pkg.version;
const setupName = `DINAC-Comptable-Setup-${version}.exe`;

fs.mkdirSync(webDownloads, { recursive: true });

// Un seul EXE (alias stable) + latest.yml qui pointe dessus — évite 2×90 Mo sur cPanel
const setupSrc = path.join(releaseDir, setupName);
const stableName = "DINAC-Comptable-Setup.exe";
const stableDest = path.join(webDownloads, stableName);
const copied = [];

if (!fs.existsSync(setupSrc)) {
  console.error("MANQUANT:", setupSrc);
  process.exit(1);
}
fs.copyFileSync(setupSrc, stableDest);
copied.push(stableDest);
console.log(`OK ${stableName}`);

const blockSrc = path.join(releaseDir, `${setupName}.blockmap`);
if (fs.existsSync(blockSrc)) {
  const blockDest = path.join(webDownloads, `${stableName}.blockmap`);
  fs.copyFileSync(blockSrc, blockDest);
  copied.push(blockDest);
}

const buf = fs.readFileSync(stableDest);
const sha512 = crypto.createHash("sha512").update(buf).digest("base64");
const yml = `version: ${version}
files:
  - url: ${stableName}
    sha512: ${sha512}
    size: ${buf.length}
path: ${stableName}
sha512: ${sha512}
releaseDate: '${new Date().toISOString()}'
`;
fs.writeFileSync(path.join(webDownloads, "latest.yml"), yml, "utf8");
copied.push(path.join(webDownloads, "latest.yml"));
console.log("OK latest.yml (url=DINAC-Comptable-Setup.exe)");

const index = {
  version,
  updated_at: new Date().toISOString(),
  setup: `/downloads/${stableName}`,
  setup_stable: `/downloads/${stableName}`,
  latest_yml: "/downloads/latest.yml",
  feed: "https://dinac.stickrdc.cd/downloads/",
};
fs.writeFileSync(
  path.join(webDownloads, "index.json"),
  JSON.stringify(index, null, 2),
  "utf8"
);
console.log(`Publié ${copied.length} fichier(s) — version ${version}`);
