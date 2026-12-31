import { renderQrSvg } from '../shared/qr.js';
import { isValidSyncStateKey, mergeStateMaps, normalizeSyncCode } from '../shared/sync-merge.js';

const LAST_SYNC_PULL_THROTTLE_MS = 30_000;
const PUSH_DEBOUNCE_MS = 2_500;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isPasskeySupported() {
  return Boolean(
    typeof window !== 'undefined'
    && window.PublicKeyCredential
    && navigator.credentials?.create
    && navigator.credentials?.get,
  );
}

function base64urlToUint8Array(base64url) {
  const padded = String(base64url ?? '').replaceAll('-', '+').replaceAll('_', '/');
  const mod = padded.length % 4;
  const full = mod === 0 ? padded : padded + '='.repeat(4 - mod);
  const binary = atob(full);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function arrayBufferToBase64url(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '');
}

async function syncFetch(url, options = {}) {
  const headers = {
    'X-Requested-With': 'fetch',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers ?? {}),
  };
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { ok: response.ok, status: response.status, data };
}

function formatSyncTimestamp(iso) {
  if (!iso) return 'Noch nicht abgeglichen';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Gerade eben';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 45) return 'Gerade eben';
  if (diffSec < 3600) return `Vor ${Math.floor(diffSec / 60)} Min.`;
  return new Date(ms).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function collectAllLocalStates(storage = window.localStorage) {
  const states = {};
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key || !isValidSyncStateKey(key)) continue;
      const raw = storage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          states[key] = parsed;
        }
      } catch {
        // Ignore unreadable local entries
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return states;
}

