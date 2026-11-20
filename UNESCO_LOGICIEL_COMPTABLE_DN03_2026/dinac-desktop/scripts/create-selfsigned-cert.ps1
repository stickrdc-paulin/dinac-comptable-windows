# Crée un certificat Authenticode auto-signé pour tests locaux DINAC Desktop.
# SmartScreen restera actif (éditeur inconnu) — pour production, utiliser un certificat EV commercial.
# Usage (Admin PowerShell recommandé) :
#   powershell -ExecutionPolicy Bypass -File scripts\create-selfsigned-cert.ps1

$ErrorActionPreference = "Stop"
$outDir = Join-Path $PSScriptRoot "..\certs"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$pfxPath = Join-Path $outDir "dinac-codesign-dev.pfx"
$passwordPlain = if ($env:DINAC_CODESIGN_PASSWORD) { $env:DINAC_CODESIGN_PASSWORD } else { "DinacDevSign2026!" }
$secure = ConvertTo-SecureString -String $passwordPlain -Force -AsPlainText

Write-Host "Création certificat auto-signé CN=STICK RDC SARLU (DEV) — ne résout PAS SmartScreen externe..."
$cert = New-SelfSignedCertificate `
  -Type CodeSigningCert `
  -Subject "CN=STICK RDC SARLU (DEV), O=STICK RDC SARLU, C=CD" `
  -KeyExportPolicy Exportable `
  -KeySpec Signature `
  -KeyLength 2048 `
  -HashAlgorithm SHA256 `
  -NotAfter (Get-Date).AddYears(2) `
  -CertStoreLocation "Cert:\CurrentUser\My"

Export-PfxCertificate -Cert $cert -FilePath $pfxPath -Password $secure | Out-Null
$thumb = $cert.Thumbprint

@"
DINAC_CODESIGN_PFX=$pfxPath
DINAC_CODESIGN_PASSWORD=$passwordPlain
DINAC_CODESIGN_THUMBPRINT=$thumb
"@ | Set-Content (Join-Path $outDir "codesign.env") -Encoding ascii

Write-Host "OK PFX: $pfxPath"
Write-Host "Thumbprint: $thumb"
Write-Host "Mot de passe: (voir certs/codesign.env — ne pas committer)"
Write-Host "Importer aussi dans Cert:\CurrentUser\Root pour confiance locale (optionnel)."
