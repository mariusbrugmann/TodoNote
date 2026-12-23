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
Start-Process .\setup.exe; sleep 4; $r=Win setup; Write-Host "size $($r.r-$r.l) x $($r.b-$r.t)"; Snap 01-start
Keys '{TAB}'; Snap 02-tab; Click $r 60 328; Snap 03-toggled
$q=$r; [W]::SetCursorPos($r.l+200,$r.t+30)|Out-Null;[W]::mouse_event(2,0,0,0,0);sleep -m 100;foreach($i in 1..6){[W]::SetCursorPos($r.l+200-$i*10,$r.t+30-$i*8)|Out-Null;sleep -m 40};[W]::mouse_event(4,0,0,0,0);sleep -m 300;$r=Win setup;Write-Host "dragged by $($r.l-$q.l),$($r.t-$q.t)"
Click $r 100 272; foreach($i in 1..4){Snap "04-progress$i";sleep -m 250}
sleep 9; Write-Host "installer closed: $(-not (Get-Process setup -EA 0)); app running: $([bool](Get-Process todonote -EA 0)); desktop shortcut (was turned off): $(Test-Path $lnk)"
$r=Win todonote; sleep 1; Snap 05-app
Keys 'Harbour game{ENTER}'; sleep 1; Click $r 90 135; Keys 'Design levels{ENTER}'; Keys '{ESC}'; sleep 1; Snap 06-todo
$i=New-Object Drawing.Bitmap 400,180;$g=[Drawing.Graphics]::FromImage($i);$g.Clear([Drawing.Color]::SteelBlue);[System.Windows.Forms.Clipboard]::SetImage($i)
Click $r 600 330; Keys 'Pasted from the clipboard:{ENTER}'; Keys '^v'; sleep 2; Snap 07-pasted
Keys '^2'; sleep 1; Snap 08-board; Keys '^3'; sleep 1; Snap 09-calendar
Stop-Process -Name todonote -Force -EA 0; sleep 1
Set-ItemProperty $un DisplayVersion '0.1.0'; Start-Process .\setup.exe; sleep 3; $r=Win setup; Snap 10-update; Keys '{ENTER}'; sleep 8
Write-Host "updated to $((gp $un).DisplayVersion); running: $([bool](Get-Process todonote -EA 0))"; $null=Win todonote; Snap 11-after-update
Stop-Process -Name todonote -Force -EA 0; sleep 1
Start-Process .\setup.exe; sleep 3; $r=Win setup; Snap 12-again; Keys '{ESC}'; sleep 1; Write-Host "escape closes: $(-not (Get-Process setup -EA 0))"
Start-Process "$dir\uninstall.exe"; sleep 4; Snap 13-uninstall
$p=Get-Process | ?{$_.MainWindowTitle -like '*TodoNote*'} | select -First 1; $r=New-Object W+R;[W]::GetWindowRect($p.MainWindowHandle,[ref]$r)|Out-Null;[W]::SetForegroundWindow($p.MainWindowHandle)|Out-Null
Click $r 60 267; Snap 14-delete-data; Click $r 60 267; Click $r 110 330; sleep 5
Write-Host "removed: $(-not (Test-Path "$dir\todonote.exe")); registry gone: $(-not (Test-Path $un)); notes kept: $(Test-Path "$env:APPDATA\app.todonote.desktop\todonote.db")"
Start-Process .\setup150.exe; sleep 4; $r=Win setup150; Write-Host "150: $($r.r-$r.l) x $($r.b-$r.t)"; Snap 15-scale150; Keys '{ENTER}'; sleep 8; Write-Host "shortcut on by default: $(Test-Path $lnk)"; $null=Win todonote; Snap 16-notes-back
Stop-Process -Name todonote -Force -EA 0; & .\setup.exe /S | Out-Null; sleep 5; Write-Host "silent install starts nothing: $(-not (Get-Process todonote -EA 0))"
Stop-Transcript | Out-Null; exit 0
