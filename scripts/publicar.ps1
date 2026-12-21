# Publica la Plataforma de Auditoría STRIDE en https://auditoria.uv-ciberseguridad.org
# Uso (PowerShell, desde la carpeta del proyecto):
#   powershell -ExecutionPolicy Bypass -File scripts\publicar.ps1
# Requisitos: Docker Desktop abierto ("Engine running") y el archivo .env.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  throw 'Docker no está instalado. Instala Docker Desktop y vuelve a intentarlo.'
}
docker info *> $null
if ($LASTEXITCODE -ne 0) { throw 'Abre Docker Desktop y espera a que diga "Engine running".' }
if (-not (Test-Path .env)) { throw 'Falta el archivo .env en la carpeta del proyecto.' }

$rutaEnv = (Resolve-Path .env).Path
$texto = [IO.File]::ReadAllText($rutaEnv)
if ($texto -notmatch '(?m)^TUNNEL_TOKEN=\S+') {
  # El token se pide oculto: no queda en pantalla ni en el historial de PowerShell.
  $seguro = Read-Host 'Pega el token del túnel "stride" (no se mostrará)' -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($seguro)
  try { $pegado = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
  # Si se pegó el comando completo de Cloudflare, se toma solo la última parte (el token).
  $token = ($pegado.Trim() -split '\s+')[-1]
  if ($token -notmatch '^eyJ[A-Za-z0-9+/=_-]+$') { throw 'Eso no parece un token de Cloudflare Tunnel (empieza con eyJ).' }
  $texto = [regex]::Replace($texto, '(?m)^TUNNEL_TOKEN=.*$', { param($m) "TUNNEL_TOKEN=$token" })
  [IO.File]::WriteAllText($rutaEnv, $texto)   # UTF-8 sin BOM, conserva los saltos de línea
  Write-Host 'Token guardado en .env (este archivo nunca se sube a Git).'
}

# Imagen de Python donde el motor ejecuta los scripts (Servidor de pruebas). El motor usa --pull never,
# así que se descarga aquí una sola vez.
$imagen = 'python:3.13-slim'
if ($texto -match '(?m)^SANDBOX_IMAGEN=([A-Za-z0-9._/:@-]+)\s*$') { $imagen = $Matches[1] }
Write-Host "Descargando la imagen del sandbox ($imagen)..."
docker pull $imagen
if ($LASTEXITCODE -ne 0) { throw "No se pudo descargar la imagen $imagen." }

docker compose --profile publicar up -d --build
if ($LASTEXITCODE -ne 0) { throw 'docker compose falló; revisa los mensajes de arriba.' }
docker compose ps
Write-Host ''
Write-Host 'Listo. Abre https://auditoria.uv-ciberseguridad.org (Cloudflare te pedirá un código por correo).'
Write-Host 'Para ver el motor de auditoría:  docker compose logs motor --tail=20'
