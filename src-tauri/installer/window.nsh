; The installer and uninstaller window: no frame, no wizard pages, one button.
;
; Every picture exists at five display scales. Buttons are real Windows buttons
; that show a picture, so Tab, Space and screen readers work on them. All sizes
; below are for a 100% display and are multiplied by the scale.

!define WINDOW_BG 161614
!define WINDOW_QUIET A5A49B

!define MUI_CUSTOMFUNCTION_GUIINIT OpenWindow
!define MUI_CUSTOMFUNCTION_UNGUIINIT un.OpenWindow
!define MUI_INSTFILESPAGE_COLORS "${WINDOW_QUIET} ${WINDOW_BG}"
!define MUI_INSTFILESPAGE_PROGRESSBAR smooth
!define /ifndef BS_BITMAP 0x80

Var Scale        ; 100, 125, 150, 175 or 200
Var WantShortcut ; 1 to add a desktop shortcut
Var StartDialog
Var StartControl
Var ShortcutButton
Var DataButton
Var FolderLabel
Var SmallFont

!macro PX value out
  IntOp ${out} ${value} * $Scale
  IntOp ${out} ${out} / 100
!macroend

; Unpacks the pictures for one scale.
!macro ART scale kind
  ${If} $Scale = ${scale}
    !if "${kind}" == "install"
      File "/oname=$PLUGINSDIR\start.bmp" "${TAURIDIR}/installer/${scale}/start.bmp"
      File "/oname=$PLUGINSDIR\install.bmp" "${TAURIDIR}/installer/${scale}/install.bmp"
      File "/oname=$PLUGINSDIR\update.bmp" "${TAURIDIR}/installer/${scale}/update.bmp"
      File "/oname=$PLUGINSDIR\reinstall.bmp" "${TAURIDIR}/installer/${scale}/reinstall.bmp"
      File "/oname=$PLUGINSDIR\shortcut0.bmp" "${TAURIDIR}/installer/${scale}/shortcut0.bmp"
      File "/oname=$PLUGINSDIR\shortcut1.bmp" "${TAURIDIR}/installer/${scale}/shortcut1.bmp"
      File "/oname=$PLUGINSDIR\folder.bmp" "${TAURIDIR}/installer/${scale}/folder.bmp"
    !else
      File "/oname=$PLUGINSDIR\start.bmp" "${TAURIDIR}/installer/${scale}/remove.bmp"
      File "/oname=$PLUGINSDIR\uninstall.bmp" "${TAURIDIR}/installer/${scale}/uninstall.bmp"
      File "/oname=$PLUGINSDIR\keep.bmp" "${TAURIDIR}/installer/${scale}/keep.bmp"
      File "/oname=$PLUGINSDIR\data0.bmp" "${TAURIDIR}/installer/${scale}/data0.bmp"
      File "/oname=$PLUGINSDIR\data1.bmp" "${TAURIDIR}/installer/${scale}/data1.bmp"
    !endif
    File "/oname=$PLUGINSDIR\close.bmp" "${TAURIDIR}/installer/${scale}/close.bmp"
  ${EndIf}
!macroend

; Puts a picture from $PLUGINSDIR on a button or static control.
; 0xF7 is BM_SETIMAGE and 0x172 is STM_SETIMAGE.
!macro PICTURE control message file
  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\${file}.bmp", i 0, i 0, i 0, i 0x10) p .s'
  Exch $0
  SendMessage ${control} ${message} 0 $0
  Pop $0
!macroend

; A picture button. `edge` is how much of the picture's plain border is cut off,
; which hides the frame Windows draws around a button.
!macro PICTURE_BUTTON file text x y w h edge onclick
  !insertmacro PX ${x} $0
  !insertmacro PX ${y} $1
  !insertmacro PX ${w} $2
  !insertmacro PX ${h} $3
  nsDialogs::CreateControl BUTTON ${DEFAULT_STYLES}|${WS_TABSTOP}|${WS_CLIPSIBLINGS}|${BS_BITMAP} 0 $0 $1 $2 $3 "${text}"
  Pop $StartControl
  System::Call 'uxtheme::SetWindowTheme(p $StartControl, w " ", w " ")'
  SetCtlColors $StartControl ${WINDOW_QUIET} ${WINDOW_BG}
  !insertmacro PICTURE $StartControl 0xF7 "${file}"
  !insertmacro PX ${edge} $4
  IntOp $2 $2 - $4
  IntOp $3 $3 - $4
  System::Call 'gdi32::CreateRectRgn(i r4, i r4, i r2, i r3) p .r5'
  System::Call 'user32::SetWindowRgn(p $StartControl, p r5, i 1)'
  ${NSD_OnClick} $StartControl ${onclick}
