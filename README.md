# Giemsa

Die Startseite bietet Flussschleife und Gleiswechsel mit einem wöchentlich
erweiterten Archiv aller seit dem Neustart generierten Rätseltage. Der lokale
Kalendertag bestimmt die Rätsel. Im Spiel wählt man zwischen Leicht (6 × 8), Mittel (8 × 10) und
Knifflig (12 × 14), jeweils Spalten × Zeilen. Eine gelöste Stufe zählt für
die Tagesserie. Eingaben, Markierungen und Spielzeit werden pro Spiel, Datum und Stufe im
Browser gespeichert. Tipps erklären einen Schritt, ohne ihn auszuführen.
Mit `npm ci` installieren, mit `npm run dev` starten. `npm test` prüft die
Spiellogik und den Server, `npm run test:e2e` die Browserinteraktionen.
`npm run build` baut die Spieleseite und die Datenschutzseite für `npm start`.

## Rätselauswahl

`npm run puzzles:week` (bzw. `npm run puzzles`) erzeugt deterministisch Rätsel
für heute und die folgenden sechs Tage und ergänzt `src/js/daily-puzzles.json`,
ohne ältere Einträge zu entfernen. GitHub Actions führt diesen Schritt sonntags
um 00:17 UTC aus, prüft und baut die Seite und veröffentlicht den neuen Stand.
Der Workflow kann für den initialen Start mit `generate_puzzles` manuell
gestartet werden. Wenn für einen Tag noch kein Spiel generiert wurde, zeigt die
Seite einen entsprechenden Hinweis mit Link zum Archiv.
Bei Änderungen an den Layout-Generatoren die Tagesrätsel neu erzeugen und bei
geänderten Tagesrätseln die Spielstandsversion anpassen. Die neue
Spielstandsversion ignoriert frühere lokale Spielstände und Serien; bestehende
Rätsel im Archiv werden nicht gelöscht.
Flussrouten bevorzugen ausgeglichene horizontale und vertikale Strecken sowie
viele Richtungswechsel statt langer Geraden.

| Stufe | Vorgegebene Gleise inkl. Enden | Direkt erkennbare Flusskanten |
| --- | --- | --- |
| Leicht | 20–26 % | 50–70 % |
| Mittel | 10–20 % | 30–50 % |
| Knifflig | 5–24 % | 15–45 % |

Die Bewertung gilt für alle vier Ausrichtungen bei fester Prüfreihenfolge
und ist keine Schätzung der Spielzeit. Direkt erkennbar sind Kanten an
Feldern mit nur zwei offenen Seiten. Ein Rätsel wird nur aufgenommen, wenn
der rein deduktive Solver es vollständig löst.
Details zu Layoutregeln, Hinweisbudgets und Prüfablauf stehen in
[`docs/puzzle-generation.md`](docs/puzzle-generation.md).