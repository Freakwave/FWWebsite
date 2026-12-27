# Login-Bereich für Giemsa – Feature-Katalog & Entscheidungsgrundlage

**Erstellt am:** 27. Dezember 2026
**Status:** Ideensammlung / Diskussionsgrundlage – noch keine Umsetzungsentscheidung
**Gilt für:** FWWebsite / Giemsa (tägliche Logikrätsel)

> [!IMPORTANT]
> Ein Login-Bereich bedeutet zwangsläufig, dass **personenbezogene Daten** (mindestens eine Kennung, meist E-Mail, Sitzungsdaten, Spielstände) serverseitig verarbeitet und gespeichert werden. Das widerspricht den aktuell bestätigten Annahmen in [`docs/legal-baseline.md`](legal-baseline.md) („keine personenbezogenen Daten“, „keine Cookies“, „kein Cookie-Banner“). Jede Umsetzung erfordert daher vorher eine bewusste Entscheidung des Betreibers sowie eine Überarbeitung von Datenschutzerklärung, Baseline und ggf. Impressumspflicht. Siehe [Kapitel 14](#14-recht-datenschutz--sicherheit--pflichten-die-mitkommen).

---

## Inhaltsverzeichnis

1. [Ausgangslage](#1-ausgangslage)
2. [Kurzfazit: Lohnt sich das?](#2-kurzfazit-lohnt-sich-das)
3. [Nutzer: Konto, Profil & Identität](#3-nutzer-konto-profil--identität)
4. [Nutzer: Synchronisierung & Datensicherheit](#4-nutzer-synchronisierung--datensicherheit)
5. [Nutzer: Statistiken, Fortschritt & Selbstreflexion](#5-nutzer-statistiken-fortschritt--selbstreflexion)
6. [Nutzer: Motivation, Gamification & Belohnungen](#6-nutzer-motivation-gamification--belohnungen)
7. [Nutzer: Soziales, Community & Wettbewerb](#7-nutzer-soziales-community--wettbewerb)
8. [Nutzer: Personalisierung & Komfort](#8-nutzer-personalisierung--komfort)
9. [Nutzer: Lernen & Deduktionsschule](#9-nutzer-lernen--deduktionsschule)
10. [Nutzer: Benachrichtigungen & Erinnerungen](#10-nutzer-benachrichtigungen--erinnerungen)
11. [Nutzer: Barrierefreiheit & Inklusion](#11-nutzer-barrierefreiheit--inklusion)
12. [Nutzer: Kreative Inhalte & Mitmachen](#12-nutzer-kreative-inhalte--mitmachen)
13. [Admin: Überblick, Steuerung & Betrieb](#13-admin-überblick-steuerung--betrieb)
14. [Recht, Datenschutz & Sicherheit – Pflichten, die mitkommen](#14-recht-datenschutz--sicherheit--pflichten-die-mitkommen)
15. [Technik & Architektur](#15-technik--architektur)
16. [Monetarisierung & Zukunftsoptionen (optional)](#16-monetarisierung--zukunftsoptionen-optional)
17. [Kosten, Aufwand & Risiken](#17-kosten-aufwand--risiken)
18. [Alternativen ohne klassischen Login](#18-alternativen-ohne-klassischen-login)
19. [Priorisierung & Roadmap-Vorschlag](#19-priorisierung--roadmap-vorschlag)
20. [Offene Entscheidungsfragen](#20-offene-entscheidungsfragen)

---

## 1. Ausgangslage

Was die Seite heute schon kann (ohne Login):

- **12 tägliche Logikrätsel** (Flussschleife, Gleiswechsel, Farbfelder, Schlangenring, Zoodoku, Aquarium, Sonnenpfad, Inselbrücken, Zeltplatz, Laternenhof, Gartenbeete, Schäfchenblick) in drei Stufen (Leicht, Mittel, Knifflig).
- **Wöchentlich generierte Rätsel** mit Archiv-Kalender (`src/shell/archive-calendar.js`).
- **Lokale Statistiken** (`src/shell/stats.js`): gelöste Rätsel, Bestzeiten je Stufe, Lösungen ohne Tipp, aktuelle und längste Serie, Heatmap.
- **Spielstände pro Spiel/Datum/Stufe im Browser** (`src/shell/app.js`).
- **Teilen-Funktion** (`src/shell/share.js`), Tipps als Einzelschritte, Deduktionsschule im Hilfe-Dialog.
- **Server:** schlanker Express-Server (`server/app.js`) mit Healthcheck, statischen Dateien und ruhendem Kontakt-Router; **keine Datenbank**, keine Nutzerverwaltung.

Die zentrale Schwäche des Status quo: **Alles hängt am einzelnen Browser.** Gerätewechsel, Browser-Reset, privater Modus oder ein neues Handy löschen Serien und Statistiken. Und der Betreiber hat **keinerlei Einblick**, welche Spiele gespielt werden, wie schwer sie wirklich sind oder wo Probleme auftreten.

---

## 2. Kurzfazit: Lohnt sich das?

| Perspektive | Größter Gewinn | Größter Preis |
| --- | --- | --- |
| **Nutzer** | Serien & Statistiken überleben Gerätewechsel; Ranglisten, Freunde, Erfolge | Registrierungshürde, Vertrauensfrage bei Daten |
| **Admin** | Echte Daten zu Schwierigkeit, Beliebtheit, Fehlern; Steuerung von Rätseln und Inhalten | Datenschutzpflichten, Betrieb einer Datenbank, Sicherheitsverantwortung |
| **Projekt** | Bindung, Community, Basis für spätere Erweiterungen | Mehr Komplexität, Abkehr vom „datensparsamen Hobbyprojekt“ |

**Empfehlung in einem Satz:** Ein Login lohnt sich, wenn er **optional** bleibt („Spielen ohne Konto bleibt voll möglich“), mit einem **Admin-Bereich als erstem Schritt** startet und für Nutzer zunächst nur **Sync + erweiterte Statistiken** bringt – soziale Features erst, wenn die Basis trägt.

---

## 3. Nutzer: Konto, Profil & Identität

| # | Feature | Nutzen |
| --- | --- | --- |
| 3.1 | **Optionale Registrierung** – Spielen bleibt ohne Konto vollständig möglich | Keine Einstiegshürde, Login als Bonus statt Pflicht |
| 3.2 | **Passwortloser Login per Magic Link** (E-Mail-Link) | Kein Passwort-Management, weniger Sicherheitsrisiko |
| 3.3 | **Passkeys / WebAuthn** (Fingerabdruck, Face ID, Hardware-Schlüssel) | Modernste, phishing-resistente Anmeldung ohne Passwort |
| 3.4 | **Social Login** (GitHub, Google, Apple) – optional | Ein-Klick-Anmeldung; aber Drittanbieter-Datenfluss beachten |
| 3.5 | **Anonymes Konto mit Wiederherstellungscode** (ohne E-Mail) | Maximale Datensparsamkeit, trotzdem geräteübergreifend |
| 3.6 | **Spielername / Pseudonym** frei wählbar | Für Ranglisten ohne Klarnamen |
| 3.7 | **Avatar aus Spielmotiven** (Lokomotive, Papierboot, Schlange, Fisch, Leuchtturm, Schäfchen …) | Identität passend zur Welt der Hero-Illustrationen, keine Foto-Uploads nötig |
| 3.8 | **Profilseite** mit Lieblingsspiel, Mitglied seit, Highlights | Persönliche „Vitrine“ |
| 3.9 | **Öffentliches oder privates Profil** (Sichtbarkeit wählbar) | Kontrolle über die eigene Darstellung |
| 3.10 | **Mehrere Profile pro Haushalt** (z. B. Familie mit Kinderprofilen) | Ein Tablet, mehrere Spielende mit getrennten Serien |
| 3.11 | **Konto löschen mit einem Klick** inkl. aller Daten | Vertrauen + DSGVO Art. 17 |
| 3.12 | **Datenexport** (JSON/CSV) aller eigenen Spielstände | Transparenz + DSGVO Art. 20 |
| 3.13 | **Aktive Sitzungen anzeigen & abmelden** („Überall abmelden“) | Sicherheit bei verlorenem Gerät |
| 3.14 | **Zwei-Faktor-Authentifizierung** (optional, TOTP) | Für Nutzer, die Wert auf Sicherheit legen |

---

## 4. Nutzer: Synchronisierung & Datensicherheit

| # | Feature | Nutzen |
| --- | --- | --- |
| 4.1 | **Geräteübergreifender Spielstand** – Rätsel am Handy anfangen, am Laptop fertig lösen | Wichtigster Alltagsnutzen überhaupt |
| 4.2 | **Serien-Sicherung** – die Tagesserie geht nie wieder durch Browser-Reset verloren | Schützt den emotional wertvollsten Wert |
| 4.3 | **Automatische Übernahme lokaler Daten** beim ersten Login (Migration aus `localStorage`) | Bisheriger Fortschritt geht nicht verloren |
| 4.4 | **Konfliktauflösung** bei parallelem Spielen auf zwei Geräten (z. B. „neuester Stand gewinnt“ bzw. „gelöst gewinnt immer“) | Keine verlorenen Lösungen |
| 4.5 | **Offline-first**: Spielen ohne Netz, Sync sobald wieder online | Funktioniert in Zug, U-Bahn, Flugzeug |
| 4.6 | **Sync von Notizen und ×-Markierungen** (inkl. Kandidaten-Notizen in Sonnenpfad/Zoodoku) | Auch halbfertige Gedankengänge reisen mit |
| 4.7 | **Sync der Einstellungen** (Theme, Animationen, Sound, Tipp-Verhalten) | Überall dieselbe gewohnte Umgebung |
| 4.8 | **Überleben von Spielstandsversion-Wechseln** – serverseitige Migration statt „alte Stände werden ignoriert“ | Statistiken bleiben bei Generator-Updates erhalten |
| 4.9 | **Serien-Schutz / „Freeze“** – ein ausgelassener Tag pro Monat kostet die Serie nicht | Weniger Frust, mehr Langzeitbindung |
| 4.10 | **Wiederherstellung** versehentlich gelöschter Spielstände (Papierkorb, 30 Tage) | Fehlertoleranz |

---

## 5. Nutzer: Statistiken, Fortschritt & Selbstreflexion

| # | Feature | Nutzen |
| --- | --- | --- |
| 5.1 | **Lebenslange Statistik** über alle Geräte hinweg | Vollständiges Bild statt Browser-Fragment |
| 5.2 | **Zeitverlauf je Spiel & Stufe** (Diagramm: Lösungszeit über Wochen) | Eigene Verbesserung sichtbar machen |
| 5.3 | **Persönliche Bestzeiten** mit Datum und direktem Link zum Rätsel | Rekorde nachspielen |
| 5.4 | **Vergleich mit dem Durchschnitt** („Du warst schneller als 72 % der Spielenden“) | Einordnung ohne öffentliche Rangliste |
| 5.5 | **Tipp-Quote** pro Spiel (Lösungen ohne Tipp vs. mit Tipp) | Ehrlicher Lernfortschritt |
| 5.6 | **Stärken-/Schwächen-Profil** („Du bist stark in Pfadrätseln, Zahlenrätsel dauern länger“) | Motivation, neue Spiele auszuprobieren |
| 5.7 | **Jahres-/Monatsrückblick** („Dein Giemsa-Jahr 2026“) als teilbare Karte | Viral, emotional, perfekter Jahresend-Moment |
| 5.8 | **Erweiterte Heatmap** über das ganze Jahr (GitHub-Stil) | Konsistenz visualisieren |
| 5.9 | **Tageszeit-Analyse** („Du rätselst am liebsten um 7:30 Uhr“) | Spannende Selbsterkenntnis |
| 5.10 | **Fehlerstatistik** – wie oft wurden Züge zurückgenommen | Indikator für sauberes Deduzieren |
| 5.11 | **Archiv-Abdeckung** („Du hast 64 % des Archivs gelöst“) mit Lücken-Finder | Ziel für Vielspielende |
| 5.12 | **„Perfekte Tage“-Zähler** (alle Spiele, alle Stufen an einem Tag) | Langfristiges Ziel für Hardcore-Fans |

---

## 6. Nutzer: Motivation, Gamification & Belohnungen

| # | Feature | Nutzen |
| --- | --- | --- |
| 6.1 | **Erfolge / Abzeichen** (z. B. „Lokführer: 50 Gleiswechsel gelöst“, „Leuchtturmwärter: 10 Inselbrücken ohne Tipp“) | Langzeitziele, passend zu den Spielwelten |
| 6.2 | **Meilensteine** bei Serien (7, 30, 100, 365 Tage) mit eigener Win-Animation | Feiern besonderer Momente |
| 6.3 | **Sammelalbum** – jedes Spiel schaltet Illustrationen/Motive frei (Hero-Szenen als Sticker) | Nutzt vorhandene Hero-SVGs als Belohnung |
| 6.4 | **Levelsystem / Erfahrungspunkte** über alle Spiele | Gesamtfortschritt greifbar |
| 6.5 | **Wöchentliche Herausforderungen** („Löse diese Woche 3× Knifflig ohne Tipp“) | Abwechslung jenseits des Tagesrätsels |
| 6.6 | **Saisonale Events** (Adventskalender, Sommer-Rätselwochen, Osterei-Suche im Archiv) | Wiederkehrende Höhepunkte |
| 6.7 | **Freischaltbare Themes/Farbpaletten** (z. B. Nachtmodus „Laternenhof“, „Unterwasser“) | Kosmetische Belohnung ohne Pay-to-win |
| 6.8 | **Freischaltbare Win-Animationsvarianten** (z. B. andere Lok-Farbe, anderer Fisch) | Kleine, liebevolle Extras |
| 6.9 | **„Ohne-Tipp“-Siegel** am gelösten Rätsel | Stolz auf saubere Lösungen |
| 6.10 | **Persönliche Ziele** selbst setzen („jeden Tag mind. Mittel“) | Selbstbestimmte Motivation |
| 6.11 | **Rätsel-Pass / Stempelkarte** für alle 12 Spiele pro Woche | Animiert, alle Spiele kennenzulernen |

---

## 7. Nutzer: Soziales, Community & Wettbewerb

| # | Feature | Nutzen |
| --- | --- | --- |
| 7.1 | **Tagesranglisten** je Spiel & Stufe (Zeit, ohne Tipp) | Klassischer Wettbewerb |
| 7.2 | **Freundeslisten** mit Einladungslink | Wettbewerb im kleinen, vertrauten Kreis |
| 7.3 | **Private Gruppen / Ligen** (Familie, Büro, Schulklasse, Verein) | Starker Bindungseffekt, „Wer war heute am schnellsten?“ |
| 7.4 | **Freundes-Feed** („Anna hat heute Schlangenring Knifflig in 04:12 gelöst“) | Soziale Motivation |
| 7.5 | **Duell-Modus** – dasselbe Rätsel gleichzeitig gegen eine Person lösen | Echtzeit-Spannung |
| 7.6 | **Asynchrone Herausforderung** („Schlag meine Zeit!“-Link) | Funktioniert ohne Gleichzeitigkeit |
| 7.7 | **Kooperativer Modus** – zu zweit an einem Brett rätseln | Gemeinsames Erlebnis, ideal für Paare/Familien |
| 7.8 | **Reaktionen / Glückwünsche** (Emoji statt Freitext) | Positiv, ohne Moderationsaufwand |
| 7.9 | **Erweiterte Teilen-Karten** mit Profil-Avatar und Serie | Stärkere Verbreitung über bestehende `share.js` hinaus |
| 7.10 | **Rätsel-Diskussion nach dem Lösen** (Spoiler-geschützt) | Austausch über Lösungswege; **Achtung:** Moderationspflicht |
| 7.11 | **Ghost-Replay** – den Lösungsweg einer anderen Person Schritt für Schritt ansehen | Lernen von Besseren |
| 7.12 | **Hall of Fame** – längste Serien, meiste Lösungen ohne Tipp | Langfristige Anerkennung |

> [!WARNING]
> Ranglisten ziehen Schummler an (Lösung per Skript, manipulierte Zeiten). Serverseitige Plausibilitätsprüfungen (siehe 13.6) sind dann Pflicht. Freitext-Features (Kommentare, Gruppennamen) erzeugen Moderations- und Haftungsaufwand (siehe Änderungsauslöser Nr. 6 in der Legal-Baseline).

---

## 8. Nutzer: Personalisierung & Komfort

| # | Feature | Nutzen |
| --- | --- | --- |
| 8.1 | **Startseite nach Lieblingsspielen sortieren / Spiele ausblenden** | Schneller Zugriff auf das, was man spielt |
| 8.2 | **Standard-Schwierigkeit pro Spiel** merken | Weniger Klicks |
| 8.3 | **Tipp-Stufen wählen** (nur Hinweis auf Bereich → konkreter Schritt) | Passendes Hilfeniveau |
| 8.4 | **Eingabe-Präferenzen** (Tippen vs. Ziehen, Doppeltipp für ×, Linkshänder-Layout) | Ergonomie |
| 8.5 | **Animationen & Sound** individuell steuern (zusätzlich zu `prefers-reduced-motion`) | Kontrolle über Reize |
| 8.6 | **Hell/Dunkel/Automatisch** und Kontraststufen | Komfort zu jeder Tageszeit |
| 8.7 | **Timer ausblenden / Zen-Modus** | Entspanntes Rätseln ohne Zeitdruck |
| 8.8 | **Lesezeichen & Favoriten im Archiv** („dieses Rätsel war toll“) | Persönliche Sammlung |
| 8.9 | **Eigene Rätsel-Playlists** („Alle Knifflig-Aquarien vom Dezember“) | Gezieltes Training |
| 8.10 | **Zeitzone/Tageswechsel einstellen** | Fair für Reisende und Nachteulen |
| 8.11 | **Sprache** (falls künftig mehrsprachig) | Internationalisierung vorbereitet |

---

## 9. Nutzer: Lernen & Deduktionsschule

| # | Feature | Nutzen |
| --- | --- | --- |
| 9.1 | **Lernfortschritt in der Deduktionsschule** (welche Techniken angesehen/geübt) | Strukturiertes Lernen statt loser Hilfe-Dialog |
| 9.2 | **Technik-Übungen** – Mini-Rätsel, die genau eine Regel trainieren (Grundregel → Fortgeschritten → Profi) | Nutzt vorhandene `lexicon.js`-Struktur |
| 9.3 | **Personalisierte Technik-Empfehlungen** aus der Tipp-Historie („Du brauchst oft Tipps zu Paritätsregeln“) | Zielgerichtet besser werden |
| 9.4 | **„Technik gemeistert“-Abzeichen** | Verknüpft Lernen und Gamification |
| 9.5 | **Schwierigkeits-Empfehlung** („Du bist bereit für Knifflig“) | Sanfter Aufstieg |
| 9.6 | **Lösungsweg-Rückblick** nach dem Lösen: welche Regeln hast du (unbewusst) angewandt? | Reflexion, macht Deduktion sichtbar |
| 9.7 | **Persönliches Tipp-Tagebuch** – alle erhaltenen Tipps zum Nachlesen | Wiederholung |
| 9.8 | **Tutorial-Fortschritt** für neue Spiele merken | Neulinge nicht doppelt belehren |

---

## 10. Nutzer: Benachrichtigungen & Erinnerungen

| # | Feature | Nutzen |
| --- | --- | --- |
| 10.1 | **Serien-Erinnerung** („Deine 42-Tage-Serie endet in 3 Stunden“) per Web-Push | Rettet Serien, starker Retention-Hebel |
| 10.2 | **Tägliche Erinnerung zur Wunschzeit** | Ritual etablieren |
| 10.3 | **Neues-Spiel-Ankündigung** (z. B. wenn ein 13. Spiel erscheint) | Reichweite für neue Inhalte |
| 10.4 | **Wöchentliche Zusammenfassung** per E-Mail (opt-in) | Erinnerung an Fortschritt |
| 10.5 | **Freundes-Benachrichtigungen** („Max hat deine Zeit geschlagen!“) | Sozialer Anreiz |
| 10.6 | **Feingranulare Opt-ins** pro Kanal und Thema, Ruhezeiten | Respektvoll, rechtssicher |

> [!NOTE]
> E-Mail-Newsletter/Zusammenfassungen sind werbliche Kommunikation im Sinne des UWG/DSGVO: nur mit Double-Opt-in und jederzeitiger Abmeldung.

---

## 11. Nutzer: Barrierefreiheit & Inklusion

| # | Feature | Nutzen |
| --- | --- | --- |
| 11.1 | **Gespeichertes Barrierefreiheits-Profil** (Kontrast, Farbsehschwäche-Paletten, Schriftgröße) | Einmal einstellen, überall gültig |
| 11.2 | **Screenreader-optimierte Spielmodi** dauerhaft aktivieren | Bessere Zugänglichkeit |
| 11.3 | **Erweiterte Zeit / keine Zeitwertung** in Ranglisten markieren | Faire Teilnahme ohne Druck |
| 11.4 | **Kinder-/Einsteigerprofil** mit vereinfachten Texten | Breitere Zielgruppe |
| 11.5 | **Bewegungsreduktion unabhängig von OS-Einstellung** | Ergänzt `prefers-reduced-motion` |

---

## 12. Nutzer: Kreative Inhalte & Mitmachen

| # | Feature | Nutzen |
| --- | --- | --- |
| 12.1 | **Rätsel bewerten** (Spaß, empfundene Schwierigkeit 1–5) | Wertvolles Feedback für den Generator |
| 12.2 | **Fehler melden** direkt aus dem Spiel (mit automatischem Kontext: Spiel, Datum, Stufe, Brettzustand) | Schnelle Bugfixes |
| 12.3 | **Eigene Rätsel bauen** im Editor, Prüfung durch den deduktiven Solver (`deduce()`) | Community-Inhalte, die garantiert logisch lösbar sind |
| 12.4 | **Rätsel teilen per Link** an Freunde | Nutzergenerierte Reichweite |
| 12.5 | **Abstimmung über das nächste neue Spiel** | Community fühlt sich gehört |
| 12.6 | **Beta-Tester-Programm** für neue Spiele | Frühes Feedback vor dem Launch |
| 12.7 | **Wunschbox für Features** mit Voting | Priorisierung durch Nutzer |

> [!CAUTION]
> Nutzergenerierte Rätsel und Freitexte machen die Seite zum Plattformbetreiber (Moderation, Melde- und Abhilfeverfahren nach DSA). Nur mit klarem Moderationskonzept umsetzen.

---

## 13. Admin: Überblick, Steuerung & Betrieb

### 13.1 Dashboard & Kennzahlen

| Feature | Nutzen |
| --- | --- |
| **Live-Übersicht**: aktive Spielende heute, gelöste Rätsel heute, neue Konten | Puls der Seite auf einen Blick |
| **Beliebtheit je Spiel & Stufe** (Starts, Lösungen, Abbrüche) | Welche Spiele tragen die Seite? |
| **Lösungsquote & Abbruchrate** je Rätsel | Zu schwere/kaputte Rätsel sofort erkennen |
| **Median-Lösungszeit** je Spiel/Stufe im Zeitverlauf | Schwierigkeitskalibrierung mit echten Daten |
| **Tipp-Nutzung** je Spiel und je Deduktionsregel | Zeigt, welche Regeln Menschen schwerfallen |
| **Retention-Kohorten** (Tag 1/7/30) | Wirkt ein neues Feature auf die Bindung? |
| **Serienverteilung** (wie viele haben 7+/30+/100+ Tage) | Kernpublikum verstehen |
| **Geräte-/Browser-Verteilung** (aggregiert) | Testprioritäten für Playwright & Mobile |
| **Archiv-Nutzung** – welche Tage werden nachgespielt | Wert des Archivs belegen |

### 13.2 Rätsel- & Inhaltsverwaltung

| Feature | Nutzen |
| --- | --- |
| **Rätselkalender-Ansicht** aller generierten Tage aus `daily-puzzles.json` mit Vorschau | Kontrolle vor Veröffentlichung |
| **Vorschau kommender Rätsel** (inkl. Regel-Telemetrie aus `build/generate-puzzles.js`) | Qualitätssicherung |
| **Rätsel austauschen/sperren** bei gemeldetem Fehler (Hotfix ohne neuen Deploy) | Schnelle Reaktion |
| **Manueller Trigger der Wochengenerierung** und Status der GitHub-Action | Betrieb aus einer Oberfläche |
| **Schwierigkeits-Feedback vs. Solver-Metriken** gegenüberstellen | Clue-Ratio-Bänder datenbasiert nachjustieren |
| **Feature-Flags** (neues Spiel nur für Beta-Tester, schrittweise freischalten) | Risikoarme Launches |
| **Ankündigungs-Banner** pflegen (Wartung, neues Spiel, Event) | Kommunikation ohne Code-Änderung |
| **Saison-Events planen** (Start/Ende, Belohnungen) | Redaktionskalender |
| **Lexikon-/Hilfetexte redigieren** | Inhalte ohne Deploy verbessern |

### 13.3 Nutzerverwaltung & Support

| Feature | Nutzen |
| --- | --- |
| **Nutzersuche** (Pseudonym/ID) mit Kontoübersicht | Support-Anfragen beantworten |
| **Serie wiederherstellen / korrigieren** (z. B. nach Serverausfall) | Fairness, Kundenzufriedenheit |
| **Konten sperren / löschen**, Sitzungen widerrufen | Missbrauch eindämmen |
| **Bearbeitung von Betroffenenanfragen** (Auskunft, Export, Löschung) mit Fristenanzeige | DSGVO-Pflichten sauber erfüllen |
| **Fehlermeldungen-Inbox** mit Brettzustand & Reproduktionslink | Bugs schneller fixen |
| **Rollen & Rechte** (Admin, Moderator, Beta-Tester, Support – nur lesend) | Mehrere Helfer ohne Vollzugriff |
| **Impersonation („Ansicht als Nutzer“) nur lesend und protokolliert** | Fehler aus Nutzersicht nachvollziehen |

### 13.4 Moderation (falls soziale Features kommen)

| Feature | Nutzen |
| --- | --- |
| **Melde-Queue** für Namen, Gruppen, Kommentare, eigene Rätsel | Pflicht bei nutzergenerierten Inhalten |
| **Wortfilter** für Pseudonyme | Anstößige Namen verhindern |
| **Ranglisten bereinigen** (verdächtige Einträge entfernen) | Fairer Wettbewerb |
| **Moderationsprotokoll** mit Begründungen | Nachvollziehbarkeit (DSA) |

### 13.5 Technik, Betrieb & Monitoring

| Feature | Nutzen |
| --- | --- |
| **Systemstatus** (Healthcheck, Container, Speicher, DB-Größe) | Ergänzt den bestehenden `/healthz` |
| **Fehler-Tracking** im Frontend (aggregiert, ohne Tracking-Dritte) | JS-Fehler auf echten Geräten sehen |
| **Performance-Kennzahlen** (Ladezeit, Time-to-Interactive je Spiel) | Optimierungspotenzial |
| **Backup-Status & Wiederherstellungstest** | Datenverlust vermeiden |
| **Deploy-Historie & Versionsanzeige** | Welcher Stand läuft gerade? |
| **Rate-Limit- & Sicherheitsereignisse** (fehlgeschlagene Logins, Bot-Traffic) | Angriffe früh erkennen |
| **Audit-Log aller Admin-Aktionen** | Sicherheit & Nachvollziehbarkeit |

### 13.6 Anti-Cheat & Integrität

| Feature | Nutzen |
| --- | --- |
| **Serverseitige Lösungsprüfung** (gelöst = stimmt mit Lösung überein) | Keine gefälschten „gelöst“-Meldungen |
| **Plausibilitätsgrenzen für Zeiten** (unmenschlich schnell → markieren) | Saubere Ranglisten |
| **Zug-Protokoll-Stichproben** (Lösung „aus dem Nichts“ vs. echter Lösungsweg) | Skript-Erkennung |
| **Shadow-Ban für Ranglisten** | Schummler stören nicht, ohne Eskalation |

### 13.7 Admin-Zugang selbst

| Feature | Nutzen |
| --- | --- |
| **Getrennter Admin-Login mit Passkey/2FA-Pflicht** | Höchster Schutz für den mächtigsten Zugang |
| **IP-Allowlist oder Zugang nur über VPN/SSH-Tunnel** (via `deploy/nginx.conf`) | Admin-Bereich nicht öffentlich angreifbar |
| **Kurze Sitzungsdauer & Re-Authentifizierung** vor kritischen Aktionen | Schutz bei offenem Laptop |
| **Notfall-Zugang** (Break-Glass-Account offline verwahrt) | Kein Aussperren |

> [!TIP]
> Ein **reiner Admin-Bereich ohne Nutzerkonten** ist der risikoärmste Einstieg: Er kann mit **anonymen, aggregierten** Ereignissen („Rätsel X gelöst, Zeit Y, Tipps Z“ – ohne Nutzerkennung, ohne Cookies) bereits die meisten Fragen aus 13.1 und 13.2 beantworten. Rechtlich trotzdem prüfen (IP-Adressen in Logs!), aber deutlich einfacher als volle Nutzerkonten.

---

## 14. Recht, Datenschutz & Sicherheit – Pflichten, die mitkommen

Ein Login ist nicht nur ein Feature, sondern verändert die **rechtliche Einordnung** der Seite. Bezug: Änderungsauslöser 2, 3, 4 und 6 in [`legal-baseline.md`](legal-baseline.md).

### 14.1 Datenschutz (DSGVO / TDDDG)

- **Datenschutzerklärung** muss vollständig überarbeitet werden: Zwecke, Rechtsgrundlagen (meist Art. 6 Abs. 1 lit. b – Nutzungsvertrag; für Statistiken ggf. lit. f oder Einwilligung), Speicherdauer, Empfänger (Hoster, E-Mail-Versand), Betroffenenrechte.
- **Sitzungs-Cookie / Token im Browser:** Ein technisch notwendiges Login-Cookie ist nach § 25 Abs. 2 TDDDG in der Regel **einwilligungsfrei** – ein Cookie-Banner ist dafür meist nicht nötig, solange **kein** Tracking/Analytics dazukommt. Trotzdem in der Datenschutzerklärung offenlegen.
- **Datenminimierung:** Nur speichern, was ein Feature wirklich braucht; Pseudonyme statt Klarnamen; E-Mail optional (siehe 3.5).
- **Löschkonzept:** Automatisches Löschen inaktiver Konten (z. B. nach 24 Monaten mit Vorwarnung).
- **Auftragsverarbeitung (AVV)** mit Hoster, E-Mail-Dienst, ggf. Datenbank-Anbieter.
- **Verzeichnis von Verarbeitungstätigkeiten** anlegen.
- **Social Login** bedeutet Datenübermittlung an Drittanbieter (ggf. USA) – bewusst entscheiden oder weglassen.
- **Kinder:** Bei Nutzern unter 16 Jahren gilt für einwilligungsbasierte Verarbeitung Art. 8 DSGVO – Zielgruppe klären.

### 14.2 Impressum & Anbieterkennzeichnung

- Nutzerkonten, Community-Funktionen oder gar Bezahl-Features können die Einordnung als „rein privat“ kippen und eine **Impressumspflicht nach § 5 DDG** auslösen. Vor Launch prüfen.

### 14.3 Plattform-Pflichten (bei nutzergenerierten Inhalten)

- **Digital Services Act (DSA):** Melde- und Abhilfeverfahren, Kontaktstelle, Begründung von Moderationsentscheidungen.
- **Nutzungsbedingungen** (Verhaltensregeln, Sperrgründe, Haftung) werden nötig.

### 14.4 Sicherheit (Pflicht, nicht Kür)

- Passwörter nur mit **Argon2id/bcrypt** (oder gleich passwortlos).
- **HTTPS überall**, `HttpOnly`-, `Secure`-, `SameSite`-Cookies, CSRF-Schutz.
- **Rate-Limiting** für Login & Registrierung, Schutz vor Credential Stuffing; das bereits vorhandene **ALTCHA** (Proof-of-Work, ohne Drittanbieter) kann Registrierung vor Bots schützen.
- **Helmet/CSP** sind bereits im Server aktiv – beim Ausbau beibehalten und verschärfen.
- **Verschlüsselte Backups**, Zugriff nur für Admin.
- **Meldepflicht bei Datenpannen** (Art. 33 DSGVO, 72 Stunden) – Prozess vorher festlegen.
- Regelmäßige **Abhängigkeits-Updates** (`npm audit`, Dependabot).

---

## 15. Technik & Architektur

Passend zum aktuellen Stack (Express 5, Vite, Docker Compose, Nginx, kein Framework im Frontend):

| Baustein | Option A (schlank, selbst gehostet) | Option B (Managed) |
| --- | --- | --- |
| **Datenbank** | SQLite (Datei im Docker-Volume, `better-sqlite3`) – reicht für Tausende Nutzer | Postgres beim Hoster / Supabase / Firebase |
| **Auth** | Eigene Magic-Link- + Passkey-Implementierung (`@simplewebauthn/server`) mit Session-Cookie | Auth-Dienst (Supabase Auth, Firebase Auth, Auth0) |
| **E-Mail** | Vorhandenes `nodemailer` mit SMTP des Hosters | Transaktionsmail-Dienst |
| **Sync** | REST-Endpunkte `/api/me/progress` mit „last-write-wins + solved-wins“ | Realtime-DB |
| **Admin-UI** | Eigene geschützte Route `/admin` im selben Vite-Build, nur hinter Nginx-Allowlist | Getrenntes Admin-Tool |
| **Push** | Web Push (VAPID) ohne Drittanbieter | Push-Dienst |

Architektur-Grundsätze:

- **Lokaler Spielstand bleibt die Wahrheit im Browser**, der Server synchronisiert nur. So bleibt Spielen ohne Konto und offline unverändert.
- **Rätsellogik bleibt clientseitig & deterministisch**; serverseitig wird nur die Lösung zur Prüfung (13.6) genutzt – der Server kann dieselben Module aus `src/shared` importieren.
- **Versionierte API** und **Migrationen** von Anfang an.
- **Tests:** Neue API-Routen mit `supertest` (bereits vorhanden), Login-Flows in Playwright (`tests/e2e`). Gemäß `AGENTS.md` müssen `npm test` und `npm run test:e2e` vor jedem Commit grün sein.
- **Strikte Trennung** von Nutzer-API und Admin-API (eigene Middleware, eigene Rollenprüfung).

---

## 16. Monetarisierung & Zukunftsoptionen (optional)

Nur zur Vollständigkeit – **jede dieser Optionen ist ein Änderungsauslöser (Nr. 1 und 5) der Legal-Baseline** und macht die Seite geschäftsmäßig.

| Option | Beschreibung |
| --- | --- |
| **Unterstützer-Abo / „Förderkreis“** | Kosmetische Extras (Themes, Avatar-Rahmen) für einen kleinen Betrag |
| **Spendenbutton mit Unterstützer-Abzeichen** | Freiwillige Unterstützung, Abzeichen im Profil |
| **Rätselbücher als PDF** aus dem Archiv | Druckbare Sammlungen |
| **Gruppen-/Schullizenzen** | Ligen für Klassen mit Lehrer-Dashboard |
| **Werbefrei bleibt Kernversprechen** | Bewusst als Alleinstellungsmerkmal kommunizieren |

---

## 17. Kosten, Aufwand & Risiken

### Aufwandsschätzung (grob, für eine Person)

| Paket | Inhalt | Aufwand |
| --- | --- | --- |
| **A – Admin-Dashboard (anonym)** | Aggregierte Events, Dashboard, Rätselvorschau, geschützter Zugang | ca. 1–2 Wochen |
| **B – Nutzerkonto + Sync** | Magic Link/Passkey, Migration aus `localStorage`, Sync, Export/Löschen, Datenschutztexte | ca. 3–5 Wochen |
| **C – Statistiken & Erfolge** | Erweiterte Statistiken, Abzeichen, Jahresrückblick | ca. 2–3 Wochen |
| **D – Soziales** | Freunde, Gruppen, Ranglisten, Anti-Cheat, Moderation | ca. 4–8 Wochen |
| **E – Push & E-Mail** | Web Push, Opt-ins, Double-Opt-in | ca. 1–2 Wochen |

### Laufende Kosten

- Hosting: bei SQLite auf dem bestehenden Server praktisch **keine Mehrkosten**; Managed-Datenbanken ca. 0–25 €/Monat.
- E-Mail-Versand: bei geringem Volumen kostenlos bis wenige €/Monat.
- **Zeit** ist der eigentliche Kostenfaktor: Support, Moderation, Sicherheitsupdates, Betroffenenanfragen.

### Risiken

| Risiko | Gegenmaßnahme |
| --- | --- |
| Datenleck / gehacktes Konto | Passwortlos, 2FA für Admin, Minimaldaten, Backups verschlüsselt |
| Abschreckung durch Login-Zwang | Login strikt optional |
| Schummeln in Ranglisten | Serverseitige Prüfung, Plausibilitätsgrenzen |
| Moderationsaufwand | Keine Freitexte, Emoji-Reaktionen, Wortfilter |
| Rechtliche Neubewertung (Impressum, DSA) | Vorher prüfen, Baseline aktualisieren |
| Komplexität bremst neue Spiele | Phasenweise Umsetzung, klare Modulgrenzen |
| Abkehr vom „datensparsamen“ Image | Transparenz-Seite: „Was wir speichern – und was nicht“ |

---

## 18. Alternativen ohne klassischen Login

Falls der volle Login zu schwer wiegt, decken diese Varianten Teile des Nutzens ab:

| Alternative | Was sie leistet | Grenzen |
| --- | --- | --- |
| **Export/Import-Datei** der Spielstände | Manueller Gerätewechsel, null Serverdaten | Unbequem, kein Auto-Sync |
| **Sync-Code / QR-Code** (Spielstand verschlüsselt, Schlüssel nur beim Nutzer) | Gerätewechsel per Scan; Server sieht nur verschlüsselten Blob (Ende-zu-Ende) | Code verloren = Daten verloren |
| **Anonymes Konto mit Wiederherstellungswörtern** | Kein E-Mail, kein Name, trotzdem Sync | Kein Passwort-Reset möglich |
| **Anonyme, aggregierte Telemetrie** nur für Admin | Admin-Überblick ohne Nutzerkonten | Keine Nutzerfeatures |
| **Admin-Zugang per HTTP-Basic-Auth hinter Nginx + Log-Auswertung** | Minimaler Admin-Überblick in Stunden umsetzbar | Wenig Komfort, nur Serverlogs |

> [!TIP]
> Die Kombination **„anonyme Telemetrie für Admin“ + „Ende-zu-Ende-verschlüsselter Sync-Code für Nutzer“** liefert ca. 70 % des Nutzens bei einem Bruchteil der Datenschutzlast und passt am besten zum bisherigen Geist der Seite.

---

## 19. Priorisierung & Roadmap-Vorschlag

### Nutzen-Aufwand-Matrix

| Feature | Nutzen | Aufwand | Priorität |
| --- | --- | --- | --- |
| Admin: Beliebtheit, Lösungsquote, Median-Zeit | ★★★★★ | ★★ | **Muss** |
| Admin: Rätselvorschau & Hotfix-Sperre | ★★★★ | ★★ | **Muss** |
| Nutzer: Geräteübergreifender Sync & Serien-Sicherung | ★★★★★ | ★★★ | **Muss** |
| Nutzer: Datenexport & Konto löschen | ★★★ (Pflicht) | ★ | **Muss** |
| Nutzer: Erweiterte Statistiken & Jahresrückblick | ★★★★ | ★★ | Soll |
| Nutzer: Erfolge & Serien-Meilensteine | ★★★★ | ★★ | Soll |
| Nutzer: Fehler melden / Rätsel bewerten | ★★★★ | ★ | Soll |
| Nutzer: Serien-Erinnerung (Push) | ★★★★ | ★★ | Soll |
| Nutzer: Private Gruppen & Freundesranglisten | ★★★★ | ★★★★ | Kann |
| Nutzer: Duell-/Koop-Modus | ★★★ | ★★★★★ | Später |
| Nutzer: Eigene Rätsel bauen | ★★★ | ★★★★★ | Später |

### Phasenplan

```mermaid
flowchart LR
    P0["Phase 0: Entscheidung<br/>Baseline & Datenschutz klären"] --> P1["Phase 1: Admin-Dashboard<br/>anonyme Telemetrie"]
    P1 --> P2["Phase 2: Optionales Konto<br/>Sync, Serien-Sicherung, Export"]
    P2 --> P3["Phase 3: Motivation<br/>Statistiken, Erfolge, Rückblick, Push"]
    P3 --> P4["Phase 4: Soziales<br/>Freunde, Gruppen, Ranglisten, Anti-Cheat"]
    P4 --> P5["Phase 5: Community<br/>Editor, Duelle, Events"]
```

1. **Phase 0 – Entscheidung:** Diese Liste durchgehen, Zielbild festlegen, `legal-baseline.md` und Datenschutzerklärung anpassen.
2. **Phase 1 – Admin zuerst:** Sofortiger Erkenntnisgewinn, kein Nutzerkonto nötig, kleinstes Risiko.
3. **Phase 2 – Optionales Konto:** Der größte Nutzerwert (Sync) mit minimalen Daten.
4. **Phase 3 – Motivation:** Baut auf vorhandenen Daten auf, kaum neue Datenschutzfragen.
5. **Phase 4 – Soziales:** Erst wenn genug aktive Nutzer da sind, sonst wirken Ranglisten leer.
6. **Phase 5 – Community:** Nur mit Moderationskonzept.

---

## 20. Offene Entscheidungsfragen

1. Soll die Seite weiterhin als **rein private, datensparsame** Seite gelten – oder ist ein Schritt Richtung „Plattform“ gewollt?
2. **Pflicht-E-Mail oder anonymes Konto?** (Komfort bei Passwort-Reset vs. Datenminimierung)
3. **Selbst gehostet (SQLite) oder Managed-Dienst?**
4. Sollen **Ranglisten öffentlich**, nur unter Freunden oder gar nicht existieren?
5. Wird es **Freitext** (Kommentare, Gruppennamen) geben – und wer moderiert?
6. Ist **Social Login** gewünscht, trotz Datenübermittlung an Dritte?
7. Welche **Zielgruppe** (auch Kinder/Schulklassen)?
8. Soll **jemals** Geld fließen (Spenden, Abo)? Falls ja, früh einplanen.
9. Reicht für den Admin-Überblick **anonyme Telemetrie**, oder braucht es nutzerbezogene Auswertungen?
10. Wie viel **laufende Zeit pro Woche** steht für Support und Betrieb zur Verfügung?

---

*Dieses Dokument ist eine Ideensammlung und keine Rechtsberatung. Vor der Umsetzung datenschutz- oder plattformrelevanter Features die Annahmen in [`legal-baseline.md`](legal-baseline.md) erneut prüfen.*
