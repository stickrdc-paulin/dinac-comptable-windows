import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = path.join(root, ".pgdata");
const action = process.argv[2] || "status";
const bin = "C:\\Program Files\\PostgreSQL\\18\\bin\\pg_ctl.exe";

if (!fs.existsSync(bin)) {
  console.error("pg_ctl introuvable:", bin);
  process.exit(1);
}
if (!fs.existsSync(data)) {
  console.error("Cluster .pgdata absent. Recréer via initdb (voir README).");
  process.exit(1);
}

const args =
  action === "start"
    ? ["-D", data, "-l", path.join(data, "pg.log"), "start"]
    : action === "stop"
      ? ["-D", data, "stop"]
      : ["-D", data, "status"];

const r = spawnSync(bin, args, { stdio: "inherit", shell: false });
process.exit(r.status ?? 1);
