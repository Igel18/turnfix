# TurnFix als Render-Testinstanz

Der Blueprint `render.yaml` im Repository-Hauptverzeichnis erstellt einen Web-Service
und eine PostgreSQL-Datenbank in Frankfurt. Frontend und API laufen unter derselben
HTTPS-Adresse. Es ist kein Windows-Installer erforderlich.

## Bereitstellen

1. Diesen Stand in einen Git-Branch pushen und bei [Render](https://dashboard.render.com/)
   anmelden.
2. **New > Blueprint** wählen, das Repository und den Branch verbinden und den
   Blueprint synchronisieren. Render erstellt Web-Service und Datenbank; die
   verfügbaren Tarife und eventuelle Kosten vor der Bestätigung prüfen.
3. Nach dem Deploy die `onrender.com`-Adresse des Web-Services öffnen.
   Benutzername ist `turnfix`; das generierte Passwort `TURNFIX_DEMO_PASSWORD`
   steht im Render-Dashboard unter **Environment** des Web-Services. Bei Bedarf
   dort ändern und neu deployen. Passwort nur an vertrauenswürdige Tester weitergeben.
4. Die Datenbank ist zunächst leer. In **Einstellungen > Datenbank >
   Setup-Assistent** „Aktuell verbundene Datenbank verwenden“ auswählen. Nach
   Prüfung des Datenbanknamens und Bestätigung des Warnhinweises die gewünschten
   Importschritte ausführen: Status, Standardländer, GymNet-Voreinstellungen,
   Produktions-Disziplinen und Disziplin-Gruppen; Muster-Daten sind optional.
   Die GymNet-Voreinstellungen vor den Produktions-Disziplinen ausführen.
   Die Datenbank wird dabei nicht zurückgesetzt.

   **Achtung:** Der GymNet-Import kann vorhandene Formeln und Disziplinen mit
   belegten IDs überschreiben. Vor Importen in eine bereits genutzte Datenbank
   eine Sicherung erstellen. Veranstaltungen, die vor den GymNet-Voreinstellungen
   importiert wurden, erhalten fehlende Gerätezuordnungen nicht automatisch und
   müssen gegebenenfalls erneut importiert werden.

Der Service führt beim Start `prisma migrate deploy` aus. Eine neue Datenbank
erhält so Schema und Datenmigrationen. Eine bestehende Datenbank ohne
Migrationshistorie muss **vor dem Deploy** nach Sicherung und Schemaabgleich
einmalig in die Migrationshistorie übernommen werden; andernfalls schlägt der
Start absichtlich fehl. Das Vorgehen beschreibt
[Datenbanksicherung beim Setup](../documentation/newWebbased/setup-datenbanksicherung.md).
`prisma db push` darf hierfür nicht verwendet werden. Bei einem Fehler die
Deploy-Logs in Render prüfen.

## Wichtige Einschränkungen

- **Nur für Tests mit synthetischen Daten.** Die Anwendung besitzt derzeit keine
  durchgängige Benutzer- und Rollenverwaltung. Der Blueprint ergänzt einen
  gemeinsamen HTTP-Basic-Schutz für die Hauptanwendung und Socket.IO, ist aber
  keine produktionsreife Mehrbenutzer- oder Mandantentrennung. Wer das Passwort
  kennt, erhält weitreichenden Zugriff, einschließlich Verwaltung und Datenänderung.
- Der Blueprint unterstützt die von Render vergebene `onrender.com`-Adresse;
  zusätzliche Domains benötigen eine entsprechende Anpassung der Origin-Prüfung.
- Das separate Jury-Portal und der lokale Datenbank-/Windows-Dienst-Assistent
  werden durch diesen Blueprint nicht bereitgestellt. Links zum Jury-Portal sind
  in dieser Testinstanz nicht nutzbar.
- Im Free-Tarif schläft der Web-Service bei Inaktivität ein. Hochgeladene Dateien,
  lokale Konfiguration und lokale Backups gehen bei Neustart, Redeploy oder
  Einschlafen verloren. PostgreSQL-Daten bleiben davon getrennt erhalten; eine
  kostenlose Render-Datenbank läuft laut Render nach 30 Tagen ab. Siehe
  [Render Free](https://render.com/docs/free) für aktuelle Limits und Kosten.
- Nicht auf lokale Backups oder die Dauerhaftigkeit einer kostenlosen Datenbank
  verlassen. Die Instanz ist weder für personenbezogene Wettkampfdaten noch für
  den produktiven Wettkampfbetrieb vorgesehen.
