import crypto from 'node:crypto';
import express from 'express';
import { hashSessionToken, parseCookies } from './admin-auth.js';
import {
  SUPPORTED_COSE_ALGS,
  base64urlEncode,
  resolveRpContext,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from './webauthn.js';
import { isValidSyncStateKey, normalizeSyncCode } from '../src/shared/sync-merge.js';

export const SYNC_COOKIE_NAME = 'giemsa_sync_session';

const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days rolling
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 12;
const MAX_STATES_PER_PUSH = 2500;

// 256 unambiguous lowercase ASCII German nature & puzzle words (no umlauts/ß).
export const SYNC_WORDLIST = [
  'abend', 'acker', 'adler', 'ahorn', 'alge', 'alpe', 'amsel', 'anker',
  'apfel', 'arche', 'aster', 'bach', 'bahn', 'ball', 'bambus', 'bank',
  'beere', 'berg', 'biber', 'biene', 'birke', 'birne', 'blatt', 'blau',
  'blick', 'blitz', 'blume', 'bogen', 'boot', 'bucht', 'buche', 'burg',
  'dachs', 'dampf', 'dach', 'deich', 'delfin', 'distel', 'dohle', 'dorf',
  'dorn', 'drossel', 'duft', 'ebbe', 'echo', 'eiche', 'eichhorn', 'eimer',
  'eisen', 'elch', 'elster', 'ente', 'erbe', 'erde', 'erle', 'esche',
  'eule', 'faden', 'fahne', 'falke', 'farm', 'farn', 'feder', 'feige',
  'feld', 'fels', 'fenster', 'ferne', 'feuer', 'fichte', 'fink', 'fisch',
  'flamme', 'flieder', 'flosse', 'flotte', 'flügel', 'fluss', 'flut', 'fohre',
  'forst', 'frosch', 'frost', 'frucht', 'fuchs', 'funke', 'furche', 'gabel',
  'gans', 'garten', 'gasse', 'gecko', 'geige', 'ginster', 'gipfel', 'glanz',
  'glas', 'gleis', 'glocke', 'glut', 'gold', 'gras', 'grat', 'greif',
  'grube', 'grund', 'gurt', 'hafen', 'hafer', 'hagel', 'hahn', 'hain',
  'halm', 'hammer', 'hang', 'harfe', 'hase', 'haus', 'hecht', 'hecke',
  'heide', 'heim', 'helm', 'herbst', 'herd', 'hirsch', 'hirse', 'hobel',
  'hof', 'holz', 'honig', 'hopfen', 'horn', 'horst', 'hummel', 'hund',
  'igel', 'imker', 'insel', 'iris', 'jacht', 'jade', 'jager', 'jaspis',
  'kabel', 'kafer', 'kahn', 'kamm', 'kanal', 'kanu', 'karpfen', 'karte',
  'kastanie', 'kater', 'katze', 'kegel', 'kelch', 'kern', 'kerze', 'kessel',
  'kette', 'kiefer', 'kies', 'kiesel', 'kirsche', 'kiste', 'klang', 'klee',
  'klippe', 'knospe', 'knoten', 'kobold', 'kohle', 'komet', 'kompass', 'koralle',
  'korb', 'korn', 'kran', 'kranich', 'kraut', 'krebs', 'kreide', 'kreis',
  'kresse', 'krone', 'krug', 'kugel', 'kupfer', 'kuppe', 'kurve', 'kuste',
  'lachs', 'lager', 'lamm', 'lampe', 'land', 'lanze', 'larche', 'laterne',
  'laub', 'lauch', 'lehm', 'leiter', 'lerche', 'licht', 'lilie', 'linde',
  'linie', 'linse', 'lippe', 'luchs', 'luft', 'lupe', 'marder', 'markt',
  'mast', 'mauer', 'maus', 'meer', 'mehl', 'meise', 'melone', 'minze',
  'mistel', 'mohn', 'molch', 'mond', 'moor', 'moos', 'morgen', 'motte',
  'mowe', 'muschel', 'myrte', 'nadel', 'nebel', 'nelke', 'nest', 'netz',
  'nuss', 'oase', 'obst', 'ofen', 'olive', 'opal', 'orchidee', 'otter',
].map((w) => w.replaceAll('ü', 'ue'));

export function generateSyncCode() {
  const words = [];
  for (let i = 0; i < 4; i += 1) {
    words.push(SYNC_WORDLIST[crypto.randomInt(0, SYNC_WORDLIST.length)]);
  }
  return words.join('-');
}

export function hashSyncCode(normalizedCode) {
  return crypto.createHash('sha256').update(`giemsa-sync-v1:${normalizedCode}`).digest('hex');
}

function isSecureRequest(request) {
  const forwardedProto = String(request.get('x-forwarded-proto') ?? '').split(',')[0].trim().toLowerCase();
  return request.secure || forwardedProto === 'https';
}

function setSyncSessionCookie(response, request, token) {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SYNC_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isSecureRequest(request)) parts.push('Secure');
  response.setHeader('Set-Cookie', parts.join('; '));
}

