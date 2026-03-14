$WshShell = New-Object -ComObject WScript.Shell
$ShortcutPath = Join-Path $env:USERPROFILE 'Desktop\Golf Dashboard.lnk'
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = 'C:\Windows\System32\cmd.exe'
$Shortcut.Arguments = '/K cd /d "C:\Users\jmatj\Golf Dashboard v2" && npm start'
$Shortcut.WorkingDirectory = 'C:\Users\jmatj\Golf Dashboard v2'
$Shortcut.IconLocation = 'C:\Users\jmatj\Golf Dashboard v2\icons\icon-192.png'
$Shortcut.Save()
Write-Output "Shortcut created at $ShortcutPath"
