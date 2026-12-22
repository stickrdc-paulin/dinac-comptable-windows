/**
 * Smoke API Android (sans émulateur) : online check + login android token + pull.
 */
const API = (process.env.DINAC_API_URL || "https://dinac.stickrdc.cd").replace(/\/$/, "");

async function main() {
  const out = { api: API, checks: [] };

  try {
    const r = await fetch(API + "/", { method: "GET", redirect: "follow" });
    out.checks.push({ name: "home", ok: r.ok || r.status < 500, status: r.status });
  } catch (e) {
    out.checks.push({ name: "home", ok: false, erreur: String(e) });
  }

  try {
    const r = await fetch(API + "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ login: "", password: "", client: "android" }),
    });
    out.checks.push({
      name: "login_route",
      ok: r.status >= 400 && r.status < 500,
      status: r.status,
    });
  } catch (e) {
    out.checks.push({ name: "login_route", ok: false, erreur: String(e) });
  }

  const login = process.env.DINAC_SMOKE_LOGIN || "admin";
  const password = process.env.DINAC_SMOKE_PASSWORD || "DinacProdTmp2026!";
  {
    const r = await fetch(API + "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ login, password, client: "android" }),
    });
    const data = await r.json().catch(() => ({}));
    const ok = r.ok && Boolean(data.token) && Boolean(data.utilisateur);
    out.checks.push({
      name: "login_auth_android_token",
      ok,
      status: r.status,
      hasToken: Boolean(data.token),
    });
    if (ok) {
      const me = await fetch(API + "/api/auth/me", {
        headers: {
          Authorization: `Bearer ${data.token}`,
          Accept: "application/json",
        },
      });
      out.checks.push({ name: "auth_me", ok: me.ok, status: me.status });
      const pull = await fetch(API + "/api/sync/pull?entity=all", {
        headers: {
          Authorization: `Bearer ${data.token}`,
          Accept: "application/json",
        },
      });
      out.checks.push({ name: "sync_pull", ok: pull.ok, status: pull.status });
    }
  }

  const fs = await import("node:fs");
  const path = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const apk = path.join(root, "release", "DINAC-Comptable.apk");
  const st = fs.existsSync(apk) ? fs.statSync(apk) : null;
  out.checks.push({
    name: "apk_file",
    ok: Boolean(st && st.size > 100000),
    size: st?.size || 0,
  });

  out.ok = out.checks.every((c) => c.ok);
  console.log(JSON.stringify(out, null, 2));
  process.exit(out.ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