!macroend

!macro WINDOW_FUNCTIONS UN KIND
  Function ${UN}OpenWindow
    InitPluginsDir
    ; The largest scale that is not bigger than the display's own.
    System::Call 'user32::GetDpiForWindow(p $HWNDPARENT) i .r0'
    ${If} $0 < 96
      StrCpy $0 96
    ${EndIf}
    IntOp $Scale $0 * 100
    IntOp $Scale $Scale / 96
    IntOp $Scale $Scale / 25
    IntOp $Scale $Scale * 25
    ${If} $Scale > 200
      StrCpy $Scale 200
    ${EndIf}
    !insertmacro ART 100 ${KIND}
    !insertmacro ART 125 ${KIND}
    !insertmacro ART 150 ${KIND}
    !insertmacro ART 175 ${KIND}
    !insertmacro ART 200 ${KIND}

    ; No title bar. Windows 11 rounds the corners and adds the shadow.
    System::Call 'user32::GetWindowLongW(p $HWNDPARENT, i -16) i .r0'
    IntOp $0 $0 & 0xFF3FFFFF
    System::Call 'user32::SetWindowLongW(p $HWNDPARENT, i -16, i r0)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 33, *i 2, i 4)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 34, *i 0x3A3A3A, i 4)'
    SetCtlColors $HWNDPARENT ${WINDOW_QUIET} ${WINDOW_BG}

    ; Centered on the screen it opened on.
    !insertmacro PX 760 $2
    !insertmacro PX 460 $3
    System::Call 'user32::GetSystemMetrics(i 0) i .r0'
    System::Call 'user32::GetSystemMetrics(i 1) i .r1'
    IntOp $0 $0 - $2
    IntOp $0 $0 / 2
    IntOp $1 $1 - $3
    IntOp $1 $1 / 2
    System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r0, i r1, i r2, i r3, i 0x24)'

    ; The wizard's own controls get no size, because MUI shows them again on
    ; every page. Enter and Escape still reach Next and Cancel.
    StrCpy $0 0
    ${Do}
      System::Call 'user32::FindWindowExW(p $HWNDPARENT, p r0, p 0, p 0) p .r0'
      ${If} $0 P= 0
        ${ExitDo}
      ${EndIf}
      System::Call 'user32::MoveWindow(p r0, i 0, i 0, i 0, i 0, i 0)'
    ${Loop}
    GetDlgItem $0 $HWNDPARENT 1018
    System::Call 'user32::MoveWindow(p r0, i 0, i 0, i r2, i r3, i 0)'
    ${ForEach} $1 1 3 + 1
      GetDlgItem $0 $HWNDPARENT $1
      System::Call 'user32::GetWindowLongW(p r0, i -16) i .r2'
      IntOp $2 $2 & 0xFFFEFFFF ; not a Tab stop, since it cannot be seen
      System::Call 'user32::SetWindowLongW(p r0, i -16, i r2)'
    ${Next}
    !insertmacro PX 12 $0
    System::Call 'gdi32::CreateFontW(i -r0, i 0, i 0, i 0, i 400, i 0, i 0, i 0, i 1, i 0, i 0, i 5, i 0, w "Segoe UI") p .s'
    Pop $SmallFont
  FunctionEnd

  ; Creates the page's dialog and its background, which also drags the window.
  Function ${UN}StartDialog
    nsDialogs::Create 1018
    Pop $StartDialog
    SetCtlColors $StartDialog ${WINDOW_QUIET} ${WINDOW_BG}
  FunctionEnd

  Function ${UN}Background
    !insertmacro PX 760 $2
    !insertmacro PX 460 $3
    nsDialogs::CreateControl STATIC ${DEFAULT_STYLES}|${WS_CLIPSIBLINGS}|${SS_BITMAP}|${SS_NOTIFY} 0 0 0 $2 $3 ""
    Pop $StartControl
    !insertmacro PICTURE $StartControl 0x172 start
    ${NSD_OnClick} $StartControl ${UN}DragWindow
    System::Call 'user32::SetWindowPos(p $StartControl, p 1, i 0, i 0, i 0, i 0, i 0x13)'
  FunctionEnd

  Function ${UN}DragWindow
    Pop $0
    System::Call 'user32::ReleaseCapture()'
    SendMessage $HWNDPARENT 0xA1 2 0
  FunctionEnd

  Function ${UN}Go
    Pop $0
    SendMessage $HWNDPARENT 0x408 1 0
  FunctionEnd

  Function ${UN}Leave
    Pop $0
    SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
  FunctionEnd

  ; The standard progress page with everything but the bar removed.
  Function ${UN}ProgressPage
    FindWindow $StartDialog "#32770" "" $HWNDPARENT
    !insertmacro PX 760 $2
    !insertmacro PX 460 $3
    System::Call 'user32::MoveWindow(p $StartDialog, i 0, i 0, i r2, i r3, i 1)'
    SetCtlColors $StartDialog ${WINDOW_QUIET} ${WINDOW_BG}
    GetDlgItem $0 $StartDialog 1016
    ShowWindow $0 0
    GetDlgItem $0 $StartDialog 1027
    ShowWindow $0 0

    !insertmacro PX 44 $0
    !insertmacro PX 262 $1
    !insertmacro PX 236 $4
    !insertmacro PX 5 $5
    GetDlgItem $StartControl $StartDialog 1004
    System::Call 'uxtheme::SetWindowTheme(p $StartControl, w " ", w " ")'
    ; The bar has a sunken edge otherwise.
    System::Call 'user32::GetWindowLongW(p $StartControl, i -20) i .r6'
    IntOp $6 $6 & 0xFFFDFDFF
    System::Call 'user32::SetWindowLongW(p $StartControl, i -20, i r6)'
    System::Call 'user32::GetWindowLongW(p $StartControl, i -16) i .r6'
    IntOp $6 $6 & 0xFF7FFFFF
    System::Call 'user32::SetWindowLongW(p $StartControl, i -16, i r6)'
    System::Call 'user32::SetWindowPos(p $StartControl, p 0, i r0, i r1, i r4, i r5, i 0x20)'
    SendMessage $StartControl 0x409 0 0xFFB48A ; blue, in blue-green-red order
    SendMessage $StartControl 0x2001 0 0x33332F

    GetDlgItem $0 $StartDialog 1006
    ShowWindow $0 0

    System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "", i ${WS_CHILD}|${WS_VISIBLE}|${WS_CLIPSIBLINGS}|${SS_BITMAP}, i 0, i 0, i r2, i r3, p $StartDialog, p 0, p 0, p 0) p .s'
    Pop $StartControl
    !insertmacro PICTURE $StartControl 0x172 start
    System::Call 'user32::SetWindowPos(p $StartControl, p 1, i 0, i 0, i 0, i 0, i 0x13)'
  FunctionEnd
