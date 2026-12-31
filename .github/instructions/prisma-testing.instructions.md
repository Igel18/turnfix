---
description: Prisma-Client und Datenbanktests ohne unbeabsichtigte Änderungen prüfen
applyTo: 'newWebBased/server/{prisma/**,tests/**}'
---

Teile von `newWebBased/server/node_modules/.prisma/client` sind versioniert.
Ein normales `prisma generate` verändert daher Dateien im Arbeitsbaum. Für
isolierte Prüfungen den Client in ein temporäres Verzeichnis generieren und
TypeScript beziehungsweise Jest darauf verweisen; vorhandene Änderungen nicht
überschreiben. Für ein Deployment muss der zum Schema passende Client bewusst
generiert werden.

Die Server-Jest-Konfiguration erstellt eine eigene Testdatenbank und entfernt
sie im globalen Teardown. Vor Datenbanktests Konfiguration und Ziel prüfen;
niemals dafür eine vorhandene Datenbank zurücksetzen oder löschen.
