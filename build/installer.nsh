!macro customHeader
  BrandingText "CHECKMATE // NIGHT SHIFT TERMINAL"
!macroend

!macro customInit
  WriteRegStr HKCU "Software\Checkmate Night Shift" "InstallationStatus" "SHIFT ACCEPTED"
!macroend

!macro customInstall
  WriteRegStr HKCU "Software\Checkmate Night Shift" "DeviceStatus" "AWAITING OPERATOR"
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Checkmate Night Shift"
!macroend
