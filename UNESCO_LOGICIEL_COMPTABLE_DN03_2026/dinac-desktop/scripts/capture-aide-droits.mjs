/**
 * Capture screenshots Aide FAQ + Lecteur menus (CDP Electron).
 * Force logout puis login Lecteur pour éviter une session admin résiduelle.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const exe = path.join(root, "release", "win-unpacked", "DINAC Comptable.exe");
const outDir =
  process.env.DINAC_SHOT_DIR ||
  path.join(
    "C:",
    "Users",
    "Admin",
    "AppData",
    "Local",
    "Cursor",
    "AgentStores",
    "cursor_agent_stores",
    "bc-0d945b9d-87dd-400c-81f8-02b07606b0b1",
    "files",
    "media"
  );
const PORT = 9334;
const LOGIN = process.env.DINAC_LOGIN || "lecture";
const PASS = process.env.DINAC_PASSWORD || "DinacLecture2026!";

fs.mkdirSync(outDir, { recursive: true });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    http
      .get(url, (res) => {
        let raw = "";
        res.on("data", (c) => (raw += c));
        res.on("end", () => {
          try {
            resolve(JSON.parse(raw));
          } catch (e) {
            reject(e);
          }
        });
      })
      .on("error", reject);
  });
}

async function waitCdp(timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const list = await getJson(`http://127.0.0.1:${PORT}/json/list`);
      const page = list.find(
        (t) => t.type === "page" && t.webSocketDebuggerUrl
      );
      if (page) return page;
    } catch {
      /* retry */
    }
    await sleep(500);
  }
  throw new Error("CDP page timeout");
}

async function cdpCall(wsUrl, method, params = {}) {
  const { default: WebSocket } = await import("ws");
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const id = Math.floor(Math.random() * 1e9);
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error(`CDP timeout ${method}`));
    }, 45000);
    ws.on("open", () => {
      ws.send(JSON.stringify({ id, method, params }));
    });
    ws.on("message", (buf) => {
      const msg = JSON.parse(String(buf));
      if (msg.id !== id) return;
      clearTimeout(timer);
      ws.close();
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    });
    ws.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
  });
}

async function evalExpr(ws, expression, awaitPromise = false) {
  const r = await cdpCall(ws, "Runtime.evaluate", {
    expression,
    awaitPromise,
    returnByValue: true,
  });
  return r.result?.value;
}

async function main() {
  spawn("taskkill", ["/F", "/IM", "DINAC Comptable.exe"], { stdio: "ignore" });
  await sleep(1500);

  if (!fs.existsSync(exe)) throw new Error(`EXE manquant: ${exe}`);
  const child = spawn(exe, [`--remote-debugging-port=${PORT}`], {
    cwd: path.dirname(exe),
    detached: true,
    stdio: "ignore",
  });
  child.unref();
  console.log("PID", child.pid);

  try {
    const page = await waitCdp();
    const ws = page.webSocketDebuggerUrl;
    console.log("CDP", page.title || page.url);
    await sleep(3000);

    // Logout si session déjà ouverte
    await evalExpr(
      ws,
      `(async () => {
        const btn = document.getElementById('btn-logout');
        if (btn) { btn.click(); await new Promise(r => setTimeout(r, 800)); }
        try { await window.dinac.logout(); } catch (e) {}
        return true;
      })()`,
      true
    );
    await sleep(1500);

    // Login Lecteur
    const loginRes = await evalExpr(
      ws,
      `(async () => {
        const login = document.getElementById('login');
        const pass = document.getElementById('password');
        if (!login || !pass) {
          return { ok: false, reason: 'no-form', text: document.body.innerText.slice(0, 240) };
        }
        login.value = ${JSON.stringify(LOGIN)};
        pass.value = ${JSON.stringify(PASS)};
        login.dispatchEvent(new Event('input', { bubbles: true }));
        pass.dispatchEvent(new Event('input', { bubbles: true }));
        const form = document.getElementById('login-form');
        if (form) {
          form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        }
        return { ok: true };
      })()`,
      true
    );
    console.log("login submit", loginRes);

    let state = null;
    for (let i = 0; i < 50; i++) {
      state = await evalExpr(
        ws,
        `({
          hasShell: !!document.querySelector('.shell'),
          user: (document.querySelector('.topbar-user')||{}).textContent || '',
          nav: Array.from(document.querySelectorAll('.nav-mod')).map(b => b.textContent.trim()),
          err: (document.querySelector('.err')||{}).textContent || ''
        })`
      );
      if (state?.hasShell && /Lecteur|lecture/i.test(state.user)) break;
      if (state?.err) console.log("err", state.err);
      await sleep(600);
    }
    console.log("user", state?.user);
    console.log("nav", state?.nav);
    if (!state?.hasShell || !/Lecteur|lecture/i.test(state.user || "")) {
      throw new Error(
        `Pas en session Lecteur: ${JSON.stringify(state).slice(0, 500)}`
      );
    }
    if ((state.nav || []).some((n) => /Saisie d.écritures/i.test(n))) {
      throw new Error("Saisie encore visible pour Lecteur — filtre KO");
    }
    if ((state.nav || []).some((n) => /Droits|utilisateurs/i.test(n))) {
      throw new Error("Utilisateurs encore visible pour Lecteur — filtre KO");
    }

    await sleep(800);
    let shot = await cdpCall(ws, "Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
    });
    const lecteurPath = path.join(outDir, "dinac-windows-droits-lecteur.png");
    fs.writeFileSync(lecteurPath, Buffer.from(shot.data, "base64"));
    console.log("Wrote", lecteurPath);

    await evalExpr(
      ws,
      `(() => {
        const btn = Array.from(document.querySelectorAll('.nav-mod')).find(b => /Guide|FAQ/i.test(b.textContent||''));
        if (btn) btn.click();
        return !!btn;
      })()`
    );
    await sleep(1200);
    shot = await cdpCall(ws, "Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
    });
    const aidePath = path.join(outDir, "dinac-aide-faq.png");
    fs.writeFileSync(aidePath, Buffer.from(shot.data, "base64"));
    console.log("Wrote", aidePath);
  } finally {
    try {
      process.kill(child.pid);
    } catch {
      /* ignore */
    }
    spawn("taskkill", ["/F", "/IM", "DINAC Comptable.exe"], { stdio: "ignore" });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
