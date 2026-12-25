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
4. Die Datenbank ist zunächst leer. Für Stammdaten und Beispieldaten die
   Anwendung öffnen, die Browser-Entwicklerkonsole öffnen und einmal Folgendes
   ausführen:

   ```js
   for (const name of ['production-statuses', 'standard-countries', 'gymnet-preset', 'production-disciplines', 'discipline-groups', 'sample-data']) {
     const response = await fetch(`/api/configuration/${name}`, {
       method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
     });
     if (!response.ok) throw new Error(`${name}: ${await response.text()}`);
     console.log(name, await response.json());
   }
   ```

   Anschließend die Seite neu laden. Bei einem Fehler die Fehlermeldung und
   Render-Logs prüfen. Keine bestehende Datenbank anschließen.

Der Service erstellt bzw. aktualisiert das Schema beim Start mit `prisma db push`.
Es gibt derzeit keine versionierten Prisma-Migrationen; Änderungen, die Datenverlust
erfordern, werden nicht automatisch akzeptiert und verhindern den Start. Für
Schemaänderungen ist deshalb eine bewusste Migration erforderlich. Bei einem
Fehler die Deploy-Logs in Render prüfen.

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
