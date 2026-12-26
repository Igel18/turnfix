# Datenbanksicherung beim Setup

Die Sicherung ist im Setup standardmaessig eingeschaltet und kann auf der
Seite "Datenbanksicherung" abgewahlt werden. Ohne Sicherung besteht bei
Datenbankaenderungen das Risiko eines Datenverlusts. Fuer unbeaufsichtigte
Installationen kann sie mit dem Setup-Parameter `/NOBACKUP` ausgeschaltet
werden. Ohne diesen Parameter bleibt sie standardmaessig aktiviert.

Bei aktivierter Sicherung sichert das Setup vor einem Update die in der bestehenden Serverkonfiguration
eingetragene PostgreSQL-Datenbank. Die Sicherung wird vor dem Stoppen des
TurnFix-Dienstes erstellt. Schlaegt die Sicherung fehl, wird das Update
abgebrochen und der Dienst nicht vom Setup gestoppt.

Bei einer Neuinstallation erstellt das Setup keine Datenbank und fuehrt keinen
Schema-Abgleich aus. Eine neue Datenbank wird anschliessend in den Einstellungen
mit dem Datenbank-Setup-Assistenten angelegt. Der Assistent ist fuer neue,
leere Datenbanken vorgesehen. Bei einer bestehenden Datenbank muss vor einer
manuellen Schemaaenderung eine eigene Sicherung erstellt werden; die
Setup-Sicherung schuetzt nur bestehende TurnFix-Installationen beim Update.

Das Setup verwendet das konfigurierte Ziel der zyklischen Sicherung und legt
seine Sicherungen darin im Unterordner `setup` ab. Ist kein Ziel konfiguriert,
wird `%ProgramData%\TurnFix\Backups\setup` verwendet. Der vollstaendige Pfad
der erstellten Sicherung wird im Setup angezeigt und protokolliert. Der
Unterordner verhindert, dass die Aufraeumroutine der zyklischen Sicherung die
Setup-Sicherung entfernt.

Die Sicherung enthaelt neben dem Datenbank-Dump auch Konfigurationsdateien,
unter anderem die Server-`.env` mit Zugangsdaten. Das Sicherungsziel muss vor
unbefugtem Zugriff geschuetzt werden. Fuer die Sicherung muss ein passendes
PostgreSQL-Programm `pg_dump` erreichbar sein.

Bei Updates bleiben die bestehende Server-`.env` und die Datenbankauswahl
erhalten. Nach der Sicherung prueft das Setup die Migrationshistorie, bevor
es die Dienste stoppt. Nach dem Kopieren der Dateien wendet es ausstehende
Migrationen an; bei einem Fehler startet es die Dienste nicht.

## Prisma-Migrationen und bestehende Datenbanken

Die Migration `0_init` beschreibt das bisherige Schema mit verpflichtendem
Wettkampfort. Die nachfolgende Migration erlaubt Veranstaltungen ohne
Wettkampfort. Die Riegen-Migration legt veranstaltungsbezogene Riegen an,
erweitert die Namensspalten auf 100 Zeichen und uebernimmt vorhandene Namen aus
Wertungen, Mannschaften und Geraetezuordnungen. Datenbank-Trigger registrieren
neue Namen auch dann, wenn bestehende Schreibwege diese Tabellen direkt aendern.

Fuer eine neue, leere Datenbank kann `npx prisma migrate deploy` im
Verzeichnis `newWebBased/server` die Migrationen ausfuehren. Der
Datenbank-Setup-Assistent fuehrt dieselben Migrationen aus. `prisma db push`
darf hierfuer nicht verwendet werden: Es fuehrt weder die Datenuebernahme noch
die Trigger aus und erstellt keine Prisma-Migrationshistorie.

Eine bereits eingerichtete Datenbank darf `0_init` nicht erneut ausfuehren.
Vor einer manuellen Uebernahme in die Migrationshistorie sind die Zielverbindung
und eine geeignete Sicherung zu pruefen. Das Datenbankschema muss mit der
Baseline uebereinstimmen; bei bereits optionalem Wettkampfort ist auch dieser
bekannte Zwischenstand zulaessig. Andere Abweichungen sowie Datenbankobjekte,
die Prisma nicht erfasst, muessen vorher geklaert werden.

Erst nach dieser Pruefung kann `npx prisma migrate resolve --applied 0_init`
die Baseline als bereits ausgefuehrt markieren. Anschliessend wendet
`npx prisma migrate deploy` die noch ausstehenden Migrationen an. Die
Wettkampfort-Migration kann auch dann ausgefuehrt werden, wenn die Spalte
bereits optional ist.

Die erstmalige Baseline-Uebernahme erfolgt nicht automatisch und muss vor dem
Update einer bestehenden Installation ohne Migrationshistorie manuell nach
Schemaabgleich durchgefuehrt werden. Bei fehlender oder leerer Historie bricht
das Setup vor dem Stoppen der Dienste ab. Die Historienpruefung ersetzt keinen
Schemaabgleich. Ohne Riegentabelle koennen die neuen Riegen-Endpunkte nicht
verwendet werden.