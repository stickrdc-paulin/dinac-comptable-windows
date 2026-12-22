import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;
const release = path.join(root, "release");
const name = `DINAC-Comptable-Setup-${version}.exe`;
const exe = path.join(release, name);
const ymlPath = path.join(release, "latest.yml");

if (!fs.existsSync(exe)) {
  console.error("EXE manquant:", exe);
  process.exit(1);
}

if (fs.existsSync(ymlPath)) {
  console.log("latest.yml déjà présent");
  process.exit(0);
}

const buf = fs.readFileSync(exe);
const sha512 = crypto.createHash("sha512").update(buf).digest("base64");
const size = buf.length;
const yml = `version: ${version}
files:
  - url: ${name}
    sha512: ${sha512}
    size: ${size}
path: ${name}
sha512: ${sha512}
releaseDate: '${new Date().toISOString()}'
`;
fs.writeFileSync(ymlPath, yml, "utf8");
console.log("OK wrote", ymlPath);
