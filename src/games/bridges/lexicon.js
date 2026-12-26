import {
  edgeCross,
  lexSvg,
  miniGrid,
  stepArrow,
} from '../../shared/lexicon-diagram.js';

function island(ox, oy, cell, c, r, num, done = false) {
  const cx = ox + (c + 0.5) * cell;
  const cy = oy + (r + 0.5) * cell;
  const fill = done ? '#d7f4eb' : '#f7e7c4';
  const stroke = done ? '#0d8a63' : '#b57b42';
  return `<circle cx="${cx}" cy="${cy}" r="${cell * 0.4}" fill="${fill}" stroke="${stroke}" stroke-width="2.2"/><text x="${cx}" y="${cy + 0.5}" text-anchor="middle" dominant-baseline="central" font-family="Nunito, system-ui, sans-serif" font-size="11.5" font-weight="900" fill="#163e5c" stroke="none">${num}</text>`;
}

function plankLine(x1, y1, x2, y2, color, dash) {
  if (dash) {
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="2.4" stroke-dasharray="${dash}"/>`;
  }
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#8c5222" stroke-width="4.4" stroke-linecap="round"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#e2ad70" stroke-width="2.2" stroke-linecap="round"/>`;
}

function bridge(ox, oy, cell, c1, r1, c2, r2, count = 1, color = '#9e6333', dash = '') {
  const x1 = ox + (c1 + 0.5) * cell;
  const y1 = oy + (r1 + 0.5) * cell;
  const x2 = ox + (c2 + 0.5) * cell;
  const y2 = oy + (r2 + 0.5) * cell;
  if (count === 1) return plankLine(x1, y1, x2, y2, color, dash);
  const horiz = r1 === r2;
  const d = 3.4;
  return horiz
    ? plankLine(x1, y1 - d, x2, y2 - d, color, dash) + plankLine(x1, y1 + d, x2, y2 + d, color, dash)
    : plankLine(x1 - d, y1, x2 - d, y2, color, dash) + plankLine(x1 + d, y1, x2 + d, y2, color, dash);
}

export const bridgesLexicon = {
  intro: 'In Inselbrücken verbindest du alle Inseln durch einfache oder doppelte Holzbrücken zu einem einzigen zusammenhängenden Netz – Brücken dürfen sich niemals kreuzen.',
  techniques: [
    {
      id: 'island-capacity',
      title: 'Volle Kapazität & Schubfachprinzip',
      level: 'Grundregel',
      summary: 'Hat eine Insel z. B. die Zahl 4 und nur 2 erreichbare Nachbarn, braucht jeder Nachbar eine Doppelbrücke. Bei Zahl 3 mit 2 Nachbarn (oder 5 mit 3 Nachbarn) ist mindestens 1 Brücke zu jedem Nachbarn sicher!',
      tip: 'Suche direkt zu Beginn nach 8ern (alle 4 Seiten doppelt), 6ern am Rand und 4ern in der Ecke.',
      diagram: lexSvg([
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 14, oy: 17, fill: '#eaf6fb', stroke: '#d1e8f2', border: '#9dc6d9', borderWidth: 1.5 }),
        island(14, 17, 26, 0, 0, '4'),
        island(14, 17, 26, 2, 0, '3'),
        island(14, 17, 26, 0, 2, '2'),
        island(14, 17, 26, 2, 2, '1'),
        stepArrow(110, 56),
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 128, oy: 17, fill: '#eaf6fb', stroke: '#d1e8f2', border: '#9dc6d9', borderWidth: 1.5 }),
        bridge(128, 17, 26, 0, 0, 2, 0, 2),
        bridge(128, 17, 26, 0, 0, 0, 2, 2),
        island(128, 17, 26, 0, 0, '4', true),
        island(128, 17, 26, 2, 0, '3'),
        island(128, 17, 26, 0, 2, '2', true),
        island(128, 17, 26, 2, 2, '1'),
      ].join('')),
    },
    {
      id: 'neighbor-cap',
      title: 'Nachbar-Obergrenze berücksichtigen',
      level: 'Grundregel',
      summary: 'Kann ein Nachbar nur noch 1 Brücke aufnehmen (z. B. eine 1er-Insel), bleibt für die übrigen Nachbarn entsprechend mehr Bedarf übrig – eine 3 neben einer 1 und einem weiteren Nachbarn braucht dort sofort eine Doppelbrücke.',
      tip: 'Zähle pro Richtung nicht pauschal 2, sondern immer den tatsächlich noch offenen Restbedarf der Nachbarinsel.',
      diagram: lexSvg([
        miniGrid({ cols: 3, rows: 2, cell: 26, ox: 14, oy: 30, fill: '#eaf6fb', stroke: '#d1e8f2', border: '#9dc6d9', borderWidth: 1.5 }),
        island(14, 30, 26, 0, 0, '1'),
        island(14, 30, 26, 1, 0, '3'),
        island(14, 30, 26, 2, 0, '3'),
        island(14, 30, 26, 2, 1, '1'),
        stepArrow(110, 56),
        miniGrid({ cols: 3, rows: 2, cell: 26, ox: 128, oy: 30, fill: '#eaf6fb', stroke: '#d1e8f2', border: '#9dc6d9', borderWidth: 1.5 }),
        bridge(128, 30, 26, 0, 0, 1, 0, 1),
        bridge(128, 30, 26, 1, 0, 2, 0, 2),
        island(128, 30, 26, 0, 0, '1', true),
        island(128, 30, 26, 1, 0, '3', true),
        island(128, 30, 26, 2, 0, '3'),
        island(128, 30, 26, 2, 1, '1'),
      ].join('')),
    },
    {
      id: 'no-isolated-component',
      title: 'Keine isolierte Inselgruppe',
      level: 'Fortgeschritten',
      summary: 'Alle Inseln müssen ein einziges Netz bilden. Zwei 2er-Inseln dürfen keine Doppelbrücke zwischen sich haben, wenn es noch weitere Inseln gibt – sonst wären sie vom Rest abgeschnitten.',
      tip: 'Prüfe vor jeder abschließenden Brücke, ob die kleine Teilgruppe noch einen offenen Ausgang zum Rest des Archipels behält.',
      diagram: lexSvg([
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 14, oy: 17, fill: '#eaf6fb', stroke: '#d1e8f2', border: '#9dc6d9', borderWidth: 1.5 }),
        bridge(14, 17, 26, 0, 0, 2, 0, 2, '#b43821', '3 3'),
        island(14, 17, 26, 0, 0, '2'),
        island(14, 17, 26, 2, 0, '2'),
        island(14, 17, 26, 0, 2, '1'),
        island(14, 17, 26, 2, 2, '1'),
        stepArrow(110, 56),
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 128, oy: 17, fill: '#eaf6fb', stroke: '#d1e8f2', border: '#9dc6d9', borderWidth: 1.5 }),
        bridge(128, 17, 26, 0, 0, 2, 0, 1),
        bridge(128, 17, 26, 0, 0, 0, 2, 1),
        bridge(128, 17, 26, 2, 0, 2, 2, 1),
        island(128, 17, 26, 0, 0, '2', true),
        island(128, 17, 26, 2, 0, '2', true),
        island(128, 17, 26, 0, 2, '1', true),
        island(128, 17, 26, 2, 2, '1', true),
      ].join('')),
    },
    {
      id: 'connectivity-bridge',
      title: 'Kreuzungsverbot & letzte Verbindung',
      level: 'Profi',
      summary: 'Eine Brücke darf eine andere nicht kreuzen. Steht eine horizontale Brücke bereits fest, ist der senkrechte Korridor dazwischen gesperrt (×).',
      tip: 'Markiere unmögliche Korridore mit ×, damit du sofort siehst, welche Inseln nur noch einen rettenden Ausgang haben.',
      diagram: lexSvg([
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 14, oy: 17, fill: '#eaf6fb', stroke: '#d1e8f2', border: '#9dc6d9', borderWidth: 1.5 }),
        bridge(14, 17, 26, 0, 1, 2, 1, 1),
        island(14, 17, 26, 0, 1, '2'),
        island(14, 17, 26, 2, 1, '2'),
        island(14, 17, 26, 1, 0, '2'),
        island(14, 17, 26, 1, 2, '2'),
        stepArrow(110, 56),
        miniGrid({ cols: 3, rows: 3, cell: 26, ox: 128, oy: 17, fill: '#eaf6fb', stroke: '#d1e8f2', border: '#9dc6d9', borderWidth: 1.5 }),
        bridge(128, 17, 26, 0, 1, 2, 1, 1),
        edgeCross(128 + 1.5 * 26, 17 + 1.5 * 26, '#b43821', 4.5),
        island(128, 17, 26, 0, 1, '2'),
        island(128, 17, 26, 2, 1, '2'),
        island(128, 17, 26, 1, 0, '2'),
        island(128, 17, 26, 1, 2, '2'),
      ].join('')),
    },
  ],
};
