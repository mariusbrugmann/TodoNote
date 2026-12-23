Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type @"
using System;using System.Runtime.InteropServices;
public class W{[DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);[DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);
[DllImport("user32.dll")]public static extern void mouse_event(uint f,int x,int y,uint d,IntPtr e);
[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);public struct R{public int l,t,r,b;}}
"@
mkdir -Force shots | Out-Null; Start-Transcript shots\log.txt | Out-Null
(New-Object -ComObject Shell.Application).MinimizeAll(); sleep 1
function Snap($n){$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds;$i=New-Object Drawing.Bitmap $b.Width,$b.Height;$g=[Drawing.Graphics]::FromImage($i);$g.CopyFromScreen(0,0,0,0,$i.Size);$i.Save("$pwd\shots\$n.png")}
function Win($name){$p=Get-Process $name -EA 0|?{$_.MainWindowHandle -ne 0}|select -First 1; if($p){[W]::SetForegroundWindow($p.MainWindowHandle)|Out-Null;$r=New-Object W+R;[W]::GetWindowRect($p.MainWindowHandle,[ref]$r)|Out-Null;$r}else{Write-Host "no window: $name"}}
function Click($r,$x,$y){[W]::SetCursorPos($r.l+$x,$r.t+$y)|Out-Null;sleep -m 150;[W]::mouse_event(2,0,0,0,0);sleep -m 80;[W]::mouse_event(4,0,0,0,0);sleep -m 400}
function Keys($k){[System.Windows.Forms.SendKeys]::SendWait($k);sleep -m 400}
$lnk="$env:USERPROFILE\Desktop\TodoNote.lnk"; $dir="$env:LOCALAPPDATA\TodoNote"; $un='HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\TodoNote'

$t='HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; Set-ItemProperty $t AppsUseLightTheme 0; Set-ItemProperty $t SystemUsesLightTheme 0
Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\DWM' AccentColor 0xff1a7ae8
& .\old.exe /S | Out-Null; $n=0; while(-not (Test-Path "$dir\todonote.exe") -and $n++ -lt 20){sleep 1}
Start-Process "$dir\todonote.exe"; sleep 14; $r=Win todonote; Keys 'Old project{ENTER}'; sleep 2; Snap 01-old
Write-Host "app open while updating: $([bool](Get-Process todonote -EA 0))"
Start-Process .\setup.exe; sleep 3; $r=Win setup; Snap 02-update; Keys '{ENTER}'; sleep 2; Snap 03-updating; sleep 2; Keys '{ENTER}'; sleep 1; Snap 04-app-starting; sleep 9
Write-Host "version $((gp $un).DisplayVersion); running: $([bool](Get-Process todonote -EA 0))"; $r=Win todonote; Snap 05-updated
Keys '^1'; sleep 1; Snap 06-notes
[W]::SetForegroundWindow((Get-Process todonote|?{$_.MainWindowHandle -ne 0}|select -First 1).MainWindowHandle)|Out-Null
Click $r 90 170; Snap 07-add; Keys 'Design levels{ENTER}'; Keys '{ESC}'; sleep 1; Click $r 90 170; sleep 1; Snap 08-page
$i=New-Object Drawing.Bitmap 400,180;$g=[Drawing.Graphics]::FromImage($i);$g.Clear([Drawing.Color]::SteelBlue);[System.Windows.Forms.Clipboard]::SetImage($i)
Click $r 640 420; Keys 'Pasted from the clipboard:{ENTER}'; Keys '^v'; sleep 2; Snap 09-pasted
Keys '^2'; sleep 1; Snap 10-board; Keys '^3'; sleep 1; Snap 11-calendar
Stop-Process -Name todonote -Force; sleep 1; Start-Process "$dir\todonote.exe"; sleep 1; Snap 12-start-flash; sleep 7; $null=Win todonote; Keys '^1'; sleep 2; Snap 13-restarted
Stop-Transcript | Out-Null; exit 0
