export const SVG_NS = 'http://www.w3.org/2000/svg';

export function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

let activeStop = null;

export function setActiveStop(fn) {
  activeStop = fn;
}

export function stopWinAnimation() {
  if (activeStop) {
    activeStop();
    activeStop = null;
  }
}

export function sampleTangent(pathEl, dist, total, closed = false) {
  const eps = 2;
  let d1 = dist - eps;
  let d2 = dist + eps;
  if (closed) {
    d1 = ((d1 % total) + total) % total;
    d2 = ((d2 % total) + total) % total;
  } else {
    d1 = Math.max(0, d1);
    d2 = Math.min(total, d2);
  }
  const p = pathEl.getPointAtLength(closed ? ((dist % total) + total) % total : Math.max(0, Math.min(total, dist)));
  const p1 = pathEl.getPointAtLength(d1);
  const p2 = pathEl.getPointAtLength(d2);
  const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x) * (180 / Math.PI);
  return { x: p.x, y: p.y, angle };
}
