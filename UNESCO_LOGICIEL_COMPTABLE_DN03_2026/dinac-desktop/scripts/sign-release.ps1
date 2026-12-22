# Signe les artefacts Windows DINAC (exe setup + win-unpacked) avec Authenticode.
# Prérequis : signtool (Windows SDK) + PFX (voir create-selfsigned-cert.ps1 ou EV commercial).
#
# Auto-signé (dev) :
#   .\scripts\create-selfsigned-cert.ps1
#   .\scripts\sign-release.ps1
#
# EV commercial :
#   $env:DINAC_CODESIGN_PFX = "D:\certs\stick-ev.pfx"
#   $env:DINAC_CODESIGN_PASSWORD = "***"
#   .\scripts\sign-release.ps1
#
# electron-builder peut aussi signer pendant `npm run dist` si env CSC_LINK / CSC_KEY_PASSWORD.

$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$envFile = Join-Path $root "certs\codesign.env"
if ((Test-Path $envFile) -and -not $env:DINAC_CODESIGN_PFX) {
  Get-Content $envFile | ForEach-Object {
    if ($_ -match "^([^#=]+)=(.*)$") {
      Set-Item -Path "env:$($matches[1].Trim())" -Value $matches[2].Trim()
    }
  }
}

$pfx = $env:DINAC_CODESIGN_PFX
$pwd = $env:DINAC_CODESIGN_PASSWORD
if (-not $pfx -or -not (Test-Path $pfx)) {
  throw "PFX manquant. Lancez create-selfsigned-cert.ps1 ou définissez DINAC_CODESIGN_PFX."
}
if (-not $pwd) { throw "DINAC_CODESIGN_PASSWORD manquant." }

$signtool = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin\*\x64\signtool.exe" |
  Sort-Object FullName -Descending |
  Select-Object -First 1 -ExpandProperty FullName
if (-not $signtool) { throw "signtool.exe introuvable (installez Windows SDK)." }

$targets = @()
$setup = Join-Path $root "release\DINAC-Comptable-Setup-0.1.0.exe"
$app = Join-Path $root "release\win-unpacked\DINAC Comptable.exe"
if (Test-Path $setup) { $targets += $setup }
if (Test-Path $app) { $targets += $app }
if (-not $targets.Count) { throw "Aucun exe à signer — lancez npm run dist d'abord." }

foreach ($t in $targets) {
  Write-Host "Signature: $t"
  & $signtool sign /fd SHA256 /td SHA256 /tr http://timestamp.digicert.com `
    /f $pfx /p $pwd $t
  if ($LASTEXITCODE -ne 0) { throw "signtool a échoué sur $t" }
  & $signtool verify /pa $t
}

Write-Host "Signature OK ($($targets.Count) fichier(s))."
Write-Host "Note: auto-signé ≠ confiance SmartScreen. EV commercial requis pour éditeur reconnu."
