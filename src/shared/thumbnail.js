/**
 * Renders the shared scenic archive card thumbnail frame around a game-specific SVG motif.
 */
export function buildThumbnail(date, motif, { treesAndWaves = false } = {}) {
  const n = Date.parse(date) / 86400000;
  return `<svg class="thumb t${n % 6}" viewBox="0 0 80 80" aria-hidden="true">
    <g transform="${n % 2 ? 'translate(80 0) scale(-1 1)' : ''}">
      <circle cx="54" cy="20" r="10" fill="var(--sun)"/>
      <path fill="currentColor" opacity=".45" d="M0 33 19 10 43 35 61 23 80 39V80H0Z"/>
      <path fill="currentColor" d="M0 30Q35 48 80 30V80H0Z"/>
      ${motif}
      ${treesAndWaves ? '<path fill="var(--tree)" d="M11 52h18l-5-9h3l-7-15-7 15h3ZM56 50h12l-6-17Z"/>' : ''}
      ${treesAndWaves ? '<path stroke="white" opacity=".8" stroke-width="2" stroke-linecap="round" d="M39 70h9m-6-5h4M29 47h5"/>' : ''}
    </g></svg>`;
}
