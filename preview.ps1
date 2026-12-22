Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type @"
using System;using System.Runtime.InteropServices;
public class W{[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,string l,uint f,uint t,out IntPtr r);
[DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);}
"@
mkdir -Force shots | Out-Null
function Snap($n){$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds;$i=New-Object Drawing.Bitmap $b.Width,$b.Height;$g=[Drawing.Graphics]::FromImage($i);$g.CopyFromScreen(0,0,0,0,$i.Size);$i.Save("$pwd\shots\$n.png")}
function Front($name){$p=Get-Process $name -EA 0|?{$_.MainWindowHandle -ne 0}|select -First 1; if($p){[W]::SetForegroundWindow($p.MainWindowHandle)|Out-Null}; sleep 1}
function Keys($k){[System.Windows.Forms.SendKeys]::SendWait($k)}
function Theme($light,[byte[]]$rgb){
  $k='HKCU:\Software\Microsoft\Windows\CurrentVersion'
  Set-ItemProperty "$k\Themes\Personalize" AppsUseLightTheme $light -Type DWord
  Set-ItemProperty "$k\Themes\Personalize" SystemUsesLightTheme $light -Type DWord
  $pal=@(); foreach($f in 1.6,1.4,1.2,1,0.8,0.6,0.4,1){foreach($c in $rgb){$pal+=[byte][Math]::Min(255,$c*$f)};$pal+=[byte]0}
  if(!(Test-Path "$k\Explorer\Accent")){New-Item "$k\Explorer\Accent" -Force|Out-Null}
  Set-ItemProperty "$k\Explorer\Accent" AccentPalette ([byte[]]$pal) -Type Binary
  $abgr=[BitConverter]::ToInt32([byte[]]($rgb[0],$rgb[1],$rgb[2],255),0)
  Set-ItemProperty "$k\Explorer\Accent" AccentColorMenu $abgr -Type DWord
  Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\DWM' AccentColor $abgr -Type DWord
  $r=[IntPtr]::Zero; [W]::SendMessageTimeout([IntPtr]0xffff,0x1A,[IntPtr]::Zero,'ImmersiveColorSet',2,3000,[ref]$r)|Out-Null
}
$setup=(gci src-tauri\target\release\bundle\nsis\*.exe)[0]; copy $setup setup.exe
Start-Process .\setup.exe; sleep 5; Front setup; Snap win-1-welcome
Keys '{ENTER}'; sleep 2; Snap win-2-folder
Keys '{ENTER}'; sleep 1; Snap win-3-installing; sleep 10; Snap win-4-installed
Keys '{ENTER}'; sleep 2; Snap win-5-finish
Theme 0 (200,60,140)
Keys '{ENTER}'; sleep 10; Front todonote; Snap win-6-app
Keys 'Game{ENTER}'; sleep 2; Snap win-7-dark-pink
Theme 1 (20,140,70); sleep 4; Snap win-8-light-green
Get-Process todonote -EA 0 | Out-String | Set-Content shots\win.txt
gci "$env:LOCALAPPDATA\TodoNote" | Out-String | Add-Content shots\win.txt
Stop-Process -Name todonote -Force -EA 0; sleep 1
Start-Process .\setup.exe; sleep 4; Front setup; Keys '{ENTER}'; sleep 2; Snap win-9-reinstall; Stop-Process -Name setup -Force -EA 0
Start-Process "$env:LOCALAPPDATA\TodoNote\uninstall.exe"; sleep 5; Snap win-10-uninstall
exit 0
