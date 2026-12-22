/**
 * Smoke headless R2–R4 contre l’API live + pack jour local (sans GUI Electron).
 * Usage: node scripts/smoke-local.mjs
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";

const API = process.env.DINAC_API_URL || "https://dinac.stickrdc.cd";
const LOGIN = process.env.DINAC_LOGIN || "admin";
const PASS = process.env.DINAC_PASSWORD || "DinacProdTmp2026!";
const outDir = path.join(os.tmpdir(), `dinac-smoke-${Date.now()}`);
fs.mkdirSync(outDir, { recursive: true });

const log = [];
function ok(msg) {
  log.push(`OK  ${msg}`);
  console.log(`OK  ${msg}`);
}
function fail(msg) {
  log.push(`FAIL ${msg}`);
  console.error(`FAIL ${msg}`);
  fs.writeFileSync(path.join(outDir, "smoke.log"), log.join("\n"), "utf8");
  process.exit(1);
}

async function api(pathname, { method = "GET", token, body } = {}) {
  const headers = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(`${API}${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { status: res.status, ok: res.ok, data };
}

// R2 — login online only
const login = await api("/api/auth/login", {
  method: "POST",
  body: { login: LOGIN, password: PASS, client: "desktop" },
});
if (!login.ok || !login.data?.token) {
  fail(`login desktop: HTTP ${login.status} ${JSON.stringify(login.data)}`);
}
ok(`login desktop → token + user ${login.data.utilisateur.login}`);
const token = login.data.token;

const st = await api("/api/sync/status", { token });
if (!st.ok) fail(`sync/status ${st.status}`);
ok(`sync/status entities=${(st.data.sync?.entities || []).join(",")}`);

const pull = await api("/api/sync/pull?entity=comptes", { token });
if (!pull.ok) fail(`pull ${pull.status}`);
ok(`pull comptes count=${pull.data.count}`);

const opId = randomUUID();
const compteId = randomUUID();
const numero = `87${String(Math.floor(Math.random() * 9000) + 1000)}`;
const created_at = new Date().toISOString();
const op = {
  client_op_id: opId,
  entity: "comptes",
  action: "create",
  payload: {
    id: compteId,
    numero,
    libelle: `Smoke local ${new Date().toISOString().slice(11, 19)}`,
    classe: 8,
    type_compte: "hors_bilan",
    sens_solde: "debiteur",
  },
  created_at,
};

// Simule outbox locale + day pack (R4)
const pack = {
  format: "dinac-day-pack",
  version: 1,
  jour: created_at.slice(0, 10),
  exporte_le: created_at,
  exporteur: login.data.utilisateur,
  poste_id: randomUUID(),
  ops: [op],
  resume: { comptes: 1, ecritures: 0, total_ops: 1 },
};
const jsonPath = path.join(outDir, `DINAC-jour-${pack.jour}-smoke.dinac.json`);
const htmlPath = jsonPath.replace(/\.dinac\.json$/, ".html");
fs.writeFileSync(jsonPath, JSON.stringify(pack, null, 2), "utf8");
fs.writeFileSync(
  htmlPath,
  `<!doctype html><html><body><h1>DINAC export ${pack.jour}</h1><p>${pack.resume.total_ops} ops</p></body></html>`,
  "utf8"
);
ok(`day pack écrit ${jsonPath}`);

const imported = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
if (imported.format !== "dinac-day-pack" || imported.ops.length !== 1) {
  fail("import lecture pack");
}
ok("import lecture pack OK (idempotence client_op_id côté app)");

const push = await api("/api/sync/push", { method: "POST", token, body: { ops: [op] } });
if (push.status !== 200 && push.status !== 409) {
  fail(`push ${push.status} ${JSON.stringify(push.data)}`);
}
const applied = push.data?.applied?.[0];
if (applied?.status !== "applied" && applied?.status !== "duplicate") {
  fail(`push result ${JSON.stringify(push.data)}`);
}
ok(`push ${applied.status} numero=${numero}`);

const push2 = await api("/api/sync/push", { method: "POST", token, body: { ops: [op] } });
if (push2.data?.applied?.[0]?.status !== "duplicate") {
  fail(`idempotence attendue duplicate, got ${JSON.stringify(push2.data)}`);
}
ok("idempotence duplicate OK");

fs.writeFileSync(
  path.join(outDir, "smoke.log"),
  log.concat([`OUTDIR ${outDir}`, "ALL PASS"]).join("\n"),
  "utf8"
);
console.log(`ALL PASS — artefacts: ${outDir}`);
