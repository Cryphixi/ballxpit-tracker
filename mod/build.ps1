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
Copy-Item "$repo\LICENSE" "$out\LICENSE.txt"
Copy-Item "$here\README.md" $out

# The site copy keeps the repo layout, so its relative paths work unchanged.
foreach ($item in @("index.html", "app.css", "coach.js", "sw.js", "manifest.json", "js", "fonts", "icons", "data", "img")) {
  Copy-Item -Recurse "$repo\$item" "$out\site\$item"
}
New-Item -ItemType Directory -Force "$out\site\design-system" | Out-Null
Copy-Item "$repo\design-system\tokens.css" "$out\site\design-system\"
Get-ChildItem -Recurse -Force $out -Include "Thumbs.db", "desktop.ini", ".DS_Store" | Remove-Item -Force

# Nothing in the download may name this PC's user folder.
$user = [regex]::Escape("\Users\$env:USERNAME\")
$leaks = Get-ChildItem -Recurse -File $out -Include *.dll, *.js, *.css, *.html, *.json, *.md, *.txt | Where-Object {
  [Text.Encoding]::GetEncoding(28591).GetString([IO.File]::ReadAllBytes($_.FullName)) -match $user }
if ($leaks) { throw "These files contain your user folder: $($leaks.FullName -join ', ')" }

Write-Host "Packed: $out"
if ($Install) {
  $dest = Join-Path $GameDir "BepInEx\plugins\BallxPitTracker"
  if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
  Copy-Item -Recurse $out $dest
  Write-Host "Installed: $dest"
}