function clearSyncSessionCookie(response, request) {
  const parts = [
    `${SYNC_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecureRequest(request)) parts.push('Secure');
  response.setHeader('Set-Cookie', parts.join('; '));
}

function formatPasskeyPublic(passkey) {
  return {
    credentialId: passkey.credentialId,
    name: passkey.name,
    backedUp: passkey.backedUp,
    createdAt: passkey.createdAt,
    lastUsedAt: passkey.lastUsedAt,
  };
}

function defaultPasskeyName(userAgent = '') {
  const ua = String(userAgent);
  if (/iPhone/i.test(ua)) return 'iPhone Passkey';
  if (/iPad/i.test(ua)) return 'iPad Passkey';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac Passkey';
  if (/Android/i.test(ua)) return 'Android Passkey';
  if (/Windows/i.test(ua)) return 'Windows Passkey';
  if (/Linux/i.test(ua)) return 'Linux Passkey';
  return 'Passkey';
}

export function createSyncRouter({ store, now = () => Date.now() } = {}) {
  const router = express.Router();
  router.use(express.json({ limit: '512kb' }));

  const challenges = new Map();
  const codeFailures = new Map();

  function pruneChallenges() {
    const current = now();
    for (const [key, entry] of challenges.entries()) {
      if (current >= entry.expiresAt) challenges.delete(key);
    }
  }

  function createChallenge(payload) {
    pruneChallenges();
    const challenge = base64urlEncode(crypto.randomBytes(32));
    challenges.set(challenge, {
      ...payload,
      expiresAt: now() + CHALLENGE_TTL_MS,
    });
    return challenge;
  }

  function consumeChallenge(challenge, expectedPurpose) {
    pruneChallenges();
    if (typeof challenge !== 'string' || !challenge) return null;
    const entry = challenges.get(challenge);
    if (!entry) return null;
    challenges.delete(challenge);
    if (entry.purpose !== expectedPurpose || now() >= entry.expiresAt) return null;
    return entry;
  }

  function checkCodeRateLimit(ip) {
    const current = now();
    const entry = codeFailures.get(ip);
    if (!entry) return true;
    if (current - entry.windowStart >= RATE_WINDOW_MS) {
      codeFailures.delete(ip);
      return true;
    }
    return entry.count < MAX_CODE_ATTEMPTS;
  }

  function recordCodeFailure(ip) {
    const current = now();
    const entry = codeFailures.get(ip);
    if (!entry || current - entry.windowStart >= RATE_WINDOW_MS) {
      codeFailures.set(ip, { count: 1, windowStart: current });
      return;
    }
    entry.count += 1;
  }

  function clearCodeFailures(ip) {
    codeFailures.delete(ip);
  }

  function getSessionContext(request) {
    const cookies = parseCookies(request.headers.cookie);
    const token = cookies[SYNC_COOKIE_NAME];
    if (!token) return null;
    const tokenHash = hashSessionToken(token);
    const rollingExpires = new Date(now() + SESSION_TTL_MS).toISOString();
    const session = store.validateSyncSession(tokenHash, rollingExpires);
    if (!session) return null;
    const profile = store.getSyncProfileById(session.profileId);
    if (!profile) {
      store.deleteSyncSession(tokenHash);
      return null;
    }
    return { session, profile };
  }

  function issueSession(response, request, profileId) {
    const token = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashSessionToken(token);
    const expiresAt = new Date(now() + SESSION_TTL_MS).toISOString();
    store.createSyncSession({ tokenHash, profileId, expiresAt });
    setSyncSessionCookie(response, request, token);
    return { expiresAt };
  }

  function createUniqueSyncCode() {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = generateSyncCode();
      const codeHash = hashSyncCode(code);
      if (!store.getSyncProfileByCodeHash(codeHash)) {
        return { code, codeHash };
      }
    }
    throw new Error('Could not generate unique sync code');
  }

  // CSRF check for mutating requests
  router.use((request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    if (request.method !== 'GET' && request.method !== 'HEAD' && request.method !== 'OPTIONS') {
      if (request.get('x-requested-with') !== 'fetch') {
        return response.status(403).json({ error: 'Ungültige Anfrage-Herkunft.' });
      }
    }
    return next();
  });

  router.get('/session', (request, response) => {
    const ctx = getSessionContext(request);
    if (!ctx) {
      return response.status(200).json({ authenticated: false });
    }
    const passkeys = store.listSyncPasskeys(ctx.profile.id).map(formatPasskeyPublic);
    return response.status(200).json({
      authenticated: true,
      profileId: ctx.profile.id,
      lastSyncAt: ctx.profile.lastSyncAt,
      passkeysCount: passkeys.length,
      passkeys,
    });
  });

  // Passkey registration options (starts a new profile OR adds a passkey to the active profile)
  router.post('/passkey/register/options', (request, response) => {
    const ctx = getSessionContext(request);
    const { rpId, origin } = resolveRpContext(request);
    const isNewProfile = !ctx;
    const profileId = ctx ? ctx.profile.id : crypto.randomUUID();
    const existingPasskeys = ctx ? store.listSyncPasskeys(profileId) : [];

    const challenge = createChallenge({
      purpose: 'register',
      rpId,
      origin,
      profileId,
      isNewProfile,
    });

    return response.status(200).json({
      challenge,
      rp: { name: 'Giemsa Rätsel', id: rpId },
      user: {
        id: base64urlEncode(Buffer.from(profileId, 'utf8')),
        name: `giemsa-${profileId.slice(0, 8)}`,
        displayName: 'Giemsa Spielstand',
      },
      pubKeyCredParams: SUPPORTED_COSE_ALGS,
      timeout: 60_000,
      attestation: 'none',
      excludeCredentials: existingPasskeys.map((pk) => ({
        id: pk.credentialId,
        type: 'public-key',
        transports: pk.transports,
      })),
      authenticatorSelection: {
        residentKey: 'required',
        requireResidentKey: true,
        userVerification: 'preferred',
      },
    });
  });

  router.post('/passkey/register/verify', (request, response) => {
    const { challenge, credential, name } = request.body ?? {};
    const entry = consumeChallenge(challenge, 'register');
    if (!entry) {
      return response.status(400).json({ error: 'Registrierungs-Anfrage abgelaufen. Bitte erneut versuchen.' });
    }

    const verification = verifyRegistrationResponse({
      credential,
      expectedChallenge: challenge,
      expectedOrigin: entry.origin,
      expectedRpId: entry.rpId,
    });

    if (!verification.ok) {
      return response.status(400).json({ error: verification.error });
    }

    if (store.getSyncPasskey(verification.credentialId)) {
      return response.status(409).json({ error: 'Dieser Passkey ist bereits mit einem Spielstand verknüpft.' });
    }

    let syncCode = null;
    if (entry.isNewProfile) {
      const generated = createUniqueSyncCode();
      syncCode = generated.code;
      store.createSyncProfile({ id: entry.profileId, codeHash: generated.codeHash });
    } else if (!store.getSyncProfileById(entry.profileId)) {
      return response.status(404).json({ error: 'Sync-Profil wurde nicht gefunden.' });
    }

    const passkeyName = String(name ?? '').trim().slice(0, 80) || defaultPasskeyName(request.get('user-agent'));
    store.createSyncPasskey({
      credentialId: verification.credentialId,
      profileId: entry.profileId,
      name: passkeyName,
      publicKeyPem: verification.publicKeyPem,
      algorithm: verification.algorithm,
      signCount: verification.signCount,
      transports: verification.transports,
      backedUp: verification.backedUp,
    });

    if (entry.isNewProfile) {
      issueSession(response, request, entry.profileId);
    }

    const passkeys = store.listSyncPasskeys(entry.profileId).map(formatPasskeyPublic);
    return response.status(201).json({
      authenticated: true,
      profileId: entry.profileId,
      isNewProfile: entry.isNewProfile,
      ...(syncCode ? { syncCode } : {}),
      passkeysCount: passkeys.length,
      passkeys,
    });
  });

  // Passkey login options (discoverable / resident credentials — no username or email needed)
  router.post('/passkey/login/options', (request, response) => {
    const { rpId, origin } = resolveRpContext(request);
    const challenge = createChallenge({
      purpose: 'login',
      rpId,
      origin,
    });
    return response.status(200).json({
      challenge,
      rpId,
      timeout: 60_000,
      userVerification: 'preferred',
      allowCredentials: [],
    });
  });

  router.post('/passkey/login/verify', (request, response) => {
    const { challenge, credential } = request.body ?? {};
    const entry = consumeChallenge(challenge, 'login');
    if (!entry) {
      return response.status(401).json({ error: 'Anmelde-Anfrage abgelaufen. Bitte erneut versuchen.' });
    }

    const credentialId = typeof credential?.id === 'string' ? credential.id : '';
    const storedPasskey = credentialId ? store.getSyncPasskey(credentialId) : null;
    if (!storedPasskey) {
      return response.status(401).json({ error: 'Zu diesem Passkey wurde kein gespeicherter Spielstand gefunden.' });
    }

    const verification = verifyAuthenticationResponse({
      credential,
      expectedChallenge: challenge,
      expectedOrigin: entry.origin,
      expectedRpId: entry.rpId,
      storedPasskey,
    });

    if (!verification.ok) {
      return response.status(401).json({ error: verification.error });
    }

    store.updateSyncPasskeyUsage(storedPasskey.credentialId, verification.newSignCount, verification.backedUp);
    issueSession(response, request, storedPasskey.profileId);

    const profile = store.getSyncProfileById(storedPasskey.profileId);
    const passkeys = store.listSyncPasskeys(storedPasskey.profileId).map(formatPasskeyPublic);
    return response.status(200).json({
      authenticated: true,
      profileId: storedPasskey.profileId,
      lastSyncAt: profile?.lastSyncAt ?? null,
      passkeysCount: passkeys.length,
      passkeys,
    });
  });

  // Code-only profile creation (fallback for devices/browsers without Passkey support)
  router.post('/code/create', (request, response) => {
    const profileId = crypto.randomUUID();
    const { code, codeHash } = createUniqueSyncCode();
    const profile = store.createSyncProfile({ id: profileId, codeHash });
    issueSession(response, request, profileId);
    return response.status(201).json({
      authenticated: true,
      profileId,
      syncCode: code,
      lastSyncAt: profile.lastSyncAt,
      passkeysCount: 0,
      passkeys: [],
    });
  });

  // Connect device via 4-word Sync-Code (Option 5)
  router.post('/code/connect', (request, response) => {
    const ip = request.ip || 'unknown';
    if (!checkCodeRateLimit(ip)) {
      return response.status(429).json({
        error: 'Zu viele ungültige Versuche. Bitte warte 15 Minuten.',
      });
    }

    const normalized = normalizeSyncCode(request.body?.code);
    if (!normalized) {
      recordCodeFailure(ip);
      return response.status(400).json({
        error: 'Bitte gib einen gültigen 4-Wort-Code ein (z. B. fuchs-fluss-laterne-mond).',
      });
    }

    const codeHash = hashSyncCode(normalized);
    const profile = store.getSyncProfileByCodeHash(codeHash);
    if (!profile) {
      recordCodeFailure(ip);
      return response.status(401).json({
        error: 'Dieser Sync-Code wurde nicht gefunden. Bitte prüfe die Schreibweise.',
      });
    }

    clearCodeFailures(ip);
    issueSession(response, request, profile.id);
    const passkeys = store.listSyncPasskeys(profile.id).map(formatPasskeyPublic);
    return response.status(200).json({
      authenticated: true,
      profileId: profile.id,
      lastSyncAt: profile.lastSyncAt,
      passkeysCount: passkeys.length,
      passkeys,
    });
  });

  router.post('/logout', (request, response) => {
    const cookies = parseCookies(request.headers.cookie);
    const token = cookies[SYNC_COOKIE_NAME];
    if (token) {
      store.deleteSyncSession(hashSessionToken(token));
    }
    clearSyncSessionCookie(response, request);
    return response.status(200).json({ authenticated: false });
  });

  // Authenticated endpoints below
  function requireSyncAuth(request, response, next) {
    const ctx = getSessionContext(request);
    if (!ctx) {
      return response.status(401).json({ error: 'Keine aktive Sync-Sitzung.' });
    }
    request.syncContext = ctx;
    return next();
  }

  router.post('/code/rotate', requireSyncAuth, (request, response) => {
    const { profile } = request.syncContext;
    const { code, codeHash } = createUniqueSyncCode();
    store.rotateSyncProfileCode(profile.id, codeHash);
    return response.status(200).json({ syncCode: code });
  });

  router.delete('/passkey/:credentialId', requireSyncAuth, (request, response) => {
    const { profile } = request.syncContext;
    const credentialId = String(request.params.credentialId ?? '');
    if (!credentialId) {
      return response.status(400).json({ error: 'Ungültige Passkey-ID.' });
    }
    const deleted = store.deleteSyncPasskey(profile.id, credentialId);
    if (!deleted) {
      return response.status(404).json({ error: 'Passkey nicht gefunden.' });
    }
    const passkeys = store.listSyncPasskeys(profile.id).map(formatPasskeyPublic);
    return response.status(200).json({ passkeysCount: passkeys.length, passkeys });
  });

  router.get('/pull', requireSyncAuth, (request, response) => {
    const { profile } = request.syncContext;
    const states = store.getSyncStates(profile.id);
    return response.status(200).json({
      states,
      lastSyncAt: profile.lastSyncAt,
    });
  });

  router.post('/push', requireSyncAuth, (request, response) => {
    const { profile } = request.syncContext;
    const incoming = request.body?.states;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      return response.status(400).json({ error: 'Ungültige Spielstandsdaten.' });
    }
    const keys = Object.keys(incoming);
    if (keys.length > MAX_STATES_PER_PUSH) {
      return response.status(413).json({ error: 'Zu viele Spielstände in einer Anfrage.' });
    }

    const filtered = {};
    for (const key of keys) {
      if (isValidSyncStateKey(key)) filtered[key] = incoming[key];
    }

    const result = store.mergeAndUpsertSyncStates(profile.id, filtered);
    return response.status(200).json({
      states: result.states,
      lastSyncAt: result.lastSyncAt,
      changedCount: result.changedCount,
    });
  });

  router.delete('/profile', requireSyncAuth, (request, response) => {
    const { profile } = request.syncContext;
    store.deleteSyncProfile(profile.id);
    clearSyncSessionCookie(response, request);
    return response.status(200).json({ deleted: true, authenticated: false });
  });

  return router;
}
