/**
 * Grid-accurate mini-board SVG builders for game help / deduction school diagrams.
 * Every element snaps strictly to cell/edge/vertex coordinates and uses authentic in-game visuals.
 * Never put prose labels inside SVGs.
 */

export function lexSvg(body, w = 220, h = 112) {
  return `<svg class="lex-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true">${body}</svg>`;
}

export function stepArrow(cx = 110, cy = 56) {
  return `<path d="M${cx - 10} ${cy}H${cx + 8}M${cx + 2} ${cy - 6}L${cx + 9} ${cy}L${cx + 2} ${cy + 6}" fill="none" stroke="#6f8d9c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
}

export function miniGrid({
  cols,
  rows,
  cell = 26,
  ox = 12,
  oy = 14,
  fill = '#f8fcfb',
  stroke = '#cde0dc',
  border = '#163e5c',
  borderWidth = 2,
}) {
  const gw = cols * cell;
  const gh = rows * cell;
  const lines = [];
  for (let c = 1; c < cols; c++) {
    lines.push(`<line x1="${ox + c * cell}" y1="${oy}" x2="${ox + c * cell}" y2="${oy + gh}" stroke="${stroke}" stroke-width="1"/>`);
  }
  for (let r = 1; r < rows; r++) {
    lines.push(`<line x1="${ox}" y1="${oy + r * cell}" x2="${ox + gw}" y2="${oy + r * cell}" stroke="${stroke}" stroke-width="1"/>`);
  }
  return `<rect x="${ox}" y="${oy}" width="${gw}" height="${gh}" rx="3" fill="${fill}"/>${lines.join('')}<rect x="${ox}" y="${oy}" width="${gw}" height="${gh}" rx="3" fill="none" stroke="${border}" stroke-width="${borderWidth}"/>`;
}

export function cellRect(ox, oy, cell, c, r, fill, { stroke = 'none', strokeWidth = 0, dash = '', inset = 1 } = {}) {
  const x = ox + c * cell + inset;
  const y = oy + r * cell + inset;
  const s = cell - inset * 2;
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
  return `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="2.5" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"${dashAttr}/>`;
}

export function cellHighlight(ox, oy, cell, c, r, stroke = '#d96b18', fill = 'rgba(255, 198, 92, 0.28)') {
  return cellRect(ox, oy, cell, c, r, fill, { stroke, strokeWidth: 2, dash: '3.5 2.5', inset: 1.5 });
}

export function cellText(ox, oy, cell, c, r, text, color = '#163e5c', size = 13) {
  const cx = ox + (c + 0.5) * cell;
  const cy = oy + (r + 0.5) * cell + 0.5;
  return `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-family="Nunito, system-ui, sans-serif" font-size="${size}" font-weight="900" fill="${color}" stroke="none">${text}</text>`;
}

export function clueBadge(cx, cy, text, { bg = '#eaf4f2', color = '#163e5c', size = 12, box = 20 } = {}) {
  const half = box / 2;
  return `<rect x="${cx - half}" y="${cy - half}" width="${box}" height="${box}" rx="5" fill="${bg}"/><text x="${cx}" y="${cy + 0.5}" text-anchor="middle" dominant-baseline="central" font-family="Nunito, system-ui, sans-serif" font-size="${size}" font-weight="900" fill="${color}" stroke="none">${text}</text>`;
}

export function cellCross(ox, oy, cell, c, r, color = '#c7521a', rSize = 5) {
  const cx = ox + (c + 0.5) * cell;
  const cy = oy + (r + 0.5) * cell;
  return `<path d="M${cx - rSize} ${cy - rSize}L${cx + rSize} ${cy + rSize}M${cx + rSize} ${cy - rSize}L${cx - rSize} ${cy + rSize}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>`;
}

export function edgeCross(x, y, color = '#c7521a', rSize = 4.2) {
  return `<path d="M${x - rSize} ${y - rSize}L${x + rSize} ${y + rSize}M${x + rSize} ${y - rSize}L${x - rSize} ${y + rSize}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>`;
}

