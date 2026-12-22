# DINAC Comptable — Android

Client Android (Capacitor + Vite) · **STICK RDC SARLU** · même schéma que Windows :

1. **Login uniquement en ligne** (API `dinac.stickrdc.cd`)
2. Session locale offline (Preferences + cache sync)
3. **Sync auto** au retour réseau (push outbox + pull `entity=all`)
4. **Export jour** `dinac-day-pack` (Documents + partage)

## Build APK

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"   # JDK 21+
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
cd E:\STICKHOSTING\UNESCO_LOGICIEL_COMPTABLE_DN03_2026\dinac-android
npm install
npx cap add android   # une fois
npm run apk
npm run smoke
npm run publish:github
```

## Téléchargement

https://github.com/stickrdc-paulin/dinac-comptable-android/releases/latest/download/DINAC-Comptable.apk

## Notes

- APK **debug** pour la tranche 0.1.x (formation / essais Stick). Signature Play Store = suite.
- Installations hors Play : Android peut avertir « source inconnue » — autoriser l’install depuis le navigateur / fichiers.