export function createSyncController({
  dialog,
  triggerBtn,
  statsHintEl,
  statsBtnEl,
  onStatesMerged,
  onPauseGame,
  onResumeGame,
} = {}) {
  const state = {
    authenticated: false,
    profileId: null,
    lastSyncAt: null,
    passkeys: [],
    activeSyncCode: null,
    promptAddPasskey: false,
    busy: false,
    statusMessage: '',
    statusTone: 'info', // 'info' | 'ok' | 'error'
    confirmDelete: false,
    lastPullMs: 0,
  };

  let pushTimer = null;
  let syncInFlight = null;

  function setStatus(message, tone = 'info') {
    state.statusMessage = message;
    state.statusTone = tone;
  }

  function updateIndicators() {
    if (triggerBtn) {
      triggerBtn.classList.toggle('is-synced', state.authenticated);
      triggerBtn.setAttribute(
        'title',
        state.authenticated ? 'Spielstände gesichert & synchronisiert' : 'Spielstände sichern & synchronisieren',
      );
      triggerBtn.setAttribute(
        'aria-label',
        state.authenticated
          ? 'Spielstände gesichert & synchronisiert: Einstellungen öffnen'
          : 'Spielstände sichern & synchronisieren',
      );
    }
    if (statsHintEl) {
      statsHintEl.textContent = state.authenticated
        ? 'Deine Spielstände sind anonym auf dem Server gesichert und werden mit deinen Geräten synchronisiert, ohne E-Mail und ohne Tracking.'
        : 'Deine Spielstände liegen aktuell nur lokal in diesem Browser. Wenn du Browserdaten oder Cookies löschst, gehen sie verloren. Du kannst sie optional anonym auf dem Server sichern.';
    }
    if (statsBtnEl) {
      statsBtnEl.classList.toggle('is-synced', state.authenticated);
      const label = statsBtnEl.querySelector('span');
      if (label) {
        label.textContent = state.authenticated ? 'Sicherung aktiv' : 'Sichern & synchronisieren';
      }
    }
  }

  function applyRemoteStates(remoteStates) {
    if (!remoteStates || typeof remoteStates !== 'object') return false;
    const localStates = collectAllLocalStates();
    const { merged, localChangedKeys } = mergeStateMaps(localStates, remoteStates);
    if (!localChangedKeys.length) return false;

    for (const key of localChangedKeys) {
      try {
        localStorage.setItem(key, JSON.stringify(merged[key]));
      } catch {
        // Storage quota exceeded; skip silently
      }
    }
    onStatesMerged?.(localChangedKeys);
    return true;
  }

  async function syncNow({ silent = false } = {}) {
    if (!state.authenticated) return false;
    if (syncInFlight) return syncInFlight;

    syncInFlight = (async () => {
      try {
        const localStates = collectAllLocalStates();
        const { ok, status, data } = await syncFetch('/api/sync/push', {
          method: 'POST',
          body: JSON.stringify({ states: localStates }),
        });

        if (status === 401) {
          state.authenticated = false;
          state.passkeys = [];
          state.activeSyncCode = null;
          updateIndicators();
          if (!silent) {
            setStatus('Deine Sync-Sitzung ist abgelaufen. Bitte melde dich erneut an.', 'error');
            renderDialog();
          }
          return false;
        }

        if (!ok || !data) {
          if (!silent) {
            setStatus(data?.error || 'Abgleich fehlgeschlagen. Bitte später erneut versuchen.', 'error');
            renderDialog();
          }
          return false;
        }

        state.lastSyncAt = data.lastSyncAt ?? new Date().toISOString();
        state.lastPullMs = Date.now();
        applyRemoteStates(data.states);
        updateIndicators();
        if (!silent) {
          setStatus('Spielstände erfolgreich abgeglichen.', 'ok');
          renderDialog();
        }
        return true;
      } catch {
        if (!silent) {
          setStatus('Keine Verbindung zum Server. Deine Spielstände bleiben lokal gespeichert.', 'error');
          renderDialog();
        }
        return false;
      } finally {
        syncInFlight = null;
      }
    })();

    return syncInFlight;
  }

  function schedulePush(immediate = false) {
    if (!state.authenticated) return;
    if (pushTimer) {
      clearTimeout(pushTimer);
      pushTimer = null;
    }
    if (immediate) {
      syncNow({ silent: true });
      return;
    }
    pushTimer = setTimeout(() => {
      pushTimer = null;
      syncNow({ silent: true });
    }, PUSH_DEBOUNCE_MS);
  }

  async function registerPasskey() {
    if (!isPasskeySupported()) {
      setStatus('Dieser Browser unterstützt keine Passkeys. Nutze stattdessen einen Sync-Code.', 'error');
      renderDialog();
      return;
    }
    state.busy = true;
    setStatus('Passkey wird vorbereitet …', 'info');
    renderDialog();

    try {
      const optRes = await syncFetch('/api/sync/passkey/register/options', { method: 'POST' });
      if (!optRes.ok || !optRes.data?.challenge) {
        throw new Error(optRes.data?.error || 'Passkey-Optionen konnten nicht geladen werden.');
      }

      const opts = optRes.data;
      const publicKey = {
        ...opts,
        challenge: base64urlToUint8Array(opts.challenge),
        user: {
          ...opts.user,
          id: base64urlToUint8Array(opts.user.id),
        },
        excludeCredentials: (opts.excludeCredentials ?? []).map((item) => ({
          ...item,
          id: base64urlToUint8Array(item.id),
        })),
      };

      const credential = await navigator.credentials.create({ publicKey });
      if (!credential) {
        throw new Error('Passkey-Erstellung wurde abgebrochen.');
      }

      const payload = {
        challenge: opts.challenge,
        credential: {
          id: credential.id,
          rawId: arrayBufferToBase64url(credential.rawId),
          type: credential.type,
          response: {
            clientDataJSON: arrayBufferToBase64url(credential.response.clientDataJSON),
            attestationObject: arrayBufferToBase64url(credential.response.attestationObject),
            transports: typeof credential.response.getTransports === 'function'
              ? credential.response.getTransports()
              : [],
          },
        },
      };

      const verifyRes = await syncFetch('/api/sync/passkey/register/verify', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!verifyRes.ok || !verifyRes.data?.authenticated) {
        throw new Error(verifyRes.data?.error || 'Passkey konnte nicht gespeichert werden.');
      }

      state.authenticated = true;
      state.profileId = verifyRes.data.profileId ?? state.profileId;
      state.passkeys = verifyRes.data.passkeys ?? [];
      state.promptAddPasskey = false;
      if (verifyRes.data.syncCode) {
        state.activeSyncCode = verifyRes.data.syncCode;
      }
      updateIndicators();

      await syncNow({ silent: true });
      setStatus(
        verifyRes.data.isNewProfile
          ? 'Sync aktiviert! Dein Passkey ist gespeichert und deine Spielstände sind abgeglichen.'
          : 'Passkey wurde diesem Gerät hinzugefügt.',
        'ok',
      );
    } catch (error) {
      if (error?.name === 'NotAllowedError' || error?.name === 'AbortError') {
        setStatus('Passkey-Vorgang abgebrochen.', 'info');
      } else {
        setStatus(error?.message || 'Passkey konnte nicht erstellt werden.', 'error');
      }
    } finally {
      state.busy = false;
      renderDialog();
    }
  }

  async function loginWithPasskey() {
    if (!isPasskeySupported()) {
      setStatus('Dieser Browser unterstützt keine Passkeys. Nutze stattdessen deinen Sync-Code.', 'error');
      renderDialog();
      return;
    }
    state.busy = true;
    setStatus('Passkey wird abgefragt …', 'info');
    renderDialog();

    try {
      const optRes = await syncFetch('/api/sync/passkey/login/options', { method: 'POST' });
      if (!optRes.ok || !optRes.data?.challenge) {
        throw new Error(optRes.data?.error || 'Anmeldung konnte nicht gestartet werden.');
      }

      const opts = optRes.data;
      const publicKey = {
        ...opts,
        challenge: base64urlToUint8Array(opts.challenge),
        allowCredentials: (opts.allowCredentials ?? []).map((item) => ({
          ...item,
          id: base64urlToUint8Array(item.id),
        })),
      };

      const credential = await navigator.credentials.get({ publicKey });
      if (!credential) {
        throw new Error('Passkey-Anmeldung abgebrochen.');
      }

      const payload = {
        challenge: opts.challenge,
        credential: {
          id: credential.id,
          rawId: arrayBufferToBase64url(credential.rawId),
          type: credential.type,
          response: {
            clientDataJSON: arrayBufferToBase64url(credential.response.clientDataJSON),
            authenticatorData: arrayBufferToBase64url(credential.response.authenticatorData),
            signature: arrayBufferToBase64url(credential.response.signature),
            userHandle: credential.response.userHandle
              ? arrayBufferToBase64url(credential.response.userHandle)
              : null,
          },
        },
      };

      const verifyRes = await syncFetch('/api/sync/passkey/login/verify', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!verifyRes.ok || !verifyRes.data?.authenticated) {
        throw new Error(verifyRes.data?.error || 'Anmeldung mit Passkey fehlgeschlagen.');
      }

      state.authenticated = true;
      state.profileId = verifyRes.data.profileId ?? null;
      state.lastSyncAt = verifyRes.data.lastSyncAt ?? null;
      state.passkeys = verifyRes.data.passkeys ?? [];
      state.promptAddPasskey = false;
      updateIndicators();

      await syncNow({ silent: true });
      setStatus('Mit Passkey angemeldet und Spielstände abgeglichen.', 'ok');
    } catch (error) {
      if (error?.name === 'NotAllowedError' || error?.name === 'AbortError') {
        setStatus('Passkey-Anmeldung abgebrochen.', 'info');
      } else {
        setStatus(error?.message || 'Passkey-Anmeldung fehlgeschlagen.', 'error');
      }
    } finally {
      state.busy = false;
      renderDialog();
    }
  }

  async function createCodeOnlyProfile() {
    state.busy = true;
    setStatus('Sync-Code wird erstellt …', 'info');
    renderDialog();

    try {
      const res = await syncFetch('/api/sync/code/create', { method: 'POST' });
      if (!res.ok || !res.data?.authenticated) {
        throw new Error(res.data?.error || 'Sync konnte nicht erstellt werden.');
      }
      state.authenticated = true;
      state.profileId = res.data.profileId ?? null;
      state.activeSyncCode = res.data.syncCode ?? null;
      state.passkeys = [];
      state.promptAddPasskey = isPasskeySupported();
      updateIndicators();

      await syncNow({ silent: true });
      setStatus('Sync aktiviert! Notiere dir den 4-Wort-Code oder scanne den QR-Code auf deinem Zweitgerät.', 'ok');
    } catch (error) {
      setStatus(error?.message || 'Sync konnte nicht erstellt werden.', 'error');
    } finally {
      state.busy = false;
      renderDialog();
    }
  }

  async function connectWithCode(rawCode) {
    const normalized = normalizeSyncCode(rawCode);
    if (!normalized) {
      setStatus('Bitte gib einen gültigen 4-Wort-Code ein (z. B. fuchs-fluss-laterne-mond).', 'error');
      renderDialog();
      return false;
    }

    state.busy = true;
    setStatus('Gerät wird verbunden …', 'info');
    renderDialog();

    try {
      const res = await syncFetch('/api/sync/code/connect', {
        method: 'POST',
        body: JSON.stringify({ code: normalized }),
      });

      if (!res.ok || !res.data?.authenticated) {
        throw new Error(res.data?.error || 'Verbindung mit Sync-Code fehlgeschlagen.');
      }

      state.authenticated = true;
      state.profileId = res.data.profileId ?? null;
      state.lastSyncAt = res.data.lastSyncAt ?? null;
      state.passkeys = res.data.passkeys ?? [];
      state.activeSyncCode = normalized;
      state.promptAddPasskey = isPasskeySupported();
      updateIndicators();

      await syncNow({ silent: true });
      setStatus('Gerät verbunden und Spielstände zusammengeführt!', 'ok');
      return true;
    } catch (error) {
      setStatus(error?.message || 'Verbindung fehlgeschlagen.', 'error');
      return false;
    } finally {
      state.busy = false;
      renderDialog();
    }
  }

  async function rotateSyncCode() {
    state.busy = true;
    setStatus('Neuer Verbindungscode wird erzeugt …', 'info');
    renderDialog();

    try {
      const res = await syncFetch('/api/sync/code/rotate', { method: 'POST' });
      if (!res.ok || !res.data?.syncCode) {
        throw new Error(res.data?.error || 'Neuer Sync-Code konnte nicht erzeugt werden.');
      }
      state.activeSyncCode = res.data.syncCode;
      setStatus('Neuer Sync-Code & QR-Code erzeugt. Der vorherige Code ist nicht mehr gültig.', 'ok');
    } catch (error) {
      setStatus(error?.message || 'Code-Erzeugung fehlgeschlagen.', 'error');
    } finally {
      state.busy = false;
      renderDialog();
    }
  }

  async function removePasskey(credentialId) {
    state.busy = true;
    renderDialog();
    try {
      const res = await syncFetch(`/api/sync/passkey/${encodeURIComponent(credentialId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        throw new Error(res.data?.error || 'Passkey konnte nicht entfernt werden.');
      }
      state.passkeys = res.data?.passkeys ?? [];
      setStatus('Passkey entfernt.', 'ok');
    } catch (error) {
      setStatus(error?.message || 'Passkey konnte nicht entfernt werden.', 'error');
    } finally {
      state.busy = false;
      renderDialog();
    }
  }

  async function disconnectDevice() {
    state.busy = true;
    renderDialog();
    try {
      await syncFetch('/api/sync/logout', { method: 'POST' });
      state.authenticated = false;
      state.profileId = null;
      state.lastSyncAt = null;
      state.passkeys = [];
      state.activeSyncCode = null;
      state.promptAddPasskey = false;
      state.confirmDelete = false;
      updateIndicators();
      setStatus('Dieses Gerät wurde getrennt. Deine lokalen Spielstände bleiben erhalten.', 'info');
    } catch {
      setStatus('Trennen fehlgeschlagen.', 'error');
    } finally {
      state.busy = false;
      renderDialog();
    }
  }

  async function deleteServerProfile() {
    state.busy = true;
    renderDialog();
    try {
      const res = await syncFetch('/api/sync/profile', { method: 'DELETE' });
      if (!res.ok) {
        throw new Error(res.data?.error || 'Server-Daten konnten nicht gelöscht werden.');
      }
      state.authenticated = false;
      state.profileId = null;
      state.lastSyncAt = null;
      state.passkeys = [];
      state.activeSyncCode = null;
      state.promptAddPasskey = false;
      state.confirmDelete = false;
      updateIndicators();
      setStatus('Alle Sync-Daten wurden vom Server gelöscht. Deine lokalen Spielstände bleiben in diesem Browser.', 'ok');
    } catch (error) {
      setStatus(error?.message || 'Löschen fehlgeschlagen.', 'error');
    } finally {
      state.busy = false;
      renderDialog();
    }
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(successMsg, 'ok');
    } catch {
      setStatus('Kopieren nicht möglich. Bitte markiere den Code manuell.', 'error');
    }
    renderDialog();
  }

  function renderDialog() {
    if (!dialog) return;
    const body = dialog.querySelector('#syncDialogBody');
    if (!body) return;

    const passkeyOk = isPasskeySupported();
    const statusHtml = state.statusMessage
      ? `<p class="sync-status tone-${escapeHtml(state.statusTone)}" role="status" aria-live="polite">${escapeHtml(state.statusMessage)}</p>`
      : '';

    if (!state.authenticated) {
      body.innerHTML = `
        <div class="sync-local-notice">
          <strong>Aktuell nur lokal in diesem Browser gespeichert</strong>
          <p>Standardmäßig bleiben deine Spielstände und Serien nur in diesem Browser. Wenn du <strong>Browserdaten oder Cookies löschst</strong> oder das Gerät wechselst, gehen sie verloren.</p>
          <p>Mit der anonymen Online-Sicherung speicherst du deinen Fortschritt dauerhaft auf dem Server, geschützt vor Datenverlust und auf Wunsch automatisch auf Handy, Tablet und Computer synchron. <strong>Ohne E-Mail, ohne Passwort und ohne Tracking.</strong></p>
        </div>
        ${statusHtml}
        <div class="sync-card">
          <h3>Mit Passkey sichern (empfohlen)</h3>
          <p class="sync-hint">Ein Tipp mit FaceID, Fingerabdruck oder Geräte-PIN genügt. Dein Passwortmanager hebt den Passkey automatisch auf, selbst nach dem Löschen der Browserdaten oder auf einem neuen Gerät.</p>
          <div class="sync-actions">
            <button type="button" class="primary sync-btn" data-sync-action="register-passkey" ${state.busy || !passkeyOk ? 'disabled' : ''}>Mit Passkey sichern</button>
            <button type="button" class="secondary sync-btn" data-sync-action="login-passkey" ${state.busy || !passkeyOk ? 'disabled' : ''}>Bestehende Sicherung laden</button>
          </div>
          ${!passkeyOk ? '<p class="sync-note">Dieser Browser unterstützt keine Passkeys. Nutze unten den Sync-Code.</p>' : ''}
        </div>
        <div class="sync-card">
          <h3>Per Sync-Code wiederherstellen oder verbinden</h3>
          <p class="sync-hint">Ideal nach dem Löschen der Browserdaten, für ein Zweitgerät in einem anderen Ökosystem (z. B. iPhone ↔ Windows/Linux) oder ohne Passkey.</p>
          <form class="sync-code-form" data-sync-form="connect-code">
            <label class="sr-only" for="syncCodeInput">4-Wort-Sync-Code</label>
            <input id="syncCodeInput" name="code" type="text" autocomplete="off" spellcheck="false" placeholder="z. B. fuchs-fluss-laterne-mond" ${state.busy ? 'disabled' : ''} required>
            <button type="submit" class="secondary sync-btn" ${state.busy ? 'disabled' : ''}>Verbinden</button>
          </form>
          <button type="button" class="sync-link-btn" data-sync-action="create-code" ${state.busy ? 'disabled' : ''}>Oder ohne Passkey sichern (nur 4-Wort-Code erzeugen)</button>
        </div>
      `;
      return;
    }

    const pairingUrl = state.activeSyncCode
      ? `${window.location.origin}/?sync=${encodeURIComponent(state.activeSyncCode)}`
      : '';
    const qrHtml = pairingUrl ? renderQrSvg(pairingUrl) : '';

    const passkeyPromptHtml = state.promptAddPasskey && passkeyOk
      ? `<div class="sync-prompt">
          <div>
            <strong>Passkey auch auf diesem Gerät speichern?</strong>
            <p>Dann reicht auf diesem Gerät künftig ein Tipp ohne Code-Eingabe.</p>
          </div>
          <button type="button" class="primary sync-btn-sm" data-sync-action="register-passkey" ${state.busy ? 'disabled' : ''}>Passkey speichern</button>
        </div>`
      : '';

    const passkeyListHtml = state.passkeys.length
      ? `<ul class="sync-passkey-list">${state.passkeys.map((pk) => `
          <li>
            <div>
              <strong>${escapeHtml(pk.name)}</strong>
              <small>Erstellt ${escapeHtml(formatSyncTimestamp(pk.createdAt))}${pk.backedUp ? ' · Synchronisiert' : ''}</small>
            </div>
            <button type="button" class="sync-remove-btn" data-sync-remove-passkey="${escapeHtml(pk.credentialId)}" ${state.busy ? 'disabled' : ''} aria-label="Passkey entfernen">Entfernen</button>
          </li>`).join('')}</ul>`
      : '<p class="sync-note">Noch kein Passkey hinterlegt.</p>';

    const codeSectionHtml = state.activeSyncCode
      ? `<div class="sync-pair-grid">
          <div class="sync-qr-wrap">${qrHtml}</div>
          <div class="sync-pair-details">
            <span class="sync-code-label">Dein 4-Wort-Sync-Code</span>
            <code class="sync-code-pill" id="syncCodeDisplay">${escapeHtml(state.activeSyncCode)}</code>
            <div class="sync-mini-actions">
              <button type="button" class="secondary sync-btn-sm" data-sync-action="copy-code">Code kopieren</button>
              <button type="button" class="secondary sync-btn-sm" data-sync-action="copy-link">Link kopieren</button>
            </div>
            <p class="sync-note">Bewahre diesen Code sicher auf. Er dient als Schlüssel für Zweitgeräte und zur Wiederherstellung.</p>
          </div>
        </div>`
      : `<p class="sync-hint">Aus Sicherheitsgründen wird der Sync-Code auf dem Server nur verschlüsselt (gehasht) gespeichert. Erzeuge jederzeit einen neuen QR- &amp; 4-Wort-Code, um ein weiteres Gerät zu koppeln.</p>`;

    const deleteControlsHtml = state.confirmDelete
      ? `<div class="sync-danger-confirm">
          <p><strong>Wirklich alle Sync-Daten vom Server löschen?</strong> Verbundene Geräte werden abgemeldet; deine lokalen Spielstände in diesem Browser bleiben erhalten.</p>
          <div class="sync-actions">
            <button type="button" class="secondary sync-btn-sm" data-sync-action="cancel-delete" ${state.busy ? 'disabled' : ''}>Abbrechen</button>
            <button type="button" class="confirm-danger sync-btn-sm" data-sync-action="confirm-delete" ${state.busy ? 'disabled' : ''}>Endgültig vom Server löschen</button>
          </div>
        </div>`
      : `<div class="sync-actions">
          <button type="button" class="secondary sync-btn-sm" data-sync-action="disconnect" ${state.busy ? 'disabled' : ''}>Dieses Gerät trennen</button>
          <button type="button" class="sync-danger-link" data-sync-action="ask-delete" ${state.busy ? 'disabled' : ''}>Alle Sync-Daten vom Server löschen</button>
        </div>`;

    body.innerHTML = `
      <div class="sync-active-bar">
        <div>
          <span class="sync-pill-ok">Online-Sicherung &amp; Sync aktiv</span>
          <small>Letzter Abgleich: ${escapeHtml(formatSyncTimestamp(state.lastSyncAt))}</small>
        </div>
        <button type="button" class="secondary sync-btn-sm" data-sync-action="sync-now" ${state.busy ? 'disabled' : ''}>Jetzt abgleichen</button>
      </div>
      ${statusHtml}
      ${passkeyPromptHtml}
      <div class="sync-card">
        <div class="sync-card-head">
          <h3>Weiteres Gerät verbinden (QR &amp; Code)</h3>
          <button type="button" class="sync-link-btn" data-sync-action="rotate-code" ${state.busy ? 'disabled' : ''}>${state.activeSyncCode ? 'Neuen Code erzeugen' : 'QR- & Sync-Code erzeugen'}</button>
        </div>
        ${codeSectionHtml}
      </div>
      <div class="sync-card">
        <div class="sync-card-head">
          <h3>Passkeys (${state.passkeys.length})</h3>
          ${passkeyOk ? `<button type="button" class="sync-link-btn" data-sync-action="register-passkey" ${state.busy ? 'disabled' : ''}>+ Passkey hinzufügen</button>` : ''}
        </div>
        ${passkeyListHtml}
      </div>
      <div class="sync-card sync-card-muted">
        <h3>Kontrolle &amp; Datenschutz</h3>
        ${deleteControlsHtml}
      </div>
    `;
  }

  function openDialog() {
    if (!dialog) return;
    onPauseGame?.();
    state.confirmDelete = false;
    renderDialog();
    const body = dialog.querySelector('.dialog-body');
    if (body) body.scrollTop = 0;
    if (!dialog.open) dialog.showModal();
  }

  function bindDialogEvents() {
    if (!dialog) return;

    dialog.addEventListener('close', () => {
      state.confirmDelete = false;
      onResumeGame?.();
    });

    dialog.addEventListener('click', (event) => {
      const actionBtn = event.target.closest('[data-sync-action]');
      if (actionBtn) {
        const action = actionBtn.dataset.syncAction;
        if (action === 'register-passkey') registerPasskey();
        else if (action === 'login-passkey') loginWithPasskey();
        else if (action === 'create-code') createCodeOnlyProfile();
        else if (action === 'sync-now') syncNow({ silent: false });
        else if (action === 'rotate-code') rotateSyncCode();
        else if (action === 'copy-code' && state.activeSyncCode) {
          copyText(state.activeSyncCode, 'Sync-Code in die Zwischenablage kopiert.');
        } else if (action === 'copy-link' && state.activeSyncCode) {
          const url = `${window.location.origin}/?sync=${encodeURIComponent(state.activeSyncCode)}`;
          copyText(url, 'Verbindungs-Link in die Zwischenablage kopiert.');
        } else if (action === 'disconnect') disconnectDevice();
        else if (action === 'ask-delete') {
          state.confirmDelete = true;
          renderDialog();
        } else if (action === 'cancel-delete') {
          state.confirmDelete = false;
          renderDialog();
        } else if (action === 'confirm-delete') deleteServerProfile();
        return;
      }

      const removeBtn = event.target.closest('[data-sync-remove-passkey]');
      if (removeBtn) {
        const credId = removeBtn.dataset.syncRemovePasskey;
        if (credId) removePasskey(credId);
      }
    });

    dialog.addEventListener('submit', (event) => {
      const form = event.target.closest('[data-sync-form="connect-code"]');
      if (!form) return;
      event.preventDefault();
      const input = form.querySelector('input[name="code"]');
      connectWithCode(input?.value ?? '');
    });
  }

  async function init() {
    bindDialogEvents();
    triggerBtn?.addEventListener('click', openDialog);
    statsBtnEl?.addEventListener('click', openDialog);

    // Handle QR-link auto-pairing (`/?sync=wort-wort-wort-wort`)
    const params = new URLSearchParams(window.location.search);
    const urlSyncCode = params.get('sync');
    if (urlSyncCode) {
      params.delete('sync');
      const nextSearch = params.toString();
      const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', cleanUrl);
      openDialog();
      await connectWithCode(urlSyncCode);
      return;
    }

    // Check existing session silently
    try {
      const res = await syncFetch('/api/sync/session');
      if (res.ok && res.data?.authenticated) {
        state.authenticated = true;
        state.profileId = res.data.profileId ?? null;
        state.lastSyncAt = res.data.lastSyncAt ?? null;
        state.passkeys = res.data.passkeys ?? [];
        updateIndicators();
        await syncNow({ silent: true });
      } else {
        updateIndicators();
      }
    } catch {
      updateIndicators();
    }

    window.addEventListener('online', () => {
      if (state.authenticated) syncNow({ silent: true });
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.authenticated && Date.now() - state.lastPullMs > LAST_SYNC_PULL_THROTTLE_MS) {
        syncNow({ silent: true });
      }
    });
  }

  return {
    init,
    openDialog,
    schedulePush,
    syncNow,
    isAuthenticated: () => state.authenticated,
  };
}
