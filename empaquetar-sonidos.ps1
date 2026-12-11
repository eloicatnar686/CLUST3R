# Empaqueta los sonidos de la carpeta sonidos\ en js\sonidos-propios.js (base64) para que el juego
# pueda usarlos también abriendo index.html con doble clic (file://), sin servidor.
# Nombre del archivo = ranura del sonido. Variantes: añade _1, _2... (p. ej. explosion_1.ogg, explosion_2.ogg).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$dir = Join-Path $root 'sonidos'
$out = Join-Path $root 'js\sonidos-propios.js'
$known = @('motor_misil','dron','viento','ciws','explosion','explosion_grande','explosion_lejana','nuclear','impacto','escudo',
  'senuelos','lanzamiento_sam','agua','trueno','suelta','motor_avion','postcombustion','ignicion','carga_misil',
  'alarma_misil','alarma_fijado','alarma_altitud','alarma_combustible','alarma_danos','alarma_maestra','alarma_lanzamiento','alarma_caza','sirena','radio',
  'interfaz_click','interfaz_ok','interfaz_error','intro_misil','intro_explosion')
function Get-Slot([string]$name) {
  $s = $name.ToLowerInvariant().Normalize([Text.NormalizationForm]::FormD) -replace '\p{Mn}', ''
  $s = $s -replace '[\s\-]+', '_'
  return ($s -replace '_\d+$', '')
}
if (-not (Test-Path $dir)) { New-Item -ItemType Directory $dir | Out-Null }
$files = Get-ChildItem $dir -File | Where-Object { $_.Extension -match '^\.(ogg|mp3|wav|m4a|flac|opus)$' } | Sort-Object Name
$groups = [ordered]@{}
foreach ($f in $files) {
  $slot = Get-Slot $f.BaseName
  if (-not $groups.Contains($slot)) { $groups[$slot] = New-Object System.Collections.ArrayList }
  [void]$groups[$slot].Add([Convert]::ToBase64String([IO.File]::ReadAllBytes($f.FullName)))
  $mark = if ($known -contains $slot) { 'OK ' } else { '?? ' }
  Write-Host ("  {0} {1,-34} -> {2}" -f $mark, $f.Name, $slot)
}
$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine('// Sonidos propios de la carpeta sonidos/ (base64, para que funcionen también desde file://).')
[void]$sb.AppendLine('// Este archivo lo genera empaquetar-sonidos.bat: no lo edites a mano.')
[void]$sb.AppendLine('window.SFX_USER = {')
foreach ($k in $groups.Keys) {
  [void]$sb.Append("  '$k': [")
  [void]$sb.Append((($groups[$k] | ForEach-Object { "'$_'" }) -join ', '))
  [void]$sb.AppendLine('],')
}
[void]$sb.AppendLine('};')
[IO.File]::WriteAllText($out, $sb.ToString(), (New-Object System.Text.UTF8Encoding $false))
Write-Host ''
Write-Host ("{0} archivo(s) en {1} ranura(s) -> js\sonidos-propios.js" -f $files.Count, $groups.Count)
$unknown = @($groups.Keys | Where-Object { $known -notcontains $_ })
if ($unknown.Count) { Write-Host ('Aviso: estas ranuras no las usa el juego (revisa el nombre): ' + ($unknown -join ', ')) -ForegroundColor Yellow }
