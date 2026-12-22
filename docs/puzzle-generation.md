# Rätselgenerierung

Dieses Dokument beschreibt die Regeln und den Ablauf, nach denen
Flussschleifen und Gleiswechsel erzeugt und für den täglichen Katalog
ausgewählt werden. Die Erzeugung ist deterministisch: Ein Seed und die Stufe
bestimmen immer dasselbe Lösungsbild und dieselben Hinweise.

## Gemeinsame Auswahl und Prüfung

`build/generate-puzzles.js` erzeugt pro Spiel, Stufe und Datum Kandidaten mit
bis zu 100 aufeinanderfolgenden Seeds:

```text
seed = imul(index + 366 * attempt + 1, 2654435761) >>> 0
```

Ein Kandidat muss zuerst sein stufenspezifisches Hinweisbudget einhalten.
Anschließend wird er in allen vier gespiegelten Ausrichtungen mit den
sichtbaren Hinweisen erneut gelöst. `deduce()` muss dabei ohne Widerspruch
jede Zelle festlegen; das Ergebnis muss exakt der gespeicherten Lösung
entsprechen. Es wird weder geraten noch `deduceExact()` verwendet. Die
Regelzähler dieser vier Prüfungen werden für die Generierungsstatistik
aufsummiert. Wenn innerhalb der 100 Seeds kein Kandidat passt, bricht der
Generator mit einem Fehler ab.

| Stufe | Gleis-Hinweise inkl. Enden | Direkt erkennbare Flusskanten |
| --- | ---: | ---: |
| Leicht | 20–26 % der Gleisroute | 50–70 % |
| Mittel | 10–20 % der Gleisroute | 30–50 % |
| Knifflig | 5–24 % der Gleisroute | 15–45 % |

Die Flussquote zählt Kanten an Feldern mit genau zwei offenen Seiten. Die
Gleisquote zählt vorgegebene Gleisfelder einschließlich der beiden Enden.
Beide Quoten werden aus dem vollständigen Kandidaten berechnet, bevor die
vier Ausrichtungen geprüft werden.

## Gleiswechsel

1. `trackLayout()` verwendet den deterministischen 2×2-Zyklusbaukasten des
   Flussspiels: getrennte Schleifen werden durch den Austausch von je zwei
   Kanten zu einem Zyklus verbunden.
2. Lokale Abkürzungen entfernen danach jeweils zwei benachbarte Felder und
   erhalten den geschlossenen Zyklus.
3. Der Weg wird so weit gekürzt, bis er ungefähr 75 % des Bretts belegt und
   keine Zeile oder Spalte vollständig belegt ist. Keine Zeile oder Spalte
   darf leer sein. Es werden nur Kürzungen akzeptiert, die diese Bedingungen
   erhalten.
4. Ein Zyklusabschnitt wird an einer Kante zwischen zwei Randfeldern geöffnet.
   Damit liegen beide Enden am Brettrand. Unter den möglichen Schnitten wird
   der gewählt, dessen horizontale und vertikale Kantenanteile am nächsten
   beieinanderliegen. Die fertige Route muss mindestens 60 % des Bretts
   belegen; jede Zeile und Spalte muss mindestens ein und höchstens ein Feld
   weniger als ihre volle Länge enthalten.
5. `trackCandidate()` setzt die beiden Enden und zunächst ein weiteres
   Lösungsfeld als Hinweise. Reicht das nicht, ergänzt der Generator
   Lösungsfelder, bis `deduce()` das ganze Brett eindeutig bis zur
   gespeicherten Route festlegt. Danach versucht er, zusätzliche Hinweise
   wieder zu entfernen. Die Hinweiszahl darf dabei nicht unter das
   stufenspezifische Mindestbudget sinken.

Der horizontale Kantenanteil wird zusätzlich als Formmerkmal geprüft:
zulässig sind 35–65 %. Das verhindert, dass die frühere zeilenweise
Schlangenroute fast ausschließlich horizontale Strecken erzeugt.

## Flussschleife

1. `riverLayout()` beginnt mit getrennten 2×2-Schleifen. Es verbindet jeweils
   zwei noch getrennte Schleifen, indem zwei Kanten entfernt und zwei andere
   hinzugefügt werden. So bleibt eine einzige geschlossene Route erhalten.
2. Pro Seed werden 16 verbundene Routen verglichen. Vorrang hat ein möglichst
   ausgeglichener Anteil horizontaler und vertikaler Kanten; bei gleicher
   Balance zählen mehr Richtungswechsel, kürzere gerade Abschnitte und
   weniger Abschnitte der Länge drei. Die Balance wird damit nicht mehr
   zugunsten möglichst vieler Kurven übergangen.
3. Eine lokale Abkürzung lässt zwei benachbarte Inseln außerhalb der Route
   entstehen. Das Raster aus möglichen Kanten wird aus den danach freien
   Feldern aufgebaut.
4. `riverCandidate()` sperrt zunächst offene Kanten außerhalb der Lösung,
   bis der rein deduktive Solver jede Kante bestimmen kann. Anschließend
   entfernt er überflüssige Sperren, solange das Rätsel vollständig
   deduktiv lösbar bleibt. Die Quote der direkt erkennbaren Kanten wird
   bewertet und vom gemeinsamen Auswahlprozess auf das Stufenbudget
   beschränkt.

Der horizontale Anteil der Flussroute muss ebenfalls 35–65 % betragen. Die
Orientierungsbalance wird bereits beim Vergleich der 16 Schleifen bevorzugt;
die drei weiteren Formmerkmale sind nachgeordnete Kriterien.

## Archiv

`npm run puzzles:week` (bzw. `npm run puzzles`) erzeugt die Rätsel für heute und
die folgenden sechs Tage und ergänzt `src/js/daily-puzzles.json`; vorhandene
Datumszeilen bleiben erhalten. GitHub Actions führt die wöchentliche
Generierung aus. Wenn für einen Tag noch kein Rätsel vorhanden ist, zeigt die
Oberfläche einen Hinweis mit Link zum Archiv. Layoutänderungen erfordern die
Regenerierung betroffener Tagesrätsel, da die sichtbaren Hinweispositionen zur
jeweiligen Routenform gehören. Wenn sich dadurch bereits verfügbare Tagesrätsel
ändern, muss zusätzlich die Spielstandversion in `src/js/games.js` erhöht werden.