export function cellWall(ox, oy, cell, c, r, side, color = '#163e5c', width = 3.6) {
  const x = ox + c * cell;
  const y = oy + r * cell;
  if (side === 'N') return `<line x1="${x}" y1="${y}" x2="${x + cell}" y2="${y}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
  if (side === 'S') return `<line x1="${x}" y1="${y + cell}" x2="${x + cell}" y2="${y + cell}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
  if (side === 'W') return `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + cell}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
  return `<line x1="${x + cell}" y1="${y}" x2="${x + cell}" y2="${y + cell}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
}

export function cellPath(ox, oy, cell, pts, color = '#19a7c7', width = 5.5, dash = '') {
  const d = pts.map(([c, r], i) => `${i === 0 ? 'M' : 'L'}${ox + (c + 0.5) * cell} ${oy + (r + 0.5) * cell}`).join(' ');
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${dashAttr}/>`;
}

/**
 * Renders an authentic Flussschleife river stream (deep teal river + soft inner water highlight).
 */
export function riverStream(ox, oy, cell, pts, width = 7) {
  const d = pts.map(([c, r], i) => `${i === 0 ? 'M' : 'L'}${ox + (c + 0.5) * cell} ${oy + (r + 0.5) * cell}`).join(' ');
  return `<path d="${d}" fill="none" stroke="#139ec2" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#85e9f7" stroke-width="${(width * 0.34).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity=".82"/>`;
}

/**
 * Renders an authentic Gleiswechsel railway tile (wooden sleepers + twin steel rails) inside cell (c, r).
 * Supported pieces: 'EW', 'NS', 'NE', 'ES', 'SW', 'NW' (matching tracks/board.js).
 */
const TRACK_ANGLES = { EW: 0, NS: 90, NE: 0, ES: 90, SW: 180, NW: 270 };
export function trackPiece(ox, oy, cell, c, r, piece, { tileBg = '#f8fcfb', railColor = '#28455c' } = {}) {
  const x = ox + c * cell;
  const y = oy + r * cell;
  const straight = piece === 'EW' || piece === 'NS';
  const angle = TRACK_ANGLES[piece] ?? 0;
  const path = straight ? 'M0 24H48' : 'M24 0A24 24 0 0 0 48 24';
  const gap = straight ? 8 : 5.425;
  return `<svg x="${x}" y="${y}" width="${cell}" height="${cell}" viewBox="0 0 48 48">
    <g transform="rotate(${angle} 24 24)" fill="none" stroke-linecap="butt">
      <path d="${path}" stroke="#b87b44" stroke-width="31" stroke-dasharray="4 ${gap}" stroke-dashoffset="-3"/>
      <path d="${path}" stroke="${railColor}" stroke-width="22"/>
      <path d="${path}" stroke="${tileBg}" stroke-width="13"/>
      <path d="${path}" stroke="#b87b44" stroke-width="13" stroke-dasharray="4 ${gap}" stroke-dashoffset="-3"/>
    </g>
  </svg>`;
}

/**
 * Embeds an existing game SVG string (with viewBox="0 0 48 48" or "0 0 36 36") centered inside cell (c, r).
 */
export function embedSvgInCell(ox, oy, cell, c, r, rawSvg, pad = 1.5) {
  const x = ox + c * cell + pad;
  const y = oy + r * cell + pad;
  const s = cell - pad * 2;
  const inner = rawSvg.replace(/^<svg[^>]*>/i, '').replace(/<\/svg>\s*$/i, '');
  const vbMatch = rawSvg.match(/viewBox="([^"]+)"/i);
  const vb = vbMatch ? vbMatch[1] : '0 0 48 48';
  return `<svg x="${x}" y="${y}" width="${s}" height="${s}" viewBox="${vb}">${inner}</svg>`;
}

/**
 * Renders an Aquarium water cell with top water-surface shimmer bar when `isSurface` is true.
 */
export function waterCell(ox, oy, cell, c, r, isSurface = false) {
  const x = ox + c * cell + 1;
  const y = oy + r * cell + 1;
  const s = cell - 2;
  const shimmer = isSurface
    ? `<rect x="${x + 2.5}" y="${y + 2.2}" width="${s - 5}" height="2.6" rx="1.3" fill="#ffffff" opacity=".68"/>`
    : '';
  return `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="2" fill="#2faae0"/>${shimmer}`;
}

