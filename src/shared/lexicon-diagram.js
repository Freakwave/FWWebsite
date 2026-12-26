/**
 * Grid-accurate mini-board SVG builders for Rätsel-Lexikon / Deduktions-Schule diagrams.
 * Every element snaps strictly to cell/edge/vertex coordinates; no prose labels inside SVGs.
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

export function vertexDots(ox, oy, cell, cols, rows, color = '#234d39') {
  const out = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      out.push(`<circle cx="${ox + c * cell}" cy="${oy + r * cell}" r="2.6" fill="${color}"/>`);
    }
  }
  return out.join('');
}

export function vertexEdge(ox, oy, cell, x1, y1, x2, y2, color = '#1b8a5a', width = 4, dash = '') {
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
  return `<line x1="${ox + x1 * cell}" y1="${oy + y1 * cell}" x2="${ox + x2 * cell}" y2="${oy + y2 * cell}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"${dashAttr}/>`;
}

export function miniTree(ox, oy, cell, c, r) {
  const cx = ox + (c + 0.5) * cell;
  const cy = oy + (r + 0.5) * cell;
  const s = cell * 0.36;
  return `<rect x="${cx - s * 0.22}" y="${cy + s * 0.35}" width="${s * 0.44}" height="${s * 0.55}" rx="1" fill="#7c4e2d"/><path d="M${cx} ${cy - s}L${cx - s * 0.9} ${cy + s * 0.45}H${cx + s * 0.9}Z" fill="#2d7a4f"/>`;
}

export function miniTent(ox, oy, cell, c, r) {
  const cx = ox + (c + 0.5) * cell;
  const cy = oy + (r + 0.5) * cell;
  const s = cell * 0.36;
  return `<path d="M${cx} ${cy - s * 0.95}L${cx - s} ${cy + s * 0.85}H${cx + s}Z" fill="#f0832b" stroke="#9e3d11" stroke-width="1.2" stroke-linejoin="round"/><path d="M${cx} ${cy + s * 0.05}L${cx - s * 0.36} ${cy + s * 0.85}H${cx + s * 0.36}Z" fill="#ffe799"/>`;
}

export function miniLantern(ox, oy, cell, c, r) {
  const cx = ox + (c + 0.5) * cell;
  const cy = oy + (r + 0.5) * cell;
  const s = cell * 0.3;
  return `<circle cx="${cx}" cy="${cy}" r="${s * 1.15}" fill="#ffe89e"/><rect x="${cx - s * 0.65}" y="${cy - s * 0.75}" width="${s * 1.3}" height="${s * 1.5}" rx="2.5" fill="#ffd45c" stroke="#a65b14" stroke-width="1.3"/><circle cx="${cx}" cy="${cy}" r="${s * 0.35}" fill="#fffdf2"/>`;
}

export function miniSunflower(ox, oy, cell, c, r) {
  const cx = ox + (c + 0.5) * cell;
  const cy = oy + (r + 0.5) * cell;
  const s = cell * 0.3;
  return `<circle cx="${cx}" cy="${cy}" r="${s}" fill="#ffca3a" stroke="#c98014" stroke-width="1.2"/><circle cx="${cx}" cy="${cy}" r="${s * 0.48}" fill="#7c4a1d"/>`;
}

export function miniCrystal(ox, oy, cell, c, r) {
  const cx = ox + (c + 0.5) * cell;
  const cy = oy + (r + 0.5) * cell;
  const s = cell * 0.32;
  return `<polygon points="${cx},${cy - s} ${cx + s * 0.82},${cy} ${cx},${cy + s} ${cx - s * 0.82},${cy}" fill="#5cc2f0" stroke="#1b6b99" stroke-width="1.2"/>`;
}