!macroend
!insertmacro WINDOW_FUNCTIONS "" install
!insertmacro WINDOW_FUNCTIONS "un." uninstall

; -------------------------------------------------------------- the installer

Function StartPage
  ${IfThen} $PassiveMode = 1 ${|} Abort ${|}
  Call StartDialog

  ; An older or equal version is simply replaced. The notes are kept elsewhere.
  ReadRegStr $ExistingVersion SHCTX "${UNINSTKEY}" "DisplayVersion"
  ${If} $ExistingVersion == ""
    StrCpy $WantShortcut 1
    !insertmacro PICTURE_BUTTON install "Install" 38 244 180 56 4 Go
    ${NSD_SetFocus} $StartControl
    !insertmacro PICTURE_BUTTON shortcut1 "Add it to the desktop, on" 38 312 250 34 3 ToggleShortcut
    StrCpy $ShortcutButton $StartControl
    !insertmacro PX 44 $0
    !insertmacro PX 378 $1
    !insertmacro PX 240 $2
    !insertmacro PX 18 $3
    nsDialogs::CreateControl STATIC ${DEFAULT_STYLES}|${WS_CLIPSIBLINGS}|0x8000 0 $0 $1 $2 $3 "$INSTDIR" ; long paths lose their middle
    Pop $FolderLabel
    SendMessage $FolderLabel ${WM_SETFONT} $SmallFont 1
    SetCtlColors $FolderLabel ${WINDOW_QUIET} ${WINDOW_BG}
    !insertmacro PICTURE_BUTTON folder "Change folder" 38 396 130 30 3 PickFolder
  ${ElseIf} $ExistingVersion == "${VERSION}"
    !insertmacro PICTURE_BUTTON reinstall "Install again" 38 244 180 56 4 Go
    ${NSD_SetFocus} $StartControl
  ${Else}
    !insertmacro PICTURE_BUTTON update "Update" 38 244 180 56 4 Go
    ${NSD_SetFocus} $StartControl
  ${EndIf}
  !insertmacro PICTURE_BUTTON close "Close" 712 8 40 40 3 Leave
  Call Background
  nsDialogs::Show