export function vertexDots(ox, oy, cell, cols, rows, color = '#234d39') {
  const out = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      out.push(`<circle cx="${ox + c * cell}" cy="${oy + r * cell}" r="2.6" fill="${color}"/>`);
    }
  }
  return out.join('');
}

/**
 * Renders an authentic Schlangenring snake segment (emerald body + warm golden spine highlight).
 */
export function snakeEdge(ox, oy, cell, x1, y1, x2, y2) {
  const px1 = ox + x1 * cell;
  const py1 = oy + y1 * cell;
  const px2 = ox + x2 * cell;
  const py2 = oy + y2 * cell;
  return `<line x1="${px1}" y1="${py1}" x2="${px2}" y2="${py2}" stroke="#147a52" stroke-width="5.2" stroke-linecap="round"/><line x1="${px1}" y1="${py1}" x2="${px2}" y2="${py2}" stroke="#f5cb5c" stroke-width="1.7" stroke-linecap="round" stroke-dasharray="3.5 3.5"/>`;
}

export function vertexEdge(ox, oy, cell, x1, y1, x2, y2, color = '#1b8a5a', width = 4, dash = '') {
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
  return `<line x1="${ox + x1 * cell}" y1="${oy + y1 * cell}" x2="${ox + x2 * cell}" y2="${oy + y2 * cell}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"${dashAttr}/>`;
}

export function miniTree(ox, oy, cell, c, r) {
  const x = ox + c * cell + 1;
  const y = oy + r * cell + 1;
  const s = cell - 2;
  return `<svg x="${x}" y="${y}" width="${s}" height="${s}" viewBox="0 0 36 36">
    <ellipse cx="18" cy="31.5" rx="9" ry="2.6" fill="#2d5f3e" opacity=".28"/>
    <rect x="15.5" y="24" width="5" height="7.5" rx="1.4" fill="#7c4e2d"/>
    <path d="M18 4.5 9.5 16h3.2L8 25.5h20L23.3 16h3.2Z" fill="#2d7a4f" stroke="#1c5436" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M18 6 12.2 14.8h2.6L11 23.2h7Z" fill="#3c9661" opacity=".65"/>
  </svg>`;
}

export function miniTent(ox, oy, cell, c, r) {
  const x = ox + c * cell + 1;
  const y = oy + r * cell + 1;
  const s = cell - 2;
  return `<svg x="${x}" y="${y}" width="${s}" height="${s}" viewBox="0 0 36 36">
    <ellipse cx="18" cy="30.8" rx="11.5" ry="2.8" fill="#5e3d1c" opacity=".25"/>
    <path d="M18 6.5 5.5 29h25Z" fill="#f0832b" stroke="#a64812" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M18 6.5 11.2 29h13.6Z" fill="#ff9f43"/>
    <path d="M18 17.5 14 29h8Z" fill="#462b1c"/>
    <path d="M18 6.5 16.5 3.6M18 6.5l1.5-2.9" stroke="#a64812" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`;
}

export function miniLantern(ox, oy, cell, c, r) {
  const x = ox + c * cell + 1;
  const y = oy + r * cell + 1;
  const s = cell - 2;
  return `<svg x="${x}" y="${y}" width="${s}" height="${s}" viewBox="0 0 36 36">
    <circle cx="18" cy="18" r="14" fill="#ffe794" opacity=".45"/>
    <path d="M13 8.5h10l-1.5 3h-7Z" fill="#6b4b2a"/>
    <rect x="11.5" y="11" width="13" height="14.5" rx="3.5" fill="#ffd45c" stroke="#a65b14" stroke-width="1.6"/>
    <path d="M18 13.8q3 3.6 0 7.2q-3-3.6 0-7.2Z" fill="#fffaf0"/>
    <rect x="13" y="25.2" width="10" height="3" rx="1.2" fill="#6b4b2a"/>
    <path d="M18 4.8v3.7" stroke="#6b4b2a" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
}
