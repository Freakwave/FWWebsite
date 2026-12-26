const LEVEL_CLASS = {
  Grundregel: 'is-basic',
  Fortgeschritten: 'is-mid',
  Profi: 'is-pro',
};

/**
 * Renders the game intro card and illustrated deduction technique cards for the Rätsel-Lexikon.
 */
export function renderLexiconContentHtml(meta, lexicon) {
  const cards = (lexicon?.techniques ?? []).map(tech => {
    const cls = LEVEL_CLASS[tech.level] ?? 'is-basic';
    return `<article class="lex-card" data-technique="${tech.id}">
      <div class="lex-card-head">
        <h3>${tech.title}</h3>
        <span class="lex-level ${cls}">${tech.level}</span>
      </div>
      <div class="lex-diagram">${tech.diagram}</div>
      <p class="lex-summary">${tech.summary}</p>
      <p class="lex-tip"><strong>Merksatz:</strong> ${tech.tip}</p>
    </article>`;
  }).join('');

  return `
    <div class="lex-game-banner" style="--lex-tint:${meta.tint}">
      <div class="lex-game-info">
        <div class="lex-game-title">${meta.icon}<h2>${meta.title}</h2></div>
        <p>${lexicon?.intro ?? meta.heroText}</p>
      </div>
      <a href="${meta.home}" class="primary lex-play-cta"><span>${meta.title} spielen</span><svg aria-hidden="true"><use href="#arrow"/></svg></a>
    </div>
    <div class="lex-grid">${cards}</div>
  `;
}
