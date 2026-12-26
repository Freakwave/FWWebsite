const LEVEL_CLASS = {
  Grundregel: 'is-basic',
  Fortgeschritten: 'is-mid',
  Profi: 'is-pro',
};

/**
 * Renders the game's illustrated deduction techniques section for inclusion inside #guideDialog.
 */
export function renderGuideTechniquesHtml(lexicon) {
  const techniques = lexicon?.techniques ?? [];
  if (!techniques.length) return '';

  const cards = techniques.map(tech => {
    const cls = LEVEL_CLASS[tech.level] ?? 'is-basic';
    return `<article class="lex-card" data-technique="${tech.id}">
      <div class="lex-card-head">
        <h4>${tech.title}</h4>
        <span class="lex-level ${cls}">${tech.level}</span>
      </div>
      <div class="lex-diagram">${tech.diagram}</div>
      <p class="lex-summary">${tech.summary}</p>
      <p class="lex-tip"><strong>Merksatz:</strong> ${tech.tip}</p>
    </article>`;
  }).join('');

  return `<section class="guide-techniques" aria-label="Tipps und Deduktions-Techniken">
    <h3>Tipps &amp; Deduktions-Techniken</h3>
    ${lexicon.intro ? `<p class="guide-tech-intro">${lexicon.intro}</p>` : ''}
    <div class="guide-tech-list">${cards}</div>
  </section>`;
}
