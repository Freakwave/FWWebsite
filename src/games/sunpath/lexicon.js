import {
  cellHighlight,
  cellPath,
  clueBadge,
  embedSvgInCell,
  lexSvg,
  miniGrid,
  stepArrow,
} from '../../shared/lexicon-diagram.js';
import { sunpathCloudSvg, sunpathObjectSvg } from './board.js';

const SUNFLOWER = sunpathObjectSvg('S');
const CRYSTAL = sunpathObjectSvg('K');
const TREE = sunpathObjectSvg('T');
const CLOUD = sunpathCloudSvg('/');

const spSun = (ox, oy, cell, c, r) => embedSvgInCell(ox, oy, cell, c, r, SUNFLOWER, 1.5);
const spCry = (ox, oy, cell, c, r) => embedSvgInCell(ox, oy, cell, c, r, CRYSTAL, 1.5);
const spTree = (ox, oy, cell, c, r) => embedSvgInCell(ox, oy, cell, c, r, TREE, 1.5);
const spCloud = (ox, oy, cell, c, r) => embedSvgInCell(ox, oy, cell, c, r, CLOUD, 1);

export const sunpathLexicon = {
  intro: 'In Sonnenpfad füllst du alle freien Felder mit Sonnenblumen, Kristallen und Bäumen. Randzahlen geben an, wie viele Objekte ein Lichtstrahl auf seinem Weg zählt – Regenwolken lenken Sonnenlicht um 90° ab und verwandeln es in Regenbogenlicht.',
  techniques: [
    {
      id: 'ray-bounds',
      title: 'Strahl-Grenzen (0 & Voll)',
      level: 'Grundregel',
      summary: 'Zeigt ein Randstrahl 0, enthält der gesamte Pfad keines der gesuchten Objekte (Sonnenblumen im Sonnenlicht bzw. Kristalle im Regenbogenlicht). Entspricht die Zahl exakt der Anzahl freier Felder im Strahl, sind alle diese Felder sicher bestimmt.',
      tip: 'Klicke oder halte eine Randzahl, um ihren kompletten Strahlenpfad samt Wolken-Ablenkung hervorzuheben.',
      diagram: lexSvg([
        clueBadge(16, 44, '3', { bg: '#ffe79e', color: '#8f5400' }),
        miniGrid({ cols: 3, rows: 2, cell: 24, ox: 30, oy: 32, fill: '#fffcf2' }),
        cellPath(30, 32, 24, [[0, 0], [2, 0]], '#f5b32e', 3.5, '4 3'),
        stepArrow(116, 56),
        clueBadge(136, 44, '3', { bg: '#ffe79e', color: '#8f5400' }),
        miniGrid({ cols: 3, rows: 2, cell: 24, ox: 150, oy: 32, fill: '#fffcf2' }),
        spSun(150, 32, 24, 0, 0),
        spSun(150, 32, 24, 1, 0),
        spSun(150, 32, 24, 2, 0),
      ].join(''), 234, 112),
    },
    {
      id: 'cloud-refraction',
      title: 'Wolken-Ablenkung & Regenbogenlicht',
      level: 'Grundregel',
      summary: 'Vor der ersten Regenwolke zählt der Strahl nur Sonnenblumen. Nach einer Regenwolke wird er zum Regenbogenstrahl und zählt nur noch Kristalle. Bei Zahl 3 auf 3 Feldern stehen Sonnenblume und beide Kristalle sofort fest.',
      tip: 'Ein Strahl, der direkt eine Wolke trifft, kann davor keine Sonnenblumen zählen – seine Zahl gilt komplett den Kristallen dahinter!',
      diagram: lexSvg([
        clueBadge(14, 34, '3', { bg: '#ffe79e', color: '#8f5400' }),
        miniGrid({ cols: 3, rows: 3, cell: 24, ox: 28, oy: 22, fill: '#fffcf2' }),
        cellPath(28, 22, 24, [[0, 0], [1, 0]], '#f5b32e', 3.5),
        cellPath(28, 22, 24, [[1, 0], [1, 2]], '#7c4dff', 3.5),
        spCloud(28, 22, 24, 1, 0),
        stepArrow(114, 56),
        clueBadge(132, 34, '3', { bg: '#ffe79e', color: '#8f5400' }),
        miniGrid({ cols: 3, rows: 3, cell: 24, ox: 146, oy: 22, fill: '#fffcf2' }),
        spCloud(146, 22, 24, 1, 0),
        spSun(146, 22, 24, 0, 0),
        spCry(146, 22, 24, 1, 1),
        spCry(146, 22, 24, 1, 2),
      ].join(''), 232, 112),
    },
    {
      id: 'reverse-ray-pair',
      title: 'Gegenstrahl-Vergleich',
      level: 'Fortgeschritten',
      summary: 'Ein Strahl von der Gegenseite beleuchtet einen geknickten Pfad mit vertauschtem Licht (Sonne ↔ Regenbogen). Zeigen beide Enden 0, können dort weder Sonnenblumen noch Kristalle stehen – es bleiben nur Bäume!',
      tip: 'Vergleiche immer Start- und Endzahl eines Strahls: Zusammen verraten sie sofort, wie viele Bäume dazwischen stehen.',
      diagram: lexSvg([
        clueBadge(14, 34, '0', { bg: '#ffe79e', color: '#8f5400' }),
        miniGrid({ cols: 3, rows: 3, cell: 24, ox: 28, oy: 22, fill: '#fffcf2' }),
        clueBadge(64, 102, '0', { bg: '#ede4ff', color: '#5b34c7' }),
        spCloud(28, 22, 24, 1, 0),
        cellHighlight(28, 22, 24, 0, 0),
        cellHighlight(28, 22, 24, 1, 1),
        cellHighlight(28, 22, 24, 1, 2),
        stepArrow(114, 56),
        clueBadge(132, 34, '0', { bg: '#ffe79e', color: '#8f5400' }),
        miniGrid({ cols: 3, rows: 3, cell: 24, ox: 146, oy: 22, fill: '#fffcf2' }),
        clueBadge(182, 102, '0', { bg: '#ede4ff', color: '#5b34c7' }),
        spCloud(146, 22, 24, 1, 0),
        spTree(146, 22, 24, 0, 0),
        spTree(146, 22, 24, 1, 1),
        spTree(146, 22, 24, 1, 2),
      ].join(''), 232, 116),
    },
    {
      id: 'inventory-bounds',
      title: 'Gesamtvorrat im Blick behalten',
      level: 'Profi',
      summary: 'Die Anzeige über dem Brett zeigt genau, wie viele Sonnenblumen, Kristalle und Bäume insgesamt auf dem Feld stehen. Sind Sonnenblumen und Bäume auf 0, müssen alle übrigen Felder Kristalle sein.',
      tip: 'Verbinde den Restvorrat mit den offenen Randzahlen – so findest du oft die letzten Kristalle oder Bäume ohne Raten.',
      diagram: lexSvg([
        clueBadge(27, 16, '0', { bg: '#ffe79e', color: '#8f5400', box: 18 }),
        clueBadge(53, 16, '3', { bg: '#ede4ff', color: '#5b34c7', box: 18 }),
        clueBadge(79, 16, '0', { bg: '#dff2e4', color: '#2d7a4f', box: 18 }),
        miniGrid({ cols: 3, rows: 2, cell: 26, ox: 14, oy: 34, fill: '#fffcf2' }),
        spSun(14, 34, 26, 0, 0),
        spSun(14, 34, 26, 1, 0),
        spTree(14, 34, 26, 0, 1),
        cellHighlight(14, 34, 26, 2, 0),
        cellHighlight(14, 34, 26, 1, 1),
        cellHighlight(14, 34, 26, 2, 1),
        stepArrow(110, 60),
        clueBadge(141, 16, '0', { bg: '#ffe79e', color: '#8f5400', box: 18 }),
        clueBadge(167, 16, '0', { bg: '#d7f4eb', color: '#00695e', box: 18 }),
        clueBadge(193, 16, '0', { bg: '#dff2e4', color: '#2d7a4f', box: 18 }),
        miniGrid({ cols: 3, rows: 2, cell: 26, ox: 128, oy: 34, fill: '#fffcf2' }),
        spSun(128, 34, 26, 0, 0),
        spSun(128, 34, 26, 1, 0),
        spTree(128, 34, 26, 0, 1),
        spCry(128, 34, 26, 2, 0),
        spCry(128, 34, 26, 1, 1),
        spCry(128, 34, 26, 2, 1),
      ].join('')),
    },
  ],
};
