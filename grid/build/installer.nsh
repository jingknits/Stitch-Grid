; Custom NSIS steps for the StitchGrid installer (picked up via
; build.nsis.include in package.json).
;
; Adds StitchGrid to Explorer's right-click "Open with" submenu for .json
; files WITHOUT making it the default app for .json — whatever opens .json
; files today keeps doing so. SHCTX = HKCU for "only me" installs, HKLM for
; "all users" installs.

!macro customInstall
  ; ProgID describing how StitchGrid opens a chart.
  WriteRegStr SHCTX "Software\Classes\StitchGrid.json" "" "StitchGrid Chart"
  WriteRegStr SHCTX "Software\Classes\StitchGrid.json\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Classes\StitchGrid.json\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'

  ; List it under .json's "Open with" (an empty value named after the ProgID).
  WriteRegStr SHCTX "Software\Classes\.json\OpenWithProgids" "StitchGrid.json" ""

  ; Application registration: display name + which types it supports.
  WriteRegStr SHCTX "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}" "FriendlyAppName" "StitchGrid"
  WriteRegStr SHCTX "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\SupportedTypes" ".json" ""
  WriteRegStr SHCTX "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'

  ; Tell Explorer file associations changed.
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customUnInstall
  DeleteRegValue SHCTX "Software\Classes\.json\OpenWithProgids" "StitchGrid.json"
  DeleteRegKey SHCTX "Software\Classes\StitchGrid.json"
  DeleteRegKey SHCTX "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
