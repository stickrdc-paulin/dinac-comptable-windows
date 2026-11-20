/**
 * Build web → sync Capacitor → assembleDebug APK
 */
import { execFileSync, execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const javaHome =
  process.env.JAVA_HOME ||
  "C:\\Program Files\\Android\\Android Studio\\jbr";
const androidHome =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  "C:\\Users\\Admin\\AppData\\Local\\Android\\Sdk";

process.env.JAVA_HOME = javaHome;
process.env.ANDROID_HOME = androidHome;
process.env.ANDROID_SDK_ROOT = androidHome;
process.env.PATH = `${path.join(javaHome, "bin")};${process.env.PATH}`;

function run(cmd, opts = {}) {
  console.log(">", cmd);
  execSync(cmd, { cwd: root, stdio: "inherit", env: process.env, ...opts });
}

run("npm run build");
run("npx cap sync android");

const gradlew = path.join(root, "android", "gradlew.bat");
if (!fs.existsSync(gradlew)) {
  console.error("android/gradlew.bat manquant — lancer npx cap add android");
  process.exit(1);
}

execFileSync(
  gradlew,
  ["assembleDebug", "-x", "lint", "--no-daemon"],
  {
    cwd: path.join(root, "android"),
    stdio: "inherit",
    env: process.env,
    shell: true,
  }
);

const apk = path.join(
  root,
  "android",
  "app",
  "build",
  "outputs",
  "apk",
  "debug",
  "app-debug.apk"
);
const outDir = path.join(root, "release");
fs.mkdirSync(outDir, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const dest = path.join(outDir, `DINAC-Comptable-${pkg.version}.apk`);
const stable = path.join(outDir, "DINAC-Comptable.apk");
if (!fs.existsSync(apk)) {
  console.error("APK introuvable:", apk);
  process.exit(1);
}
fs.copyFileSync(apk, dest);
fs.copyFileSync(apk, stable);
console.log("OK", dest);
console.log("OK", stable);
