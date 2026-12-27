import {
  cellCross,
  cellHighlight,
  cellRect,
  embedSvgInCell,
  lexSvg,
  miniGrid,
  stepArrow,
} from '../../shared/lexicon-diagram.js';
import { HAY_BALE_SVG, sheepClueSvg } from './board.js';

const MEADOW_BG = '#eaf7da';
const MEADOW_GRID = '#b8d89c';
const FENCE_BORDER = '#6b4e2e';

const bale = (ox, oy, cell, c, r) =>
  cellRect(ox, oy, cell, c, r, '#f4e6be') + embedSvgInCell(ox, oy, cell, c, r, HAY_BALE_SVG, 1);

const sheep = (ox, oy, cell, c, r, num) =>
  cellRect(ox, oy, cell, c, r, '#e4f5cf') + embedSvgInCell(ox, oy, cell, c, r, sheepClueSvg(num), 0.5);

export const kuromasuLexicon = {
  intro: 'Beim Schäfchenblick schaut jedes Schäfchen geradeaus in alle vier Richtungen – genau so weit wie seine Zahl angibt. Heuballen begrenzen die Sicht, dürfen sich aber nie berühren und die Wiese nie zerschneiden.',
  techniques: [
    {
      id: 'bale-no-adjacent',
      title: 'Abstand zwischen Heuballen',
      level: 'Grundregel',
      summary: 'Zwei Heuballen dürfen niemals waagerecht oder senkrecht direkt nebeneinander liegen. Sobald ein Heuballen feststeht, sind alle vier Nachbarfelder sicher freie Wiese (×).',
      tip: 'Markiere nach jedem gesetzten Heuballen sofort seine vier Nachbarn als freie Wiese.',
      diagram: lexSvg(
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 12, oy: 17, fill: MEADOW_BG, stroke: MEADOW_GRID, border: FENCE_BORDER })
        + bale(12, 17, 26, 1, 1)
        + stepArrow(110, 56)
        + miniGrid({ cols: 3, rows: 3, cell: 26, ox: 130, oy: 17, fill: MEADOW_BG, stroke: MEADOW_GRID, border: FENCE_BORDER })
        + bale(130, 17, 26, 1, 1)
        + cellHighlight(130, 17, 26, 1, 0, '#2d8a4e', 'rgba(130, 224, 150, 0.25)')
        + cellCross(130, 17, 26, 1, 0, '#2d8a4e', 4.5)
        + cellHighlight(130, 17, 26, 0, 1, '#2d8a4e', 'rgba(130, 224, 150, 0.25)')
        + cellCross(130, 17, 26, 0, 1, '#2d8a4e', 4.5)
        + cellHighlight(130, 17, 26, 2, 1, '#2d8a4e', 'rgba(130, 224, 150, 0.25)')
        + cellCross(130, 17, 26, 2, 1, '#2d8a4e', 4.5)
        + cellHighlight(130, 17, 26, 1, 2, '#2d8a4e', 'rgba(130, 224, 150, 0.25)')
        + cellCross(130, 17, 26, 1, 2, '#2d8a4e', 4.5),
      ),
    },
    {
      id: 'sight-complete',
      title: 'Sichtweite erreicht – Stopp setzen',
      level: 'Grundregel',
      summary: 'Zähle das Feld des Schäfchens selbst immer mit! Sieht ein Schäfchen bereits genau so viele sichere Wiesenfelder wie seine Zahl, muss am Ende jeder offenen Richtung direkt ein Heuballen liegen.',
      tip: 'Stimmt die sichtbare Wiesenzahl schon exakt, schließen Heuballen alle offenen Blickrichtungen ab.',
      diagram: lexSvg(
        miniGrid({ cols: 4, rows: 2, cell: 22, ox: 8, oy: 34, fill: MEADOW_BG, stroke: MEADOW_GRID, border: FENCE_BORDER })
        + sheep(8, 34, 22, 0, 0, 3)
        + cellCross(8, 34, 22, 1, 0, '#2d8a4e', 4)
        + cellCross(8, 34, 22, 0, 1, '#2d8a4e', 4)
        + stepArrow(110, 56)
        + miniGrid({ cols: 4, rows: 2, cell: 22, ox: 124, oy: 34, fill: MEADOW_BG, stroke: MEADOW_GRID, border: FENCE_BORDER })
        + sheep(124, 34, 22, 0, 0, 3)
        + cellCross(124, 34, 22, 1, 0, '#2d8a4e', 4)
        + cellCross(124, 34, 22, 0, 1, '#2d8a4e', 4)
        + cellHighlight(124, 34, 22, 2, 0, '#d98212', 'rgba(255, 222, 130, 0.35)')
        + bale(124, 34, 22, 2, 0),
      ),
    },
    {
      id: 'sight-overflow',
      title: 'Sicht-Überlauf verhindern',
      level: 'Fortgeschritten',
      summary: 'Liegt hinter einem offenen Feld bereits ein weiteres Schäfchen oder sichere Wiese, würde ein offenes Feld dazwischen beide Strecken verbinden. Überschreitet die Summe die Zahl, muss genau dazwischen ein Heuballen liegen.',
      tip: 'Prüfe, ob ein einzelnes Wiesenfeld zwei Schäfchen zu einer zu langen Sichtlinie verbinden würde.',
      diagram: lexSvg(
        miniGrid({ cols: 4, rows: 2, cell: 22, ox: 8, oy: 34, fill: MEADOW_BG, stroke: MEADOW_GRID, border: FENCE_BORDER })
        + sheep(8, 34, 22, 0, 0, 2)
        + sheep(8, 34, 22, 2, 0, 3)
        + cellCross(8, 34, 22, 0, 1, '#2d8a4e', 4)
        + stepArrow(110, 56)
        + miniGrid({ cols: 4, rows: 2, cell: 22, ox: 124, oy: 34, fill: MEADOW_BG, stroke: MEADOW_GRID, border: FENCE_BORDER })
        + sheep(124, 34, 22, 0, 0, 2)
        + sheep(124, 34, 22, 2, 0, 3)
        + cellCross(124, 34, 22, 0, 1, '#2d8a4e', 4)
        + cellHighlight(124, 34, 22, 1, 0, '#d98212', 'rgba(255, 222, 130, 0.35)')
        + bale(124, 34, 22, 1, 0),
      ),
    },
    {
      id: 'connected-meadow',
      title: 'Wiese zusammenhalten',
      level: 'Profi',
      summary: 'Alle freien Wiesenfelder müssen eine einzige zusammenhängende Weide bilden, damit jedes Schäfchen zu jedem anderen laufen kann. Würde ein Heuballen die letzte Brücke abschneiden, muss das Feld Wiese bleiben.',
      tip: 'Suche nach engen Durchgängen zwischen Heuballen – der letzte Durchgang ist immer freie Wiese.',
      diagram: lexSvg(
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 12, oy: 17, fill: MEADOW_BG, stroke: MEADOW_GRID, border: FENCE_BORDER })
        + sheep(12, 17, 26, 0, 0, 4)
        + bale(12, 17, 26, 1, 0)
        + bale(12, 17, 26, 2, 1)
        + sheep(12, 17, 26, 2, 2, 3)
        + stepArrow(110, 56)
        + miniGrid({ cols: 3, rows: 3, cell: 26, ox: 130, oy: 17, fill: MEADOW_BG, stroke: MEADOW_GRID, border: FENCE_BORDER })
        + sheep(130, 17, 26, 0, 0, 4)
        + bale(130, 17, 26, 1, 0)
        + bale(130, 17, 26, 2, 1)
        + sheep(130, 17, 26, 2, 2, 3)
        + cellHighlight(130, 17, 26, 1, 1, '#2d8a4e', 'rgba(130, 224, 150, 0.25)')
        + cellCross(130, 17, 26, 1, 1, '#2d8a4e', 4.5),
      ),
    },
  ],
};
