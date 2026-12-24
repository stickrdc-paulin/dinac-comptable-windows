import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

function loadEnv() {
  for (const name of [".env.local", ".env"]) {
    const envPath = path.join(root, name);
    if (!fs.existsSync(envPath)) continue;
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^([^#=]+)=(.*)$/);
      if (m && !process.env[m[1].trim()]) {
        process.env[m[1].trim()] = m[2].trim();
      }
    }
  }
}

loadEnv();

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquant");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);
  // Toujours (re)créer dinac_uuid avant patches — bases partielles / cPanel
  await client.query(`
CREATE OR REPLACE FUNCTION dinac_uuid() RETURNS uuid
LANGUAGE sql
AS $$
  SELECT (
    lpad(to_hex((random() * 4294967295)::bigint), 8, '0') ||
    lpad(to_hex((random() * 65535)::bigint), 4, '0') ||
    '4' ||
    lpad(to_hex((random() * 4095)::bigint), 3, '0') ||
    substr('89ab', 1 + (floor(random() * 4))::int, 1) ||
    lpad(to_hex((random() * 4095)::bigint), 3, '0') ||
    lpad(to_hex((random() * 281474976710655)::bigint), 12, '0')
  )::uuid;
$$;`);
  console.log("dinac_uuid OK");

  const schemaPath = path.join(root, "sql", "schema.sql");
  try {
    await client.query(fs.readFileSync(schemaPath, "utf8"));
    console.log("Schema de base OK");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/already exists/i.test(msg)) {
      console.log("Schema déjà présent — patches uniquement");
    } else {
      throw e;
    }
  }

  const patchDir = path.join(root, "sql", "patches");
  if (fs.existsSync(patchDir)) {
    const files = fs
      .readdirSync(patchDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    for (const f of files) {
      await client.query(fs.readFileSync(path.join(patchDir, f), "utf8"));
      console.log(`Patch OK: ${f}`);
    }
  }
  console.log("Migration OK");
} finally {
  await client.end();
}