FunctionEnd

Function ToggleShortcut
  Pop $0
  IntOp $WantShortcut 1 - $WantShortcut
  ${If} $WantShortcut = 1
    !insertmacro PICTURE $ShortcutButton 0xF7 shortcut1
    ${NSD_SetText} $ShortcutButton "Add it to the desktop, on"
  ${Else}
    !insertmacro PICTURE $ShortcutButton 0xF7 shortcut0
    ${NSD_SetText} $ShortcutButton "Add it to the desktop, off"
  ${EndIf}
FunctionEnd

Function PickFolder
  Pop $0
  nsDialogs::SelectFolderDialog "Where should TodoNote be installed?" "$INSTDIR"
  Pop $0
  ${If} $0 != error
    ; Always in a folder of its own, because uninstalling removes that folder.
    StrLen $1 "\${PRODUCTNAME}"
    StrCpy $2 $0 "" -$1
    ${If} $2 != "\${PRODUCTNAME}"
      StrCpy $2 $0 1 -1
      ${If} $2 == "\" ; "D:\"
        StrCpy $0 $0 -1
      ${EndIf}
      StrCpy $0 "$0\${PRODUCTNAME}"
    ${EndIf}
    StrCpy $INSTDIR $0
    ${NSD_SetText} $FolderLabel $INSTDIR
  ${EndIf}
FunctionEnd

; ------------------------------------------------------------ the uninstaller

Function un.StartPage
  ${IfThen} $PassiveMode = 1 ${|} Abort ${|}
  Call un.StartDialog
  !insertmacro PICTURE_BUTTON uninstall "Uninstall" 38 302 150 56 4 un.Go
  !insertmacro PICTURE_BUTTON keep "Keep it" 186 302 130 56 4 un.Leave
  ${NSD_SetFocus} $StartControl
  ${If} $DeleteAppDataCheckboxState <> 1
    StrCpy $DeleteAppDataCheckboxState 0
  ${EndIf}
  !insertmacro PICTURE_BUTTON "data$DeleteAppDataCheckboxState" "Delete my projects and notes too" 38 250 290 34 3 un.ToggleData
  StrCpy $DataButton $StartControl
  Call un.NameDataButton
  !insertmacro PICTURE_BUTTON close "Close" 712 8 40 40 3 un.Leave
  Call un.Background
  nsDialogs::Show
FunctionEnd

Function un.ToggleData
  Pop $0
  IntOp $DeleteAppDataCheckboxState 1 - $DeleteAppDataCheckboxState
  !insertmacro PICTURE $DataButton 0xF7 "data$DeleteAppDataCheckboxState"
  Call un.NameDataButton
FunctionEnd

Function un.NameDataButton
  ${If} $DeleteAppDataCheckboxState = 1
    ${NSD_SetText} $DataButton "Delete my projects and notes too, on"
  ${Else}
    ${NSD_SetText} $DataButton "Delete my projects and notes too, off"
  ${EndIf}
FunctionEnd
