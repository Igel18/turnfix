---
description: Jury-Proxy und Socket.IO-Zugriff sicher ändern
applyTo: 'newWebBased/jury-server/src/**'
---

`http-proxy-middleware` mit `ws: true` registriert nach einer HTTP-Anfrage einen eigenen Upgrade-Listener und umgeht dabei Express-Middleware. Der Jury-Service muss Upgrades selbst auf Authentifizierung und Origin prüfen und erst danach an `socketProxy.upgrade` übergeben; `ws: false` verhindert den automatischen Listener.
