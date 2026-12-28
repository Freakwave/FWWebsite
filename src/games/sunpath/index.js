import { gameArchivePath, gameHomePath } from '../../shared/routes.js';
import { buildThumbnail } from '../../shared/thumbnail.js';
import { sunpathError, sunpathHint, sunpathLevels, sunpathObjects, sunpathPuzzle } from './puzzle.js';
import { drawSunpath, setupSunpath } from './board.js';
import { startSunpathWinAnimation } from './win-animation.js';
import heroArt from './hero.svg';
import { sunpathLexicon } from './lexicon.js';

const SUNPATH_CYCLE = ['', 'S', 'K', 'T'];

function cloneState(state) {
  return {
    cells: { ...(state.cells ?? {}) },
    notes: Object.fromEntries(Object.entries(state.notes ?? {}).map(([k, v]) => [k, [...v]])),
  };
}

export default {
  id: 'sunpath',
  storage: 'sonnenpfad',
  title: 'Sonnenpfad',
  home: gameHomePath('sunpath'),
  archive: gameArchivePath('sunpath'),
  play: gameHomePath('sunpath'),
  boardEl: '#sunpathBoard',
  boardMarkup: `
    <div id="sunpath">
      <div id="sunpathInventory" role="group" aria-label="Gesamtinventar"></div>
      <div id="sunpathBoard" role="group" aria-label="Sonnenpfad-Spielfeld"></div>
      <div id="sunpathTools" role="group" aria-label="Sonnenpfad-Werkzeuge"></div>
    </div>
  `,
  art: heroArt,
  tint: '#fff5db',
  summary: 'Platziere Sonnenblumen, Kristalle und Bäume im Sonnen- und Regenbogenlicht passend zu allen Randzahlen.',
  heroText: 'Fülle alle Felder mit Sonnenblumen, Kristallen und Bäumen – Regenwolken lenken Sonnenstrahlen ab und verwandeln sie in Regenbogenlicht.',
  icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17a8 8 0 0 1 16 0M7.5 17a4.5 4.5 0 0 1 9 0"/><circle cx="12" cy="6.5" r="2"/></svg>',
  winText: () => 'Geschafft! Strahlend gelöst – alle Sonnen- und Regenbogenpfade leuchten.',
  winBadge: '<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M4 20a12 12 0 0 1 24 0" fill="none" stroke="#ff8fa3" stroke-width="2.6" stroke-linecap="round"/><path d="M7 20a9 9 0 0 1 18 0" fill="none" stroke="#ffd166" stroke-width="2.6" stroke-linecap="round"/><path d="M10 20a6 6 0 0 1 12 0" fill="none" stroke="#7ae5b8" stroke-width="2.6" stroke-linecap="round"/><path d="M13 20a3 3 0 0 1 6 0" fill="none" stroke="#7cc6fe" stroke-width="2.4" stroke-linecap="round"/><circle cx="16" cy="6.2" r="3" fill="#ffb703"/></svg><span>Strahlend gelöst!</span>',
  prompt: 'Tippe auf eine Randzahl für den Lichtstrahl. Wähle unten ein Objekt oder Notiz.',
  guideHtml: `
    <p><strong>Ziel:</strong> Fülle jedes leere Feld mit genau einem Objekt – <strong>Sonnenblume</strong>, <strong>Kristall</strong> oder <strong>Baum</strong>. Das Rätsel ist gelöst, sobald alle Felder belegt sind, das <strong>Gesamtinventar</strong> über dem Spielfeld exakt aufgeht und alle <strong>Randzahlen</strong> erfüllt sind.</p>
    <p><strong>Was bedeuten die Randzahlen?</strong> Jede Randzahl gibt exakt an, wie viele <strong>sichtbare Objekte</strong> der zugehörige Lichtstrahl auf seinem gesamten Weg durch das Spielfeld passiert. Hellblau bedeutet noch offen, <strong>Grün</strong> bedeutet Pfad komplett &amp; Summe stimmt, <strong>Rot</strong> zeigt eine Überschreitung oder falsche Endsumme.</p>
    <p><strong>Sonnen- &amp; Regenbogenstrahlen:</strong> Von jeder Randzahl startet ein gelber <strong>Sonnenstrahl</strong> senkrecht ins Feld. Trifft er auf eine schräge <strong>Regenwolke</strong> (/ oder \\), wird er im 90°-Winkel umgelenkt und verwandelt sich dauerhaft in einen <strong>Regenbogenstrahl</strong> – auch nach weiteren Wolken bleibt er ein Regenbogenstrahl.</p>
    <p><strong>Welche Objekte zählen wann?</strong> <strong>Sonnenblumen</strong> zählen nur im direkten Sonnenlicht (vor der ersten Wolke), <strong>Kristalle</strong> nur im Regenbogenlicht (nach mindestens einer Wolke) und <strong>Bäume</strong> zählen immer. Kreuzt ein Strahl ein Feld zweimal (waagerecht &amp; senkrecht), zählt das Objekt bei jedem Durchgang separat (z. B. erst Sonnen-, dann Regenbogenstrahl: Sonnenblume 1×, Kristall 1×, Baum 2×).</p>
    <p><strong>Steuerung:</strong> Tippe auf eine <strong>Randzahl</strong>, um ihren Strahl einzublenden (gezählte Objekte leuchten auf, unsichtbare werden abgeblendet). Wähle unten ein Objekt, den <strong>Notiz-Modus</strong> (Kandidaten in den Ecken) oder den <strong>Radierer</strong>. Tippst du das aktive Werkzeug erneut ab, rotiert Tippen direkt durch alle Objekte.</p>
  `,
  levelLabel: i => `${sunpathLevels[i].name} · ${sunpathLevels[i].w} × ${sunpathLevels[i].h}`,
  thumbnail(date) {
    return buildThumbnail(
      date,
      `<path fill="none" stroke="#ff8fa3" stroke-width="4" d="M10 68a30 30 0 0 1 60 0"/>
       <path fill="none" stroke="#ffd166" stroke-width="4" d="M14 68a26 26 0 0 1 52 0"/>
       <path fill="none" stroke="#7ae5b8" stroke-width="4" d="M18 68a22 22 0 0 1 44 0"/>
       <path fill="none" stroke="#7cc6fe" stroke-width="4" d="M22 68a18 18 0 0 1 36 0"/>
       <circle cx="26" cy="62" r="7" fill="#ffb703"/>
       <circle cx="26" cy="62" r="3.2" fill="#5e3116"/>
       <polygon points="56,51 63,60 59,72 53,72 49,60" fill="#7c4dff"/>
       <polygon points="56,51 63,60 56,62" fill="#3cd3c4"/>`,
    );
  },
  createState: () => ({ cells: {}, notes: {}, seconds: 0, solved: false }),
  isStarted: saved => Object.keys(saved.cells ?? {}).length || Object.keys(saved.notes ?? {}).length || 0,
  loadPuzzle: (day, level) => sunpathPuzzle(day, level),
  setup: setupSunpath,
  draw: drawSunpath,
  applyAction(grid, state, action) {
    if (state.solved || grid.clouds[action.cell]) return null;
    const prev = cloneState(state);
    const next = cloneState(state);
    const { cell } = action;
    let changed = false;

    if (action.type === 'togglePlace') {
      const { obj } = action;
      if (next.cells[cell] === obj) {
        delete next.cells[cell];
        changed = true;
      } else {
        next.cells[cell] = obj;
        delete next.notes[cell];
        changed = true;
      }
    } else if (action.type === 'toggleNote') {
      const { obj } = action;
      if (!next.cells[cell]) {
        const list = next.notes[cell] ?? [];
        if (list.includes(obj)) {
          const filtered = list.filter(x => x !== obj);
          if (filtered.length) next.notes[cell] = filtered;
          else delete next.notes[cell];
        } else {
          next.notes[cell] = [...list, obj];
        }
        changed = true;
      }
    } else if (action.type === 'eraseCell') {
      if (next.cells[cell]) {
        delete next.cells[cell];
        changed = true;
      }
      if (next.notes[cell]?.length) {
        delete next.notes[cell];
        changed = true;
      }
    } else if (action.type === 'cycleCell') {
      const current = next.cells[cell] ?? '';
      const idx = SUNPATH_CYCLE.indexOf(current);
      const val = SUNPATH_CYCLE[(idx + (action.dir ?? 1) + SUNPATH_CYCLE.length) % SUNPATH_CYCLE.length];
      if (val !== current) {
        if (!val) delete next.cells[cell];
        else {
          next.cells[cell] = val;
          delete next.notes[cell];
        }
        changed = true;
      }
    }

    if (!changed) return null;
    return { prev, next };
  },
  verify(grid, state) {
    const conflict = sunpathError(grid, state.cells);
    return { message: conflict?.message || 'Bisher stimmt alles!', hint: conflict };
  },
  hint(grid, state) {
    const conflict = sunpathError(grid, state.cells);
    if (conflict) return { message: conflict.message, hint: conflict };
    const hint = sunpathHint(grid, state.cells, state.notes);
    if (!hint) return { message: 'Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.' };
    const suggestion = hint.value
      ? ` Vorschlag: ${sunpathObjects[hint.value]}.`
      : hint.removed
        ? ` Ausschließen: ${sunpathObjects[hint.removed]}.`
        : '';
    return { message: `${hint.reason}${suggestion}`, hint, isHint: true };
  },
  startWinAnimation: startSunpathWinAnimation,
  lexicon: sunpathLexicon,
};
