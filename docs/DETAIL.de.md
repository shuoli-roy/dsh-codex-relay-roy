# DSH-Codex Relay — 0.4.0

Autor: shuoli-roy · Repository: https://github.com/shuoli-roy/dsh-codex-relay · Lizenz: MIT

DSH-Codex Relay führt die native Linux-Codex-CLI in WSL aus DeepSeek Harness aus. Das Plugin heißt **DSH-Codex Relay**; in den Agent presets erscheint das Preset als **DSH-Codex relay** (kleines r). Es ist ein unabhängig gepflegtes Plugin und kein offizieller Bestandteil von DSH oder OpenAI.

## Installation

1. Öffne links in der Seitenleiste **Plugins → Add plugin**.
2. Empfohlen: Füge die Git-Adresse mit Fixierung auf einen vollständigen 40-stelligen Commit hinzu:
   `git+https://github.com/shuoli-roy/dsh-codex-relay.git#<vollständiger 40-stelliger Commit>`
   Jede Release-Seite des Repositorys nennt die Adresse mit dem tatsächlichen vollständigen Commit-SHA.
3. Alternativ lädst du die `.tgz` unter **Releases** herunter und installierst sie über denselben Einstieg. Git-Kopien lassen sich auf der Plugin-Seite mit einem Klick aktualisieren; `.tgz`- und Release-Kopien müssen manuell aktualisiert werden.

Bevor du das alte Paket `dsh-codex-relay-roy` (0.3.0-roy.40) entfernst, beende aktive Turns und Wartungsjobs und sichere dein DSH-Profil. Aktiviere altes und neues Paket nicht gleichzeitig: Beide registrieren den Relay-Host und das Preset `relay-codex`. Vorhandene Kontodateien und Sitzungsverläufe werden durch das Upgrade nicht gelöscht. Profil-Overrides, die auf den alten Paket- oder Modulnamen verweisen, müssen möglicherweise an die neuen Row- und Modulnamen angepasst werden; prüfe sie und sichere vorher das Profil. Dies ist keine garantierte Ein-Klick-Migration der Konfiguration.

## Einstellungen und Funktionen

Öffne links **Plugins → DSH-Codex Relay**. Der **Settings**-Tab der Plugin-Seite enthält **Account**, **Models**, **Network**, **Connection** und **Session import**, gefolgt vom Panel **Plugin updates** und dem Abschnitt **Advanced Debug**. Die Aktion **Configure** in der Zeile `relay-codex-host` öffnet dieselbe Relay-Seite. Der frühere Einstieg „Settings → Plugin settings“ wird nicht mehr verwendet.

Verwalte isolierte Codex-Kontoprofile und die Anmeldung; rufe die Modelle der nativen CLI ab und wähle Modell, Effort und Service-Tier; prüfe und speichere unterstützte Proxy-Einstellungen ausdrücklich; prüfe die Linux-Laufzeit und pflege die CLI; und scanne einen Workspace, prüfe und importiere Codex-Threads ausdrücklich. Das bloße Öffnen der Einstellungen oder von Session import startet weder Scan noch Import.

Relay umfasst außerdem die Workbench (Tasks, Dateiprüfung, abgesichertes Undo und Aktivität), Bild- und Dokumentauslieferungen sowie native Fragekarten. Bilder nutzen den Attachment-Speicher und die Galerie von DSH. Einige ältere Bedienelemente hängen weiterhin von Host-UI-Interna ab; dieses Release beansprucht daher nicht, jedes versionsübergreifende Oberflächenrisiko beseitigt zu haben.

Wähle für eine neue Sitzung das Agent-Preset **DSH-Codex relay**. Der Plugin-Name bleibt **DSH-Codex Relay**. In Statistiken kann das Preset als `Dsh-Codex Relay (relay-codex)` erscheinen.

## Updates

Die Plugin-Seite liest die GitHub-Tags dieses Repositorys und zeigt die aktuelle Version sowie den neuesten Release. Mit **Erneut prüfen** aktualisierst du die Prüfung. Gibt es einen neueren Release und meldet DSH, dass diese Kopie aus dem erwarteten Git-Repository stammt, erscheint **Auf vX aktualisieren**. Der native Plugin-Manager von DSH deaktiviert das Plugin kurz, entfernt die alte Kopie, installiert die commit-gebundene Git-Angabe und stellt die vorherige Version wieder her, wenn die Installation scheitert. In manchen Fällen ist ein Neustart von DSH erforderlich; folge der Neustart-Aufforderung und warte, bis aktive Arbeit beendet ist.

