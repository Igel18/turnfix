; ============================================================================
; TurnFix Setup - Inno Setup Script
; ============================================================================
; Builds a Windows installer for TurnFix Gymnastics Competition Management
;
; Features:
;   - Installs embedded Node.js (no system-wide install needed)
;   - Optionally installs PostgreSQL 16
;   - Installs TurnFix application (server + client + jury portal)
;   - Creates Windows Service (via NSSM)
;   - Configures Windows Firewall rules
;   - Creates desktop/start menu shortcuts
;   - Full uninstaller included
;
; Build with: ISCC.exe turnfix-setup.iss
; Or use:     .\build-installer.ps1
; ============================================================================

#define MyAppName "TurnFix"
#define MyAppVersion "2.0"
#define MyAppPublisher "TurnFix"
#define MyAppURL "https://github.com/Igel18/turnfix"

; Allow build script to pass staging dir
#ifndef MyStagingDir
  #define MyStagingDir "staging"
#endif

; Build info - passed from build-installer.ps1
#ifndef MyGitHash
  #define MyGitHash "dev"
#endif
#ifndef MyBuildDate
  #define MyBuildDate ""
#endif
#ifndef MyBuildNumber
  #define MyBuildNumber "0"
#endif

; Full version string: 2.0.BuildNumber
#define MyFullVersion MyAppVersion + "." + Str(MyBuildNumber)

