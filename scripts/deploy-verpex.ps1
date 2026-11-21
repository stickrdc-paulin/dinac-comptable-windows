# Déploie dinac-comptable (standalone) vers stickrdc@209.42.31.98:/home/stickrdc/dinac
# Usage: powershell -ExecutionPolicy Bypass -File scripts\deploy-verpex.ps1
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$sshKey = if ($env:DINAC_SSH_KEY) { $env:DINAC_SSH_KEY } else { "C:\Users\Admin\.ssh\bigpay_rsa" }
$host_ = "stickrdc@209.42.31.98"
$remote = "/home/stickrdc/dinac"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$tarball = Join-Path $env:TEMP "dinac-deploy-$stamp.tgz"

Push-Location $root
try {
  Write-Host "Build Next standalone..."
  npm run build
  $stand = Join-Path $root ".next\standalone"
  $static = Join-Path $root ".next\static"
  if (-not (Test-Path $stand)) { throw "standalone manquant" }

  # Assurer public/downloads dans standalone
  $pubSrc = Join-Path $root "public"
  $pubDest = Join-Path $stand "public"
  if (Test-Path $pubSrc) {
    robocopy $pubSrc $pubDest /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
  }
  $staticDest = Join-Path $stand ".next\static"
  New-Item -ItemType Directory -Force -Path (Split-Path $staticDest) | Out-Null
  if (Test-Path $static) {
    robocopy $static $staticDest /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
  }
  foreach ($extra in @("sql", "scripts")) {
    $s = Join-Path $root $extra
    if (Test-Path $s) {
      robocopy $s (Join-Path $stand $extra) /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
    }
  }
  # .env production local secret si présent
  $envProd = "E:\STICKHOSTING\.secrets\dinac_env_production"
  if (Test-Path $envProd) {
    Copy-Item $envProd (Join-Path $stand ".env") -Force
  }

  Write-Host "Tar $tarball ..."
  if (Test-Path $tarball) { Remove-Item $tarball -Force }
  tar -czf $tarball -C $stand .

  Write-Host "Upload scp..."
  scp -i $sshKey -o StrictHostKeyChecking=accept-new $tarball "${host_}:/tmp/dinac-deploy.tgz"

  Write-Host "Extract + restart Passenger..."
  ssh -i $sshKey -o StrictHostKeyChecking=accept-new $host_ @"
set -e
mkdir -p $remote/tmp $remote/public/downloads
# garder .env serveur si absent du tarball
if [ -f $remote/.env ] && [ ! -f /tmp/dinac-env-bak ]; then cp $remote/.env /tmp/dinac-env-bak; fi
tar -xzf /tmp/dinac-deploy.tgz -C $remote
if [ -f /tmp/dinac-env-bak ] && [ ! -f $remote/.env ]; then cp /tmp/dinac-env-bak $remote/.env; fi
# bcryptjs souvent hors standalone
if [ -d $remote/node_modules/bcryptjs ]; then true; else
  mkdir -p $remote/node_modules
fi
# Purger caches Next/Passenger qui sinon servent l'ancien HTML (login ISR)
rm -rf $remote/.next/server/route-cache $remote/.next/cache || true
pkill -f 'next-server' || true
touch $remote/tmp/restart.txt
rm -f /tmp/dinac-deploy.tgz
echo DEPLOY_OK
"@
  Write-Host "Deploy terminé."
}
finally {
  Pop-Location
  if (Test-Path $tarball) { Remove-Item $tarball -Force -ErrorAction SilentlyContinue }
}
