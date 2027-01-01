#ifndef AppVersion
  #define AppVersion "0.3.50"
#endif

#define AppPackageId "com.mirazkbr.prism"

#ifndef OutputDir
  #define OutputDir "..\dist-release"
#endif

[Setup]
AppId={#AppPackageId}
AppName=Prism
AppVersion={#AppVersion}
AppVerName=Prism {#AppVersion}
AppPublisher=mirazKBR
DefaultDirName={autopf}\Prism
DefaultGroupName=Prism
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#OutputDir}
OutputBaseFilename=prism-v{#AppVersion}-windows-x64-setup
SetupIconFile=..\assets\prism.ico
WizardSmallImageFile=wizard_small.bmp
UninstallDisplayIcon={app}\prism.exe
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; GroupDescription: "Additional shortcuts:"; Flags: unchecked

[Files]
; Only the stripped standalone executable is packaged — zero dev/temp artifacts.
Source: "..\target\release\prism.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\Prism"; Filename: "{app}\prism.exe"; IconFilename: "{app}\prism.exe"; AppUserModelID: "{#AppPackageId}"
Name: "{autodesktop}\Prism"; Filename: "{app}\prism.exe"; IconFilename: "{app}\prism.exe"; AppUserModelID: "{#AppPackageId}"; Tasks: desktopicon

[Run]
Filename: "{app}\prism.exe"; Description: "Launch Prism"; Flags: nowait postinstall skipifsilent