Prüfergebnisse werden etwa eine Stunde lang zwischengespeichert. Bei Netzwerkfehlern oder einem erreichten GitHub-API-Limit erscheint eine Meldung; die Release-Downloads bleiben verfügbar. Eine fehlgeschlagene Prüfung belegt nicht, dass die installierte Version aktuell ist. Bei `.tgz`- und Release-Kopien erklärt die Seite, dass manuell aktualisiert werden muss: Lade das neue Archiv unter **Releases** herunter und ersetze das Bundle über den DSH-Plugin-Manager. Bearbeite das Profil nicht von Hand und lösche keine installierten Module.

## Fragen, asynchrone Antworten und Abrechnung

- Das Schließen oder Überspringen einer Fragekarte erteilt niemals Berechtigungen. Sensible RPC-Abfragen sowie Geheimnis- oder Autorisierungsabfragen dürfen nicht in die allgemeine Fragekarte eingegeben werden; sitzungsbezogene Berechtigungsanfragen nutzen weiterhin den Genehmigungsdienst von DSH.
- Eine synchrone Codex-Frage wartet auf ihre passende RPC-Antwort. Eine asynchrone Karte kann beantwortet werden, während native Arbeit weiterläuft. Ist der Turn bereits abgeschlossen, werden eingereichte Antworten nach dem Abschluss der Karten zu einer gewöhnlichen DSH-Folgenachricht zusammengeführt; dadurch kann ein neuer kostenpflichtiger Turn ausgelöst werden. Zeitüberschreitungen oder unbestätigte Sendungen werden nicht automatisch wiederholt; prüfe die Sitzung, bevor du erneut sendest.
- Eine aktive asynchrone Karte verfällt 15 Minuten nach Abschluss sowie bei einem neuen Turn, bei Änderungen an Bindung, Konto oder Verbindung, bei Abbruch oder beim Beenden. Das erneute Öffnen des Verlaufs sendet keine Antwort erneut.

## Sicherheits- und Kontohinweise

- Nutze nur eine vertrauenswürdige WSL-Umgebung, eine vertrauenswürdige Linux-Codex-CLI und vertrauenswürdige lokale Software. Prüfungen des Paketlayouts sind keine kryptografische Beglaubigung.
- Das optionale OpenAI-API-Profil wird unabhängig von einem ChatGPT-Abo abgerechnet und zeigt weder ChatGPT-Kontingent noch Guthaben. Gib den Schlüssel nur im maskierten Feld unter Account ein. Die ausgewählte offizielle CLI speichert ihn im Klartext in der `auth.json` des dedizierten privaten Profils; Relay führt keinen zweiten Zugangsdatenspeicher. Verwende für dieses Profil niemals ein Standard- oder gemeinsames `CODEX_HOME`.
- **Show full key** ist eine separate, ausdrückliche Aktion der Besitzerin oder des Besitzers für das dedizierte API-Profil. Sie wird beim Ausblenden, Fokusverlust, Tabwechsel, Schließen der Einstellungen, Profilwechsel oder nach 30 Sekunden zurückgesetzt. Vermeide Bildschirmfreigaben, während der Schlüssel sichtbar ist, und füge Schlüssel niemals in Chat oder Logs ein.
- Kontowechsel, Moduswechsel, Statusaktualisierung, Modellabruf oder Deaktivieren von Relay melden dich nicht ab und löschen weder Kontodateien noch Verlauf. Die Installation von Relay meldet dich nicht an, ändert nicht das Standardmodell und aktualisiert die CLI nicht. Die CLI-Wartung erfordert eine eigene Bestätigung und eine inaktive Laufzeit; nicht unterstützte oder angepasste Installationen müssen manuell aktualisiert werden.
- Eine asynchrone Antwort, die nach Abschluss des Turns gesendet wird, kann als neuer Turn abgerechnet werden. Gib in keiner Antwort Geheimnisse ein.

## Attribution

Upstream: relay-dsh-plugin-codex v0.2.4 von yangbobo2021 und Relay contributors (MIT, Copyright (c) 2026 yangbobo2021 and Relay contributors); Baseline dsh-codex-native-wsl 0.3.0-wsl.2, vom Benutzer bereitgestellt. Interaktion der Netzwerkeinstellungen und Klassifikation der Probes sind angelehnt an DSH-Codex Connect (Frank Song, Apache-2.0); Klassifikation des Update-Zustands und Versionsvergleich sind aus DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao) adaptiert. MIT-Lizenz, NOTICE, PROVENANCE, docs/licenses und Komponentenherkunftshinweise bleiben erhalten. Autor: shuoli-roy.
