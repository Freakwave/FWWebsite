import { gameArchivePath, gameHomePath } from '../../shared/routes.js';
import { buildThumbnail } from '../../shared/thumbnail.js';
import { zoodokuError, zoodokuHint, zoodokuLevels, zoodokuPuzzle } from './puzzle.js';
import { cleanupZoodokuBoard, drawZoodoku, setupZoodoku } from './board.js';
import { startZoodokuWinAnimation } from './win-animation.js';
import heroArt from './hero.svg';
import { zoodokuLexicon } from './lexicon.js';

function cloneState(state) {
  return {
    placements: { ...(state.placements ?? {}) },
    notes: Object.fromEntries(Object.entries(state.notes ?? {}).map(([k, v]) => [k, [...v]])),
    marks: [...(state.marks ?? [])],
  };
}

export default {
  id: 'zoodoku',
  storage: 'zoodoku',
  title: 'Zoodoku',
  home: gameHomePath('zoodoku'),
  archive: gameArchivePath('zoodoku'),
  play: gameHomePath('zoodoku'),
  boardEl: '#zooBoard',
  gameClass: 'mode-zoodoku',
  boardMarkup: `
    <div id="zoodoku">
      <div id="zooBanner"></div>
      <div id="zooBoard" role="group" aria-label="Zoodoku-Zooplan"></div>
      <div id="zooTools" role="group" aria-label="Zoodoku-Werkzeuge"></div>
      <div id="zooCards" role="group" aria-label="Tiere und Hinweise"></div>
    </div>
  `,
  art: heroArt,
  tint: '#fdf2dc',
  summary: 'Platziere jedes Tier im Zoo und finde mit den Hinweisen heraus, wer allein mit Pippa war.',
  heroText: 'Platziere jedes Tier im Zoo – genau eines pro Zeile und Spalte – und finde heraus, wer allein mit Pippa im Gehege war.',
  icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="9.5" r="2"/><circle cx="12" cy="6.5" r="2"/><circle cx="17" cy="9.5" r="2"/><path d="M8.5 16.5c0-2.5 1.8-4 3.5-4s3.5 1.5 3.5 4c0 1.8-1.4 2.8-3.5 2.8s-3.5-1-3.5-2.8z"/></svg>',
  winText(grid) {
    const culprit = grid.animals[grid.culprit];
    const room = grid.roomInfo[grid.culpritRoom];
    return `Geschafft! ${culprit.name} (${culprit.species}) war allein mit Pippa ${room.dativ} – der Nasch-Dieb ist überführt!`;
  },
  winBadge: '<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><circle cx="16" cy="14" r="7.5" fill="#ffca3a" stroke="#c87d0d" stroke-width="1.6"/><ellipse cx="13.5" cy="11.5" rx="2" ry="3.2" transform="rotate(-24 13.5 11.5)" fill="#fff7cc"/><path d="M16 6.5q1.5-4 5.5-5" fill="none" stroke="#6e421f" stroke-width="1.8" stroke-linecap="round"/><ellipse cx="20.5" cy="5.2" rx="3.8" ry="2" transform="rotate(-20 20.5 5.2)" fill="#2fa36b"/></svg><span>Fall gelöst!</span>',
  prompt: 'Tier auswählen, tippen für Notiz, halten oder „Setzen“ zum Platzieren.',
  guideHtml: `
    <p><strong>Ziel:</strong> Platziere jedes Tier im Zoo. Der Nasch-Dieb war mit <strong>Pippa</strong> allein im selben Gehege. Finde anhand der Hinweise heraus, wer wo war!</p>
    <p><strong>Regeln:</strong> Genau <strong>ein Tier pro Zeile und pro Spalte</strong>. Tiere können nur auf freien Feldern stehen (nicht auf Bäumen, Felsen oder Futtertrögen). Heuballen und Baumstümpfe sind begehbar.</p>
    <p><strong>Schlüsselwörter:</strong> <em>neben</em> bedeutet links, rechts, oben oder unten im selben Gehege. <em>Ecke</em> ist ein Feld, an dem zwei Gehegewände zusammentreffen. <em>westlich/östlich/nördlich/südlich</em> gilt für jedes Feld links/rechts/über/unter dem genannten Tier. <em>allein</em> heißt: niemand sonst im Gehege.</p>
    <p><strong>Steuerung:</strong> Tierkarte anklicken zum Auswählen. Tippen setzt/entfernt eine kleine <strong>Notiz</strong> (Ziehen malt über mehrere Felder). <strong>Feld halten</strong>, Rechtsklick oder das Werkzeug <strong>Setzen</strong> platziert das Tier fest. Mit <strong>×</strong> schließt du unmögliche Felder aus; der <strong>Radierer</strong> leert ein Feld (Halten leert alle Notizen &amp; ×).</p>
  `,
  levelLabel: i => `${zoodokuLevels[i].name} · ${zoodokuLevels[i].size} × ${zoodokuLevels[i].size}`,
  thumbnail(date) {
    return buildThumbnail(
      date,
      `<rect x="10" y="54" width="60" height="4" rx="2" fill="#b77743"/>
       <rect x="10" y="64" width="60" height="4" rx="2" fill="#9c6134"/>
       <rect x="20" y="48" width="5" height="32" rx="2" fill="#b77743"/>
       <rect x="55" y="48" width="5" height="32" rx="2" fill="#b77743"/>
       <circle cx="40" cy="54" r="10" fill="#253b54"/>
       <ellipse cx="40" cy="56" rx="6.5" ry="7.5" fill="#fff"/>
       <path d="M37 54h6l-3 4.5z" fill="#ff9e2c"/>
       <circle cx="53" cy="59" r="5" fill="#ffca3a" stroke="#c87d0d" stroke-width="1.2"/>`,
    );
  },
  createState: () => ({ placements: {}, notes: {}, marks: [], seconds: 0, solved: false }),
  isStarted: saved =>
    Object.keys(saved.placements ?? {}).length ||
    Object.keys(saved.notes ?? {}).length ||
    saved.marks?.length ||
    0,
  loadPuzzle: (day, level) => zoodokuPuzzle(day, level),
  setup: setupZoodoku,
  draw: drawZoodoku,
  applyAction(_grid, state, action) {
    if (state.solved) return null;
    const prev = cloneState(state);
    const next = cloneState(state);
    let changed = false;

    if (action.type === 'togglePlace') {
      const { animal, cell } = action;
      if (next.placements[animal] === cell) {
        delete next.placements[animal];
        changed = true;
      } else {
        for (const [aStr, c] of Object.entries(next.placements)) {
          if (c === cell) delete next.placements[aStr];
        }
        next.placements[animal] = cell;
        delete next.notes[cell];
        next.marks = next.marks.filter(m => m !== cell);
        changed = true;
      }
    } else if (action.type === 'toggleNote' || action.type === 'setNote') {
      const { animal, cell } = action;
      const occupied = Object.values(next.placements).includes(cell);
      if (!occupied) {
        const list = next.notes[cell] ?? [];
        const has = list.includes(animal);
        const want = action.type === 'setNote' ? action.value : !has;
        if (want && !has) {
          next.notes[cell] = [...list, animal];
          next.marks = next.marks.filter(m => m !== cell);
          changed = true;
        } else if (!want && has) {
          const filtered = list.filter(id => id !== animal);
          if (filtered.length) next.notes[cell] = filtered;
          else delete next.notes[cell];
          changed = true;
        }
      }
    } else if (action.type === 'toggleMark' || action.type === 'setMark') {
      const { cell } = action;
      const occupied = Object.values(next.placements).includes(cell);
      if (!occupied) {
        const has = next.marks.includes(cell);
        const want = action.type === 'setMark' ? action.value : !has;
        if (want && !has) {
          next.marks.push(cell);
          delete next.notes[cell];
          changed = true;
        } else if (!want && has) {
          next.marks = next.marks.filter(m => m !== cell);
          changed = true;
        }
      }
    } else if (action.type === 'eraseCell') {
      const { cell } = action;
      for (const [aStr, c] of Object.entries(next.placements)) {
        if (c === cell) {
          delete next.placements[aStr];
          changed = true;
        }
      }
      if (next.notes[cell]?.length) {
        delete next.notes[cell];
        changed = true;
      }
      if (next.marks.includes(cell)) {
        next.marks = next.marks.filter(m => m !== cell);
        changed = true;
      }
    } else if (action.type === 'clearAllNotes') {
      if (Object.keys(next.notes).length || next.marks.length) {
        next.notes = {};
        next.marks = [];
        changed = true;
      }
    }

    if (!changed) return null;
    return { prev, next };
  },
  verify(grid, state) {
    const conflict = zoodokuError(grid, state);
    return { message: conflict?.message || 'Bisher stimmt alles!', hint: conflict };
  },
  hint(grid, state) {
    const conflict = zoodokuError(grid, state);
    if (conflict) return { message: conflict.message, hint: conflict };
    const hint = zoodokuHint(grid, state);
    if (!hint) return { message: 'Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.' };
    return { message: hint.message, hint, isHint: true };
  },
  cleanup: cleanupZoodokuBoard,
  startWinAnimation: startZoodokuWinAnimation,
  lexicon: zoodokuLexicon,
};
