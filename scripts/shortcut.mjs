// Puts a Sophia shortcut on the Desktop and in the Start menu, or only in a folder you name:
//   npm run shortcut
//   npm run shortcut -- C:\Some\Folder
// Delete the shortcuts to undo it.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
if (process.platform !== "win32") {
  console.log(`Shortcuts are made for Windows only. Here, bookmark http://localhost:4747 and start Sophia with: npm run sophia`);
  process.exit(0);
}
const script = `
$ErrorActionPreference = 'Stop'
$shell = New-Object -ComObject WScript.Shell
$places = if ($env:SOPHIA_PLACE) { $env:SOPHIA_PLACE } else { 'Desktop', 'Programs' | ForEach-Object { [Environment]::GetFolderPath($_) } }
foreach ($place in $places) {
  $file = Join-Path $place 'Sophia.lnk'
  $link = $shell.CreateShortcut($file)
  $link.TargetPath = $env:SOPHIA_NODE
  $link.Arguments = 'scripts/launch.mjs --shortcut'
  $link.WorkingDirectory = $env:SOPHIA_ROOT
  $link.IconLocation = Join-Path $env:SOPHIA_ROOT 'web\\public\\icon.ico'
  $link.Description = 'Your personal reading space'
  $link.WindowStyle = 7
  $link.Save()
  Write-Output "Added $file"
}`;
const made = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { env: { ...process.env, SOPHIA_NODE: process.execPath, SOPHIA_ROOT: root, SOPHIA_PLACE: process.argv[2] ? path.resolve(process.argv[2]) : "" }, stdio: "inherit" });
process.exitCode = made.status ?? 1;