[Setup]
AppId={{A7F3B2C4-D5E6-4F78-9A0B-C1D2E3F4A5B6}
AppName={#MyAppName}
AppVersion={#MyFullVersion}
AppVerName={#MyAppName} {#MyAppVersion} (Build {#MyBuildNumber}, {#MyGitHash})
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName={commonpf}\TurnFix
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
LicenseFile={#MyStagingDir}\LICENSE
OutputDir=output
OutputBaseFilename=TurnFix-Setup-{#MyAppVersion}-build{#MyBuildNumber}-{#MyGitHash}
SetupIconFile=
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
; Estimated sizes  
ExtraDiskSpaceRequired=524288000
; Allow user to change install dir
AllowNoIcons=yes
; Uninstaller
UninstallDisplayIcon={app}\turnfix.ico
UninstallDisplayName={#MyAppName}

[Languages]
Name: "german"; MessagesFile: "compiler:Languages\German.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Messages]
german.BeveledLabel=TurnFix - Turnwettkampf Verwaltung
english.BeveledLabel=TurnFix - Gymnastics Competition Management

[CustomMessages]
; German
german.InstallPostgreSQL=PostgreSQL 16 installieren (Datenbank-Server)
german.PostgreSQLAlreadyInstalled=PostgreSQL ist bereits installiert und wird übersprungen.
german.PostgreSQLNotFound=PostgreSQL wird jetzt installiert...
german.ConfigureDatabase=Datenbank konfigurieren
german.DatabaseName=Datenbank-Name:
german.DatabasePassword=PostgreSQL Passwort:
german.InstallService=TurnFix als Windows-Dienst installieren
german.ServiceDescription=TurnFix startet automatisch mit Windows
german.ConfigureFirewall=Windows-Firewall für Netzwerkzugriff konfigurieren
german.FirewallDescription=Ermöglicht Zugriff von Tablets und anderen Geräten im Netzwerk
german.InstallTrayIcon=TurnFix Tray-Icon (Statusanzeige im Infobereich)
german.TrayIconDescription=Zeigt den Server-Status im Windows-Infobereich an
german.InstallingNodeJS=Node.js Runtime wird installiert...
german.InstallingPostgreSQL=PostgreSQL wird installiert...
german.ConfiguringDatabase=Datenbank wird eingerichtet...
german.CreatingBackup=Die bestehende Datenbank wird gesichert...
german.BackupComplete=Die Sicherung wurde erstellt unter:
german.BackupPageTitle=Datenbanksicherung
german.BackupPageDescription=Sicherung vor der Aktualisierung einer bestehenden Installation
german.BackupPageWarning=Bei einer Neuinstallation wird keine bestehende Datenbank gesichert. Ohne Sicherung können bei späteren Änderungen Daten verloren gehen.
german.BackupOption=Bestehende TurnFix-Datenbank vor einem Update sichern (empfohlen)
german.BackupFailed=Die Sicherung konnte nicht erstellt werden. Die Installation wurde vor dem Stoppen des Dienstes abgebrochen.
german.MigrationPreflightFailed=Die Datenbank ist nicht fuer das Update vorbereitet. Bitte Migrationshistorie und Schema pruefen. Der Dienst wurde nicht gestoppt.
german.MigrationFailed=Die Datenbankmigration ist fehlgeschlagen. Die Dienste wurden nicht gestartet. Bitte Setup-Protokoll und Datenbanksicherung pruefen.
german.ExistingConfigMissing=Eine bestehende Serverinstallation wurde gefunden, aber ihre Datenbankkonfiguration fehlt. Die Installation wurde abgebrochen.
german.InstallingApplication=TurnFix wird installiert...
german.ConfiguringService=Windows-Dienst wird eingerichtet...
german.ConfiguringFirewall=Firewall-Regeln werden erstellt...
german.InstallationComplete=Installation abgeschlossen!
german.OpenBrowser=Datenbank-Wizard in den Einstellungen öffnen
german.OpenDocumentation=Dokumentation öffnen
german.ServerPort=Server Port:
german.JuryPort=Kampfrichter-Portal Port:
german.WelcomeLabel=Willkommen beim TurnFix Setup-Assistenten
german.WelcomeDescription=Dieses Setup installiert TurnFix auf Ihrem Computer.%n%nTurnFix ist ein modernes Verwaltungssystem für Turnwettkämpfe.%n%nFolgende Komponenten werden installiert:%n  • TurnFix Anwendung (Server + Web-Frontend)%n  • Node.js Runtime (eingebettet)%n  • PostgreSQL Datenbank (optional)%n  • Windows-Dienst für Autostart
german.DbWizardWarningTitle=Wichtiger Hinweis zum Datenbank-Setup
german.DbWizardWarning=Das Setup erstellt keine Datenbank und ändert kein Datenbankschema.%n%nÖffnen Sie nach der Installation die Einstellungen im Browser unter:%n%1%n%nErstellen Sie dort eine neue Datenbank mit dem Datenbank-Setup-Assistenten. Der Assistent richtet auch das Schema ein und bietet weitere Datenimporte an.%n%nFür eine bestehende Datenbank prüfen Sie die Verbindung in den Einstellungen. Der Assistent ist für neue, leere Datenbanken vorgesehen.

; English
english.InstallPostgreSQL=Install PostgreSQL 16 (Database Server)
english.PostgreSQLAlreadyInstalled=PostgreSQL is already installed and will be skipped.
english.PostgreSQLNotFound=PostgreSQL will now be installed...
english.ConfigureDatabase=Configure Database
english.DatabaseName=Database Name:
english.DatabasePassword=PostgreSQL Password:
english.InstallService=Install TurnFix as Windows Service
english.ServiceDescription=TurnFix starts automatically with Windows
english.ConfigureFirewall=Configure Windows Firewall for network access
english.FirewallDescription=Allows access from tablets and other devices on the network
english.InstallTrayIcon=TurnFix Tray Icon (status indicator in system tray)
english.TrayIconDescription=Shows server status in the Windows system tray
english.InstallingNodeJS=Installing Node.js Runtime...
english.InstallingPostgreSQL=Installing PostgreSQL...
english.ConfiguringDatabase=Setting up database...
english.CreatingBackup=Backing up the existing database...
english.BackupComplete=The backup was created at:
english.BackupPageTitle=Database backup
english.BackupPageDescription=Backup before updating an existing installation
english.BackupPageWarning=On a new installation, an existing database is not backed up. Without a backup, data may be lost during later changes.
english.BackupOption=Back up the existing TurnFix database before an update (recommended)
english.BackupFailed=The backup could not be created. Installation was stopped before the service was stopped.
english.MigrationPreflightFailed=The database is not ready for the update. Check its migration history and schema. The service was not stopped.
english.MigrationFailed=The database migration failed. Services were not started. Check the setup log and database backup.
english.ExistingConfigMissing=An existing server installation was found, but its database configuration is missing. Installation was stopped.
english.InstallingApplication=Installing TurnFix...
english.ConfiguringService=Configuring Windows Service...
english.ConfiguringFirewall=Creating firewall rules...
english.InstallationComplete=Installation complete!
english.OpenBrowser=Open database wizard in settings
english.OpenDocumentation=Open Documentation
english.ServerPort=Server Port:
english.JuryPort=Jury Portal Port:
english.WelcomeLabel=Welcome to TurnFix Setup
english.WelcomeDescription=This setup will install TurnFix on your computer.%n%nTurnFix is a modern gymnastics competition management system.%n%nThe following components will be installed:%n  • TurnFix Application (Server + Web Frontend)%n  • Node.js Runtime (embedded)%n  • PostgreSQL Database (optional)%n  • Windows Service for auto-start
english.DbWizardWarningTitle=Important Note About Database Setup
english.DbWizardWarning=Setup does not create a database or change its schema.%n%nAfter installation, open settings in your browser at:%n%1%n%nUse the database setup wizard to create a new database. The wizard also creates the schema and offers additional data imports.%n%nFor an existing database, check the connection in settings. The wizard is intended for new, empty databases.

[Types]
Name: "full"; Description: "Vollständige Installation / Full Installation"
Name: "compact"; Description: "Nur TurnFix (PostgreSQL manuell) / TurnFix only"
Name: "custom"; Description: "Benutzerdefiniert / Custom"; Flags: iscustom

[Components]
Name: "app"; Description: "TurnFix Anwendung"; Types: full compact custom; Flags: fixed
Name: "nodejs"; Description: "Node.js Runtime (eingebettet)"; Types: full compact custom; Flags: fixed
Name: "postgresql"; Description: "{cm:InstallPostgreSQL}"; Types: full custom
Name: "service"; Description: "{cm:InstallService}"; Types: full custom
Name: "firewall"; Description: "{cm:ConfigureFirewall}"; Types: full custom
Name: "trayicon"; Description: "{cm:InstallTrayIcon}"; Types: full custom

[Files]
Source: "{#MyStagingDir}\nodejs\node.exe"; Flags: dontcopy
Source: "{#MyStagingDir}\server\dist\utils\backup.js"; Flags: dontcopy
Source: "{#MyStagingDir}\scripts\pre-upgrade-backup.js"; Flags: dontcopy
Source: "{#MyStagingDir}\scripts\check-upgrade-migrations.js"; Flags: dontcopy
; Node.js embedded runtime
Source: "{#MyStagingDir}\nodejs\*"; DestDir: "{app}\nodejs"; Flags: ignoreversion recursesubdirs; Components: nodejs

; NSSM for service management
Source: "{#MyStagingDir}\nssm\nssm.exe"; DestDir: "{app}\nssm"; Flags: ignoreversion skipifsourcedoesntexist; Components: service

; PostgreSQL installer (large file, only if component selected)
Source: "{#MyStagingDir}\postgresql\postgresql-installer.exe"; DestDir: "{tmp}"; Flags: ignoreversion deleteafterinstall skipifsourcedoesntexist; Components: postgresql

; Server files
Source: "{#MyStagingDir}\server\dist\*"; DestDir: "{app}\server\dist"; Flags: ignoreversion recursesubdirs; Components: app
Source: "{#MyStagingDir}\server\prisma\*"; DestDir: "{app}\server\prisma"; Flags: ignoreversion recursesubdirs; Components: app
Source: "{#MyStagingDir}\server\node_modules\*"; DestDir: "{app}\server\node_modules"; Flags: ignoreversion recursesubdirs; Components: app
Source: "{#MyStagingDir}\server\package.json"; DestDir: "{app}\server"; Flags: ignoreversion; Components: app
Source: "{#MyStagingDir}\server\ecosystem.config.js"; DestDir: "{app}\server"; Flags: ignoreversion skipifsourcedoesntexist; Components: app
Source: "{#MyStagingDir}\server\.env.example"; DestDir: "{app}\server"; Flags: ignoreversion; Components: app
Source: "{#MyStagingDir}\server\public\*"; DestDir: "{app}\server\public"; Flags: ignoreversion recursesubdirs skipifsourcedoesntexist; Components: app

; Client files
Source: "{#MyStagingDir}\client\dist\*"; DestDir: "{app}\client\dist"; Flags: ignoreversion recursesubdirs; Components: app
Source: "{#MyStagingDir}\client\public\*"; DestDir: "{app}\client\public"; Flags: ignoreversion recursesubdirs skipifsourcedoesntexist; Components: app

; Jury Portal files
Source: "{#MyStagingDir}\jury-portal\dist\*"; DestDir: "{app}\jury-portal\dist"; Flags: ignoreversion recursesubdirs skipifsourcedoesntexist; Components: app

; Jury Server files
Source: "{#MyStagingDir}\jury-server\src\*"; DestDir: "{app}\jury-server\src"; Flags: ignoreversion recursesubdirs skipifsourcedoesntexist; Components: app
Source: "{#MyStagingDir}\jury-server\package.json"; DestDir: "{app}\jury-server"; Flags: ignoreversion skipifsourcedoesntexist; Components: app
Source: "{#MyStagingDir}\jury-server\node_modules\*"; DestDir: "{app}\jury-server\node_modules"; Flags: ignoreversion recursesubdirs skipifsourcedoesntexist; Components: app

; Documentation
Source: "{#MyStagingDir}\docs\*"; DestDir: "{app}\docs"; Flags: ignoreversion recursesubdirs skipifsourcedoesntexist; Components: app

; Installer scripts (including tray icon)
Source: "{#MyStagingDir}\scripts\*"; DestDir: "{app}\scripts"; Flags: ignoreversion; Components: app

; License
Source: "{#MyStagingDir}\LICENSE"; DestDir: "{app}"; Flags: ignoreversion; Components: app

[Dirs]
Name: "{app}\server\logs"
Name: "{app}\server\uploads"
Name: "{app}\data"
Name: "{app}\docs"

[Icons]
Name: "{group}\TurnFix Tray"; Filename: "{app}\scripts\TurnFixTray.exe"; WorkingDir: "{app}"; Comment: "TurnFix Status und Dienste"; Components: trayicon
Name: "{group}\TurnFix im Browser"; Filename: "http://localhost:3001"; Comment: "TurnFix Web-Interface"
Name: "{group}\TurnFix Dokumentation"; Filename: "{app}\docs\TurnFix-Dokumentation.html"; Comment: "TurnFix Handbuch & Dokumentation"
Name: "{group}\TurnFix deinstallieren"; Filename: "{uninstallexe}"
Name: "{commondesktop}\TurnFix Web"; Filename: "http://localhost:3001"; Comment: "TurnFix im Browser öffnen"; Tasks: desktopicon
; Tray icon autostart
Name: "{commonstartup}\TurnFix Tray"; Filename: "{app}\scripts\TurnFixTray.exe"; WorkingDir: "{app}"; Comment: "TurnFix Status-Anzeige"; Components: trayicon; Tasks: autostarttray

[Tasks]
Name: "desktopicon"; Description: "Desktop-Verknüpfungen erstellen"; GroupDescription: "Zusätzliche Verknüpfungen:"
Name: "autostarttray"; Description: "TurnFix Tray-Icon bei Windows-Anmeldung starten"; GroupDescription: "Autostart:"; Components: trayicon

[Run]
; Post-installation: open browser
Filename: "{code:GetConfigurationUrl}"; Description: "{cm:OpenBrowser}"; Flags: postinstall shellexec skipifsilent unchecked
Filename: "{app}\docs\TurnFix-Dokumentation.html"; Description: "{cm:OpenDocumentation}"; Flags: postinstall shellexec skipifsilent unchecked nowait

[UninstallRun]
; Stop and remove service before uninstall
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\scripts\uninstall-service.ps1"" -InstallDir ""{app}"""; Flags: runhidden waituntilterminated; RunOnceId: "RemoveService"

[UninstallDelete]
Type: filesandordirs; Name: "{app}\server\logs"
Type: filesandordirs; Name: "{app}\server\uploads"
Type: filesandordirs; Name: "{app}\data"

[Code]
var
  DatabasePage: TInputQueryWizardPage;
  PortPage: TInputQueryWizardPage;
  BackupPage: TInputOptionWizardPage;
  DbName: String;
  DbPassword: String;
  ServerPort: String;
  JuryPort: String;
  PowerShellPath: String;
  ExistingInstallation: Boolean;

function GetConfigurationUrl(Param: String): String;
begin
  if ServerPort = '' then ServerPort := '3001';
  Result := 'http://localhost:' + ServerPort + '/configuration';
end;

// Find PowerShell executable - checks PATH and known system locations
function FindPowerShell: String;
var
  ResultCode: Integer;
  SysPath: String;
begin
  // 1. Try pwsh (PowerShell Core 7+)
  if Exec('cmd.exe', '/C where pwsh >nul 2>&1', '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
  begin
    if ResultCode = 0 then
    begin
      Result := 'pwsh.exe';
      Exit;
    end;
  end;
  
  // 2. Try powershell.exe via PATH
  if Exec('cmd.exe', '/C where powershell >nul 2>&1', '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
  begin
    if ResultCode = 0 then
    begin
      Result := 'powershell.exe';
      Exit;
    end;
  end;
  
  // 3. Try known system path
  SysPath := ExpandConstant('{sys}') + '\WindowsPowerShell\v1.0\powershell.exe';
  if FileExists(SysPath) then
  begin
    Result := SysPath;
    Exit;
  end;
  
  // 4. Try hardcoded common path
  if FileExists('C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe') then
  begin
    Result := 'C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe';
    Exit;
  end;
  
  Result := '';
end;

// Execute a PowerShell script with parameters, returns True on success
function RunPowerShellScript(ScriptPath: String; Arguments: String): Boolean;
var
  ResultCode: Integer;
  Params: String;
begin
  Result := False;
  if PowerShellPath = '' then
  begin
    Log('ERROR: PowerShell not found, cannot run: ' + ScriptPath);
    Exit;
  end;
  
  Params := '-NoProfile -ExecutionPolicy Bypass -File "' + ScriptPath + '"';
  if Arguments <> '' then
    Params := Params + ' ' + Arguments;
  
  Log('Running PowerShell: ' + PowerShellPath + ' ' + Params);
  
  if Exec(PowerShellPath, Params, ExpandConstant('{app}'), SW_SHOW, ewWaitUntilTerminated, ResultCode) then
  begin
    if ResultCode = 0 then
      Result := True
    else
      Log('PowerShell script exited with code: ' + IntToStr(ResultCode));
  end
  else
    Log('Failed to execute PowerShell');
end;

// Check if PostgreSQL is already installed
function IsPostgreSQLInstalled: Boolean;
var
  ResultCode: Integer;
begin
  Result := False;
  
  // Check common PostgreSQL paths
  if DirExists('C:\Program Files\PostgreSQL') then
  begin
    Result := True;
    Exit;
  end;
  
  // Check if pg_isready is available
  if Exec('cmd.exe', '/C pg_isready -h localhost 2>nul', '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
  begin
    if ResultCode = 0 then
    begin
      Result := True;
      Exit;
    end;
  end;
  
  // Check registry
  if RegKeyExists(HKLM, 'SOFTWARE\PostgreSQL') then
    Result := True;
end;

procedure InitializeWizard();
var
  ParamIndex: Integer;
begin
  // Database configuration page
  DatabasePage := CreateInputQueryPage(wpSelectComponents,
    CustomMessage('ConfigureDatabase'),
    '',
    '');
  DatabasePage.Add(CustomMessage('DatabaseName') , False);
  DatabasePage.Add(CustomMessage('DatabasePassword'), True);
  DatabasePage.Values[0] := 'turnfix';
  DatabasePage.Values[1] := 'turnfix2024';

  // Port configuration page
  PortPage := CreateInputQueryPage(DatabasePage.ID,
    'Port Configuration',
    '',
    '');
  PortPage.Add(CustomMessage('ServerPort'), False);
  PortPage.Add(CustomMessage('JuryPort'), False);
  PortPage.Values[0] := '3001';
  PortPage.Values[1] := '3002';

  BackupPage := CreateInputOptionPage(PortPage.ID,
    CustomMessage('BackupPageTitle'), CustomMessage('BackupPageDescription'),
    CustomMessage('BackupPageWarning'), False, False);
  BackupPage.Add(CustomMessage('BackupOption'));
  BackupPage.Values[0] := True;
  for ParamIndex := 1 to ParamCount do
    if CompareText(ParamStr(ParamIndex), '/NOBACKUP') = 0 then
      BackupPage.Values[0] := False;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var
  PortNum: Integer;
begin
  Result := True;
  
  if CurPageID = DatabasePage.ID then
  begin
    DbName := DatabasePage.Values[0];
    DbPassword := DatabasePage.Values[1];
    
    if DbName = '' then
    begin
      MsgBox('Bitte geben Sie einen Datenbank-Namen ein.', mbError, MB_OK);
      Result := False;
    end;
    
    if DbPassword = '' then
    begin
      MsgBox('Bitte geben Sie ein PostgreSQL-Passwort ein.', mbError, MB_OK);
      Result := False;
    end;
  end;
  
  if CurPageID = PortPage.ID then
  begin
    ServerPort := PortPage.Values[0];
    JuryPort := PortPage.Values[1];
    
    PortNum := StrToIntDef(ServerPort, 0);
    if (PortNum < 1024) or (PortNum > 65535) then
    begin
      MsgBox('Server Port muss zwischen 1024 und 65535 liegen.', mbError, MB_OK);
      Result := False;
      Exit;
    end;
    
    PortNum := StrToIntDef(JuryPort, 0);
    if (PortNum < 1024) or (PortNum > 65535) then
    begin
      MsgBox('Jury Port muss zwischen 1024 und 65535 liegen.', mbError, MB_OK);
      Result := False;
      Exit;
    end;
    
    if ServerPort = JuryPort then
    begin
      MsgBox('Server Port und Jury Port dürfen nicht gleich sein.', mbError, MB_OK);
      Result := False;
    end;
  end;
end;

// Create .env file with user configuration
procedure CreateEnvFile();
var
  EnvContent: String;
begin
  EnvContent := 
    '# TurnFix Configuration - Generated by Installer' + #13#10 +
    '# ' + GetDateTimeString('yyyy-mm-dd hh:nn:ss', '-', ':') + #13#10 +
    '' + #13#10 +
    '# Database' + #13#10 +
    'DATABASE_URL="postgresql://postgres:' + DbPassword + '@localhost:5432/' + DbName + '?schema=public&connection_limit=20&pool_timeout=10"' + #13#10 +
    '' + #13#10 +
    '# JWT' + #13#10 +
    'JWT_SECRET="turnfix-' + GetDateTimeString('yyyymmddhhnnss', '-', ':') + '-secret"' + #13#10 +
    'JWT_REFRESH_SECRET="turnfix-' + GetDateTimeString('yyyymmddhhnnss', '-', ':') + '-refresh"' + #13#10 +
    'JWT_EXPIRE="15m"' + #13#10 +
    'JWT_REFRESH_EXPIRE="7d"' + #13#10 +
    '' + #13#10 +
    '# Server' + #13#10 +
    'PORT=' + ServerPort + #13#10 +
    'NODE_ENV=production' + #13#10 +
    '' + #13#10 +
    '# Debug' + #13#10 +
    'DEBUG=false' + #13#10;
  
  SaveStringToFile(ExpandConstant('{app}\server\.env'), EnvContent, False);
end;

// Create ecosystem.config.js for the installed path
procedure CreateEcosystemConfig();
var
  Content: String;
begin
  Content :=
    'module.exports = {' + #13#10 +
    '  apps: [' + #13#10 +
    '    {' + #13#10 +
    '      name: ''turnfix-server'',' + #13#10 +
    '      script: ''./dist/index.js'',' + #13#10 +
    '      instances: 1,' + #13#10 +
    '      exec_mode: ''fork'',' + #13#10 +
    '      watch: false,' + #13#10 +
    '      max_memory_restart: ''500M'',' + #13#10 +
    '      env: {' + #13#10 +
    '        NODE_ENV: ''production'',' + #13#10 +
    '        PORT: ' + ServerPort + #13#10 +
    '      },' + #13#10 +
    '      error_file: ''./logs/err.log'',' + #13#10 +
    '      out_file: ''./logs/out.log'',' + #13#10 +
    '      log_date_format: ''YYYY-MM-DD HH:mm:ss Z'',' + #13#10 +
    '      merge_logs: true,' + #13#10 +
    '      autorestart: true,' + #13#10 +
    '      max_restarts: 10,' + #13#10 +
    '      min_uptime: ''10s'',' + #13#10 +
    '      restart_delay: 2000,' + #13#10 +
    '      kill_timeout: 10000,' + #13#10 +
    '      listen_timeout: 5000,' + #13#10 +
    '      exp_backoff_restart_delay: 100,' + #13#10 +
    '      stop_exit_codes: [0]' + #13#10 +
    '    },' + #13#10 +
    '    {' + #13#10 +
    '      name: ''turnfix-jury-server'',' + #13#10 +
    '      script: ''../jury-server/src/index.js'',' + #13#10 +
    '      instances: 1,' + #13#10 +
    '      exec_mode: ''fork'',' + #13#10 +
    '      watch: false,' + #13#10 +
    '      max_memory_restart: ''300M'',' + #13#10 +
    '      env: {' + #13#10 +
    '        NODE_ENV: ''production'',' + #13#10 +
    '        JURY_PORT: ' + JuryPort + ',' + #13#10 +
    '        MAIN_SERVER_URL: ''http://localhost:' + ServerPort + '''' + #13#10 +
    '      },' + #13#10 +
    '      error_file: ''./logs/jury-err.log'',' + #13#10 +
    '      out_file: ''./logs/jury-out.log'',' + #13#10 +
    '      log_date_format: ''YYYY-MM-DD HH:mm:ss Z'',' + #13#10 +
    '      merge_logs: true,' + #13#10 +
    '      autorestart: true,' + #13#10 +
    '      max_restarts: 10,' + #13#10 +
    '      min_uptime: ''10s'',' + #13#10 +
    '      restart_delay: 2000,' + #13#10 +
    '      kill_timeout: 10000,' + #13#10 +
    '      listen_timeout: 5000' + #13#10 +
    '    }' + #13#10 +
    '  ]' + #13#10 +
    '};' + #13#10;
  
  SaveStringToFile(ExpandConstant('{app}\server\ecosystem.config.js'), Content, False);
end;

// Check PowerShell availability before installation begins
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
  BackupLines: TArrayOfString;
  BackupResult: String;
  BackupResultFile: String;
  MigrationResultFile: String;
  MigrationLines: TArrayOfString;
begin
  Result := '';
  NeedsRestart := False;
  
  // Find PowerShell and cache the path
  PowerShellPath := FindPowerShell();
  
  if PowerShellPath = '' then
  begin
    Result := 'PowerShell konnte nicht gefunden werden!' + #13#10 + #13#10 +
              'TurnFix benötigt PowerShell für die Installation.' + #13#10 +
              'Windows PowerShell 5.1 sollte auf Windows 10 vorinstalliert sein.' + #13#10 + #13#10 +
              'Mögliche Lösungen:' + #13#10 +
              '- Starten Sie den Computer neu und versuchen Sie es erneut' + #13#10 +
              '- Prüfen Sie ob C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe existiert' + #13#10 +
              '- Installieren Sie PowerShell von https://aka.ms/powershell';
  end
  else
    Log('PowerShell found at: ' + PowerShellPath);

  if Result <> '' then Exit;
  ExistingInstallation := FileExists(ExpandConstant('{app}\server\.env'));
  if not ExistingInstallation then
  begin
    if DirExists(ExpandConstant('{app}\server')) then
      Result := CustomMessage('ExistingConfigMissing');
    Exit;
  end;

  if not BackupPage.Values[0] then
    Log('Pre-upgrade backup skipped by user choice.');
  if BackupPage.Values[0] then
  begin
  WizardForm.StatusLabel.Caption := CustomMessage('CreatingBackup');
  ExtractTemporaryFile('node.exe');
  ExtractTemporaryFile('backup.js');
  ExtractTemporaryFile('pre-upgrade-backup.js');
  BackupResultFile := ExpandConstant('{tmp}\turnfix-backup-result.txt');
  DeleteFile(BackupResultFile);
  if not Exec(ExpandConstant('{tmp}\node.exe'),
    '"' + ExpandConstant('{tmp}\pre-upgrade-backup.js') + '"' +
    ' "' + ExpandConstant('{app}') + '"' +
    ' "' + ExpandConstant('{commonappdata}\TurnFix\Backups') + '"' +
    ' "' + ExpandConstant('{tmp}\backup.js') + '"' +
    ' "' + BackupResultFile + '"',
    ExpandConstant('{app}\server'), SW_HIDE, ewWaitUntilTerminated, ResultCode) then
  begin
    Result := CustomMessage('BackupFailed');
    Exit;
  end;
  BackupResult := '';
  if LoadStringsFromFile(BackupResultFile, BackupLines) and (GetArrayLength(BackupLines) > 0) then
    BackupResult := BackupLines[0];
  if (ResultCode <> 0) or (BackupResult = '') then
  begin
    Result := CustomMessage('BackupFailed') + #13#10 + #13#10 + BackupResult;
    Exit;
  end;
  Log('Pre-upgrade backup created: ' + BackupResult);
  MsgBox(CustomMessage('BackupComplete') + #13#10 + #13#10 + BackupResult, mbInformation, MB_OK);
  end
  else
    ExtractTemporaryFile('node.exe');

  ExtractTemporaryFile('check-upgrade-migrations.js');
  MigrationResultFile := ExpandConstant('{tmp}\turnfix-migration-preflight.txt');
  DeleteFile(MigrationResultFile);
  if not Exec(ExpandConstant('{tmp}\node.exe'),
    '"' + ExpandConstant('{tmp}\check-upgrade-migrations.js') + '"' +
    ' "' + ExpandConstant('{app}') + '"' +
    ' "' + MigrationResultFile + '"',
    ExpandConstant('{app}\server'), SW_HIDE, ewWaitUntilTerminated, ResultCode) then
  begin
    Result := CustomMessage('MigrationPreflightFailed');
    Exit;
  end;
  if ResultCode <> 0 then
  begin
    Result := CustomMessage('MigrationPreflightFailed');
    if LoadStringsFromFile(MigrationResultFile, MigrationLines) and (GetArrayLength(MigrationLines) > 0) then
      Result := Result + #13#10 + #13#10 + MigrationLines[0];
    Exit;
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  ResultCode: Integer;
  NodePath: String;
  NssmPath: String;
  AppPath: String;
  PgInstaller: String;
begin
  // === Stop running services before file copy (upgrade scenario) ===
  // Files in server/dist/ are locked while node.exe runs the service.
  // We stop both services here (ssInstall fires before Inno Setup copies files).
  if CurStep = ssInstall then
  begin
    Log('Stopping TurnFix services before file installation...');
    Exec(ExpandConstant('{sys}\sc.exe'), 'stop TurnFixJuryServer', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    Log('sc stop TurnFixJuryServer: ' + IntToStr(ResultCode));
    Exec(ExpandConstant('{sys}\sc.exe'), 'stop TurnFixServer', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    Log('sc stop TurnFixServer: ' + IntToStr(ResultCode));
    // Kill lingering node.exe/nssm.exe processes attached to these services
    Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /FI "SERVICES eq TurnFixServer"', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /FI "SERVICES eq TurnFixJuryServer"', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    // Kill tray process to release scripts\TurnFixTray.exe lock during upgrades
    Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM "TurnFixTray.exe"', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    Log('taskkill TurnFixTray.exe: ' + IntToStr(ResultCode));
    // Legacy PowerShell tray variant (if still running)
    Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /FI "WindowTitle eq TurnFix*" /IM powershell.exe', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    Sleep(2000);
  end;

  if CurStep = ssPostInstall then
  begin
    AppPath := ExpandConstant('{app}');
    NodePath := AppPath + '\nodejs\node.exe';
    NssmPath := AppPath + '\nssm\nssm.exe';
    
    // === Install PostgreSQL (if selected) ===
    if IsComponentSelected('postgresql') then
    begin
      if IsPostgreSQLInstalled then
      begin
        // PostgreSQL is already installed, skip
        WizardForm.StatusLabel.Caption := CustomMessage('PostgreSQLAlreadyInstalled');
        MsgBox(CustomMessage('PostgreSQLAlreadyInstalled'), mbInformation, MB_OK);
      end
      else
      begin
      WizardForm.StatusLabel.Caption := CustomMessage('InstallingPostgreSQL');
      
      PgInstaller := ExpandConstant('{tmp}\postgresql-installer.exe');
      if FileExists(PgInstaller) then
      begin
        // Silent PostgreSQL installation
        Exec(PgInstaller, 
          '--mode unattended --unattendedmodeui minimal' +
          ' --superpassword "' + DbPassword + '"' +
          ' --serverport 5432' +
          ' --servicename postgresql-16' +
          ' --servicepassword "' + DbPassword + '"' +
          ' --install_runtimes 0',
          '', SW_SHOW, ewWaitUntilTerminated, ResultCode);
          
        if ResultCode <> 0 then
          MsgBox('PostgreSQL Installation hatte Probleme (Code: ' + IntToStr(ResultCode) + ').' + #13#10 +
                 'Bitte prüfen Sie die PostgreSQL-Installation manuell.', mbInformation, MB_OK);
      end;
      end;  // end else (not already installed)
    end;
    
    // === Create .env file ===
    WizardForm.StatusLabel.Caption := CustomMessage('InstallingApplication');
    if not ExistingInstallation then
      CreateEnvFile();
    CreateEcosystemConfig();

    if ExistingInstallation then
    begin
      Log('Applying database migrations before starting services...');
      if not Exec(NodePath,
        '"' + AppPath + '\server\node_modules\prisma\build\index.js" migrate deploy' +
        ' --schema="' + AppPath + '\server\prisma\schema.prisma"',
        AppPath + '\server', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
        RaiseException(CustomMessage('MigrationFailed'));
      if ResultCode <> 0 then
        RaiseException(CustomMessage('MigrationFailed') + ' (Code: ' + IntToStr(ResultCode) + ')');
    end;
    
    // === Install Windows Service (if selected) ===
    if IsComponentSelected('service') then
    begin
      WizardForm.StatusLabel.Caption := CustomMessage('ConfiguringService');
      if PowerShellPath <> '' then
      begin
        if not Exec(PowerShellPath,
          '-NoProfile -ExecutionPolicy Bypass -File "' + AppPath + '\scripts\configure-service.ps1"' +
          ' -InstallDir "' + AppPath + '"' +
          ' -NodePath "' + NodePath + '"' +
          ' -NssmPath "' + NssmPath + '"' +
          ' -ServerPort "' + ServerPort + '"' +
          ' -JuryPort "' + JuryPort + '"',
          AppPath, SW_SHOW, ewWaitUntilTerminated, ResultCode) then
          Log('ERROR: Failed to run configure-service.ps1')
        else if ResultCode <> 0 then
          MsgBox('Service-Konfiguration hatte Probleme (Code: ' + IntToStr(ResultCode) + ').' + #13#10 +
                 'Bitte prüfen Sie die Dienste manuell.', mbInformation, MB_OK);
      end;
    end;
    
    // === Configure Firewall (if selected) ===
    if IsComponentSelected('firewall') then
    begin
      WizardForm.StatusLabel.Caption := CustomMessage('ConfiguringFirewall');
      if PowerShellPath <> '' then
      begin
        if not Exec(PowerShellPath,
          '-NoProfile -ExecutionPolicy Bypass -File "' + AppPath + '\scripts\configure-firewall.ps1"' +
          ' -ServerPort "' + ServerPort + '"' +
          ' -JuryPort "' + JuryPort + '"',
          AppPath, SW_HIDE, ewWaitUntilTerminated, ResultCode) then
          Log('ERROR: Failed to run configure-firewall.ps1');
      end;
    end;

    // === Start Tray Icon (if selected) ===
    if IsComponentSelected('trayicon') then
    begin
      Exec(AppPath + '\scripts\TurnFixTray.exe', '',
        AppPath, SW_HIDE, ewNoWait, ResultCode);
    end;
    
    // === Show DB Wizard warning ===
    if not ExistingInstallation then
      SuppressibleMsgBox(FmtMessage(CustomMessage('DbWizardWarning'), [GetConfigurationUrl('')]), mbInformation, MB_OK, IDOK);
    
    WizardForm.StatusLabel.Caption := CustomMessage('InstallationComplete');
  end;
end;

// Custom uninstall steps
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  ResultCode: Integer;
  AppPath: String;
begin
  if CurUninstallStep = usUninstall then
  begin
    AppPath := ExpandConstant('{app}');
    
    // Kill tray icon process
    Exec('taskkill', '/F /IM TurnFixTray.exe', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    Exec('taskkill', '/F /FI "WindowTitle eq TurnFix*" /IM powershell.exe', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    
    // Remove tray icon autostart shortcut
    DeleteFile(ExpandConstant('{commonstartup}\TurnFix Tray.lnk'));
    
    // Remove firewall rules
    Exec('netsh', 'advfirewall firewall delete rule name="TurnFix Server"', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    Exec('netsh', 'advfirewall firewall delete rule name="TurnFix Jury Portal"', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  end;
end;
