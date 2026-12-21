# Builds BallxPitTracker.dll and packs it with a copy of the site for phones.
#   .\build.ps1                 build into mod\dist\BallxPitTracker
#   .\build.ps1 -Install        also copy that folder into the game's BepInEx\plugins
#   .\build.ps1 -GameDir "D:\Games\BALLxPIT"
param(
  [string]$GameDir = "C:\Program Files (x86)\Steam\steamapps\common\BALLxPIT",
  [switch]$Install
)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = Split-Path -Parent $here

dotnet build "$here\BallxPitTracker.csproj" -c Release "-p:GameDir=$GameDir"
if ($LASTEXITCODE -ne 0) { throw "Build failed" }

$out = Join-Path $here "dist\BallxPitTracker"
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force "$out\site" | Out-Null
Copy-Item "$here\bin\Release\BallxPitTracker.dll" $out

# The site copy keeps the repo layout, so its relative paths work unchanged.
foreach ($dir in @("draft", "data", "img")) {
  Copy-Item -Recurse "$repo\$dir" "$out\site\$dir"
}
New-Item -ItemType Directory -Force "$out\site\design-system" | Out-Null
Copy-Item "$repo\design-system\tokens.css" "$out\site\design-system\"
Get-ChildItem -Recurse -Force $out -Include "Thumbs.db", "desktop.ini", ".DS_Store" | Remove-Item -Force

Write-Host "Packed: $out"
if ($Install) {
  $dest = Join-Path $GameDir "BepInEx\plugins\BallxPitTracker"
  if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
  Copy-Item -Recurse $out $dest
  Write-Host "Installed: $dest"
}
