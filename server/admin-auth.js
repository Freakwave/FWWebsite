import crypto from 'node:crypto';

export const ADMIN_COOKIE_NAME = 'giemsa_admin_session';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 5;

export function hashPassword(password, salt = crypto.randomBytes(16)) {
  const derived = crypto.scryptSync(password, salt, 64);
  return `scrypt:${salt.toString('hex')}:${derived.toString('hex')}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = Buffer.from(parts[1], 'hex');
  const expected = Buffer.from(parts[2], 'hex');
  if (!salt.length || expected.length !== 64) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(derived, expected);
}

export function decodeBase32(input) {
  const cleaned = String(input ?? '').toUpperCase().replace(/[\s=-]+/g, '');
  if (!cleaned) return Buffer.alloc(0);
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of cleaned) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) return null;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpCode(secretBase32, timestampMs = Date.now(), stepSeconds = 30) {
  const key = decodeBase32(secretBase32);
  if (!key || !key.length) return null;
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = (
    ((hmac[offset] & 0x7f) << 24)
    | ((hmac[offset + 1] & 0xff) << 16)
    | ((hmac[offset + 2] & 0xff) << 8)
    | (hmac[offset + 3] & 0xff)
  ) % 1_000_000;
  return String(code).padStart(6, '0');
}

export function verifyTotp(code, secretBase32, timestampMs = Date.now()) {
  const normalized = String(code ?? '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  for (const offsetSteps of [-1, 0, 1]) {
    const candidate = generateTotpCode(secretBase32, timestampMs + offsetSteps * 30_000);
    if (!candidate) return false;
    if (crypto.timingSafeEqual(Buffer.from(normalized), Buffer.from(candidate))) {
      return true;
    }
  }
  return false;
}

export function hashSessionToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function parseCookies(headerValue) {
  const cookies = {};
  if (!headerValue) return cookies;
  for (const part of String(headerValue).split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const val = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function createAdminAuth({
  store,
  passwordHash = process.env.ADMIN_PASSWORD_HASH,
  password = process.env.ADMIN_PASSWORD,
  totpSecret = process.env.ADMIN_TOTP_SECRET,
  sessionTtlMinutes = Number.parseInt(process.env.ADMIN_SESSION_TTL_MINUTES ?? '120', 10),
  now = () => Date.now(),
} = {}) {
  const effectiveHash = passwordHash
    ? passwordHash.trim()
    : (password ? hashPassword(password) : '');
  const effectiveTotp = totpSecret ? totpSecret.trim() : '';
  const ttlMs = Math.max(5, Number.isFinite(sessionTtlMinutes) ? sessionTtlMinutes : 120) * 60_000;

  const loginFailures = new Map();
  const passkeyChallenges = new Map();
  const CHALLENGE_TTL_MS = 5 * 60 * 1000;

  function pruneChallenges() {
    const current = now();
    for (const [challenge, entry] of passkeyChallenges.entries()) {
      if (current >= entry.expiresAt) passkeyChallenges.delete(challenge);
    }
  }

  function createPasskeyChallenge(kind, { rpId, origin }) {
    pruneChallenges();
    const challenge = crypto.randomBytes(32)
      .toString('base64')
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/g, '');
    passkeyChallenges.set(challenge, {
      kind,
      rpId,
      origin,
      expiresAt: now() + CHALLENGE_TTL_MS,
    });
    return challenge;
  }

  function consumePasskeyChallenge(challenge, expectedKind) {
    pruneChallenges();
    if (typeof challenge !== 'string' || !challenge) return null;
    const entry = passkeyChallenges.get(challenge);
    if (!entry) return null;
    passkeyChallenges.delete(challenge);
    if (entry.kind !== expectedKind || now() >= entry.expiresAt) return null;
    return entry;
  }

  function isConfigured() {
    return Boolean(effectiveHash);
  }

  function isTotpRequired() {
    return Boolean(effectiveTotp);
  }

  function checkRateLimit(ip) {
    const current = now();
    const recent = (loginFailures.get(ip) ?? []).filter((ts) => current - ts < LOGIN_WINDOW_MS);
    if (recent.length) loginFailures.set(ip, recent);
    else loginFailures.delete(ip);
    return recent.length < MAX_LOGIN_FAILURES;
  }

  function recordFailure(ip) {
    const current = now();
    const recent = (loginFailures.get(ip) ?? []).filter((ts) => current - ts < LOGIN_WINDOW_MS);
    recent.push(current);
    loginFailures.set(ip, recent);
  }

  function clearFailures(ip) {
    loginFailures.delete(ip);
  }

  function setSessionCookie(response, request, token) {
    const isSecure = request.secure || request.get('x-forwarded-proto') === 'https';
    const maxAgeSec = Math.floor(ttlMs / 1000);
    const parts = [
      `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Strict',
      `Max-Age=${maxAgeSec}`,
    ];
    if (isSecure) parts.push('Secure');
    response.setHeader('Set-Cookie', parts.join('; '));
  }

  function clearSessionCookie(response, request) {
    const isSecure = request.secure || request.get('x-forwarded-proto') === 'https';
    const parts = [
      `${ADMIN_COOKIE_NAME}=`,
      'Path=/',
      'HttpOnly',
      'SameSite=Strict',
      'Max-Age=0',
    ];
    if (isSecure) parts.push('Secure');
    response.setHeader('Set-Cookie', parts.join('; '));
  }

  function getSessionFromRequest(request) {
    const cookies = parseCookies(request.get('cookie'));
    const token = cookies[ADMIN_COOKIE_NAME];
    if (!token) return null;
    const tokenHash = hashSessionToken(token);
    const session = store.validateSession(tokenHash);
    if (!session) return null;
    return { tokenHash, ...session };
  }

  function requireCsrf(request, response, next) {
    const method = request.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return next();
    }
    const requestedWith = request.get('x-requested-with');
    const origin = request.get('origin');
    const host = request.get('host');
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return response.status(403).json({ error: 'Ungültige Anfragequelle.' });
        }
      } catch {
        return response.status(403).json({ error: 'Ungültige Anfragequelle.' });
      }
    }
    if (requestedWith !== 'fetch' && !origin) {
      return response.status(403).json({ error: 'CSRF-Schutz: fehlender Header.' });
    }
    return next();
  }

  function requireAdmin(request, response, next) {
    if (!isConfigured()) {
      return response.status(503).json({ error: 'Admin-Zugang ist auf diesem Server nicht konfiguriert.' });
    }
    const session = getSessionFromRequest(request);
    if (!session) {
      return response.status(401).json({ error: 'Anmeldung erforderlich.' });
    }
    request.adminSession = session;
    return next();
  }

  function createSessionForAdmin(ip, auditAction = 'login.success', auditDetails = {}) {
    clearFailures(ip);
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(token);
    const session = store.createSession(tokenHash, ttlMs);
    store.recordAudit({ action: auditAction, actor: 'admin', target: 'admin', details: auditDetails });
    return { token, session };
  }

  function authenticate({ password: candidatePassword, totpCode, ip }) {
    if (!isConfigured()) {
      return { ok: false, status: 503, error: 'Admin-Zugang ist auf diesem Server nicht konfiguriert.' };
    }
    if (!checkRateLimit(ip)) {
      store.recordAudit({ action: 'login.rate_limited', actor: 'anonymous', target: 'admin' });
      return { ok: false, status: 429, error: 'Zu viele fehlgeschlagene Anmeldeversuche. Bitte warte 15 Minuten.' };
    }
    const passwordOk = verifyPassword(candidatePassword ?? '', effectiveHash);
    const totpOk = !effectiveTotp || verifyTotp(totpCode ?? '', effectiveTotp, now());
    if (!passwordOk || !totpOk) {
      recordFailure(ip);
      store.recordAudit({
        action: 'login.failed',
        actor: 'anonymous',
        target: 'admin',
        details: { reason: !passwordOk ? 'password' : 'totp' },
      });
      return {
        ok: false,
        status: 401,
        error: effectiveTotp ? 'Passwort oder 2FA-Code ungültig.' : 'Passwort ungültig.',
      };
    }

    const { token, session } = createSessionForAdmin(ip, 'login.success');
    return { ok: true, token, session };
  }

  return {
    isConfigured,
    isTotpRequired,
    checkRateLimit,
    recordFailure,
    clearFailures,
    createPasskeyChallenge,
    consumePasskeyChallenge,
    createSessionForAdmin,
    getSessionFromRequest,
    setSessionCookie,
    clearSessionCookie,
    requireCsrf,
    requireAdmin,
    authenticate,
  };
}
