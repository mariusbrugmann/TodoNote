; Gives the Windows installer and uninstaller the app's dark look.
;
; Tauri includes this file right after MUI2.nsh and before any page is made, so
; it can set MUI's colors and add one call to the function every page runs when
; it appears.

!define DARK_BG 0B0B0D
!define DARK_FIELD 26262C
!define DARK_TEXT F2F2F5
!define DARK_QUIET A3A4AE
; These two are for the progress bar, which wants blue-green-red order.
!define DARK_BAR_BGR 0xFFB07F
!define DARK_TRACK_BGR 0x2C2626

!define MUI_BGCOLOR ${DARK_BG}
!define MUI_TEXTCOLOR ${DARK_TEXT}
!define MUI_DIRECTORYPAGE_BGCOLOR ${DARK_FIELD}
!define MUI_DIRECTORYPAGE_TEXTCOLOR ${DARK_TEXT}
!define MUI_INSTFILESPAGE_COLORS "${DARK_TEXT} ${DARK_BG}"
!define MUI_INSTFILESPAGE_PROGRESSBAR smooth
!define MUI_HEADERIMAGE_RIGHT
!define MUI_CUSTOMFUNCTION_GUIINIT DarkWindow
!define MUI_CUSTOMFUNCTION_UNGUIINIT un.DarkWindow

!define MUI_WELCOMEPAGE_TITLE "Welcome to TodoNote"
!define MUI_WELCOMEPAGE_TEXT "A project board with a notepad inside every todo.$\r$\n$\r$\nEverything you write stays in one file on this computer.$\r$\n$\r$\n$_CLICK"
!define MUI_FINISHPAGE_TITLE "TodoNote is ready"
!define MUI_FINISHPAGE_TEXT "Name your first project and start adding todos."

!macro DARK_FUNCTIONS UN
  ; The window frame: title bar, buttons and footer.
  Function ${UN}DarkWindow
    Push $0
    Push $1
    ; Lets the buttons use Windows' own dark style (Windows 10 and later).
    System::Call 'uxtheme::#135(i 2)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
    SetCtlColors $HWNDPARENT ${DARK_TEXT} ${DARK_BG}
    ${ForEach} $0 1 3 + 1
      GetDlgItem $1 $HWNDPARENT $0
      System::Call 'uxtheme::#133(p $1, i 1)'
      System::Call 'uxtheme::SetWindowTheme(p $1, w "DarkMode_Explorer", p 0)'
      SetCtlColors $1 ${DARK_TEXT} ${DARK_BG}
    ${Next}
    Pop $1
    Pop $0
  FunctionEnd

  ; The page inside the window. Runs each time one appears.
  Function ${UN}DarkPage
    Push $0
    Push $1
    Push $2
    Push $3
    ; MUI shows these again on every page: the "Nullsoft" footer and the
    ; light divider lines.
    ${ForEach} $0 1 5 + 1
      ${Select} $0
        ${Case} 1
          GetDlgItem $1 $HWNDPARENT 1028
        ${Case} 2
          GetDlgItem $1 $HWNDPARENT 1256
        ${Case} 3
          GetDlgItem $1 $HWNDPARENT 1035
        ${Case} 4
          GetDlgItem $1 $HWNDPARENT 1036
        ${Case} 5
          GetDlgItem $1 $HWNDPARENT 1045
      ${EndSelect}
      ShowWindow $1 0
    ${Next}
    ; The previous page can still exist here, so style every page there is.
    StrCpy $0 0
    ${Do}
      System::Call 'user32::FindWindowExW(p $HWNDPARENT, p r0, w "#32770", p 0) p .r0'
      ${If} $0 P= 0
        ${ExitDo}
      ${EndIf}
      SetCtlColors $0 ${DARK_TEXT} ${DARK_BG}
      Call ${UN}DarkControls
    ${Loop}
    Pop $3
    Pop $2
    Pop $1
    Pop $0
  FunctionEnd

  ; Every control in the page $0. Uses $1 to $3.
  Function ${UN}DarkControls
    StrCpy $1 0
    ${Do}
      System::Call 'user32::FindWindowExW(p $0, p r1, p 0, p 0) p .r1'
      ${If} $1 P= 0
        ${ExitDo}
      ${EndIf}
      System::Call 'user32::GetClassNameW(p $1, w .r2, i 64)'
      ${Select} $2
        ${Case} "Button"
          System::Call 'user32::GetWindowLongW(p $1, i -16) i .r3'
          IntOp $3 $3 & 0xF
          ${If} $3 <= 1
            System::Call 'uxtheme::#133(p $1, i 1)'
            System::Call 'uxtheme::SetWindowTheme(p $1, w "DarkMode_Explorer", p 0)'
          ${ElseIf} $3 = 7
            ; The frame around the folder field.
            ShowWindow $1 0
          ${Else}
            ; Themed checkboxes and radios ignore the text color.
            System::Call 'uxtheme::SetWindowTheme(p $1, w " ", w " ")'
          ${EndIf}
          SetCtlColors $1 ${DARK_TEXT} ${DARK_BG}
        ${Case} "Edit"
          System::Call 'uxtheme::#133(p $1, i 1)'
          System::Call 'uxtheme::SetWindowTheme(p $1, w "DarkMode_CFD", p 0)'
          SetCtlColors $1 ${DARK_TEXT} ${DARK_FIELD}
        ${Case} "Static"
          ; Leave pictures alone.
          System::Call 'user32::GetWindowLongW(p $1, i -16) i .r3'
          IntOp $3 $3 & 0x1F
          ${If} $3 <> 14
            SetCtlColors $1 ${DARK_TEXT} ${DARK_BG}
          ${EndIf}
        ${Case} "msctls_progress32"
          System::Call 'uxtheme::SetWindowTheme(p $1, w " ", w " ")'
          SendMessage $1 0x409 0 ${DARK_BAR_BGR}
          SendMessage $1 0x2001 0 ${DARK_TRACK_BGR}
      ${EndSelect}
    ${Loop}
  FunctionEnd
!macroend
!insertmacro DARK_FUNCTIONS ""
!insertmacro DARK_FUNCTIONS "un."

!macro DARK_PAGE
  !ifdef __UNINSTALL__
    Call un.DarkPage
  !else
    Call DarkPage
  !endif
!macroend

; MUI's own macro, plus the call to DarkPage.
!macroundef MUI_PAGE_FUNCTION_CUSTOM
!macro MUI_PAGE_FUNCTION_CUSTOM TYPE
  !ifdef MUI_PAGE_CUSTOMFUNCTION_${TYPE}
    Call "${MUI_PAGE_CUSTOMFUNCTION_${TYPE}}"
    !undef MUI_PAGE_CUSTOMFUNCTION_${TYPE}
  !endif
  !if "${TYPE}" == "SHOW"
    !insertmacro DARK_PAGE
  !endif
!macroend

; Tauri's "already installed" page has no such hook, but setting the focus is
; the last thing it does before it appears.
!macro DARK_FOCUS CONTROL
  !insertmacro DARK_PAGE
  SendMessage $HWNDPARENT ${WM_NEXTDLGCTL} ${CONTROL} 1
!macroend
!undef NSD_SetFocus
!define NSD_SetFocus `!insertmacro DARK_FOCUS`
