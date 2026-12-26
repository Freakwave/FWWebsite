import {
  cellHighlight,
  cellText,
  lexSvg,
  miniGrid,
  stepArrow,
} from '../../shared/lexicon-diagram.js';

function bedBox(ox, oy, cell, x1, y1, x2, y2, bg, border, dash = '') {
  const x = ox + x1 * cell + 1.5;
  const y = oy + y1 * cell + 1.5;
  const w = (x2 - x1 + 1) * cell - 3;
  const h = (y2 - y1 + 1) * cell - 3;
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${bg}" stroke="${border}" stroke-width="2.4"${dashAttr}/>`;
}

function cluePill(ox, oy, cell, c, r, num) {
  const cx = ox + (c + 0.5) * cell;
  const cy = oy + (r + 0.5) * cell;
  return `<circle cx="${cx}" cy="${cy}" r="${cell * 0.34}" fill="#ffffff" stroke="#c9bfa6" stroke-width="1.3"/>${cellText(ox, oy, cell, c, r, num, '#364531', 11.5)}`;
}

export const shikakuLexicon = {
  intro: 'In Gartenbeete teilst du das gesamte Spielfeld lückenlos in rechteckige Beete auf. Jedes Beet enthält genau eine Zahl, die seiner exakten Fläche (Breite × Höhe) entspricht.',
  techniques: [
    {
      id: 'prime-and-shape',
      title: 'Primzahlen & einzige passende Form',
      level: 'Grundregel',
      summary: 'Primzahlen wie 2, 3, 5 oder 7 können nur als schmaler Streifen (1 × N oder N × 1) gelegt werden. Stößt eine Richtung an den Rand oder andere Zahlen, bleibt oft nur genau eine mögliche Lage übrig.',
      tip: 'Suche zuerst nach Primzahlen (3, 5, 7) und großen Zahlen (8, 9, 10) in Ecken oder am Rand.',
      diagram: lexSvg([
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 14, oy: 17, fill: '#fbfaf4', stroke: '#e0dccb', border: '#5c4b37' }),
        cluePill(14, 17, 26, 0, 0, '3'),
        cluePill(14, 17, 26, 0, 1, '2'),
        stepArrow(110, 56),
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 128, oy: 17, fill: '#fbfaf4', stroke: '#e0dccb', border: '#5c4b37' }),
        bedBox(128, 17, 26, 0, 0, 2, 0, '#e9f6df', '#5c9347'),
        cluePill(128, 17, 26, 0, 0, '3'),
        cluePill(128, 17, 26, 0, 1, '2'),
      ].join('')),
    },
    {
      id: 'cell-single-owner',
      title: 'Feld mit nur einer erreichbaren Zahl',
      level: 'Grundregel',
      summary: 'Jedes freie Feld muss am Ende zu einem Beet gehören. Kann ein Eck- oder Randfeld nur von einer einzigen Zahl erreicht werden, gehört es zwingend zu deren Beet – oft steht damit das gesamte Rechteck fest.',
      tip: 'Schau regelmäßig in die vier Brettecken und an enge Lücken zwischen fertigen Beeten: Wer kann dieses Feld überhaupt noch erreichen?',
      diagram: lexSvg([
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 14, oy: 17, fill: '#fbfaf4', stroke: '#e0dccb', border: '#5c4b37' }),
        cellHighlight(14, 17, 26, 0, 0),
        cluePill(14, 17, 26, 1, 1, '4'),
        cluePill(14, 17, 26, 2, 0, '2'),
        stepArrow(110, 56),
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 128, oy: 17, fill: '#fbfaf4', stroke: '#e0dccb', border: '#5c4b37' }),
        bedBox(128, 17, 26, 0, 0, 1, 1, '#fff5d9', '#d49a2a'),
        cluePill(128, 17, 26, 1, 1, '4'),
        cluePill(128, 17, 26, 2, 0, '2'),
      ].join('')),
    },
    {
      id: 'no-other-clue',
      title: 'Andere Zahlen als natürliche Grenzen',
      level: 'Fortgeschritten',
      summary: 'Da kein Beet zwei Zahlen enthalten darf, wirken benachbarte Zahlen wie feste Zäune. Eine 3 direkt neben einer anderen Zahl kann sich in diese Richtung nicht ausdehnen.',
      tip: 'Nutze eng beieinanderliegende Zahlen als Trennwände – sie schneiden fast immer falsche Rechteck-Orientierungen sofort ab.',
      diagram: lexSvg([
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 14, oy: 17, fill: '#fbfaf4', stroke: '#e0dccb', border: '#5c4b37' }),
        cluePill(14, 17, 26, 0, 1, '3'),
        cluePill(14, 17, 26, 1, 1, '2'),
        stepArrow(110, 56),
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 128, oy: 17, fill: '#fbfaf4', stroke: '#e0dccb', border: '#5c4b37' }),
        bedBox(128, 17, 26, 0, 0, 0, 2, '#f3ebfb', '#8763b5'),
        cluePill(128, 17, 26, 0, 1, '3'),
        cluePill(128, 17, 26, 1, 1, '2'),
      ].join('')),
    },
    {
      id: 'forced-intersection',
      title: 'Sichere Kernfelder (Schnittmenge)',
      level: 'Profi',
      summary: 'Selbst wenn für eine Zahl noch zwei Rechtecke infrage kommen (z. B. 2 × 3 oder 3 × 2 in einer Ecke), überdecken beide Möglichkeiten denselben 2 × 2-Kern. Kein anderes Beet darf in diesen sicheren Kern hineinragen!',
      tip: 'Überlege dir die Überschneidung aller Varianten einer großen Zahl – sie blockiert sofort Nachbarbeete.',
      diagram: lexSvg([
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 14, oy: 17, fill: '#fbfaf4', stroke: '#e0dccb', border: '#5c4b37' }),
        bedBox(14, 17, 26, 0, 0, 2, 1, 'none', '#3d9989', '4 3'),
        bedBox(14, 17, 26, 0, 0, 1, 2, 'none', '#3d9989', '4 3'),
        cluePill(14, 17, 26, 0, 0, '6'),
        stepArrow(110, 56),
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 128, oy: 17, fill: '#fbfaf4', stroke: '#e0dccb', border: '#5c4b37' }),
        bedBox(128, 17, 26, 0, 0, 1, 1, '#d3f2ea', '#226d60'),
        cluePill(128, 17, 26, 0, 0, '6'),
      ].join('')),
    },
  ],
};
