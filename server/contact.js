import crypto from 'node:crypto';
import express from 'express';
import nodemailer from 'nodemailer';
import { CappedMap, createChallenge, verifySolution } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';

const DEFAULT_TO_EMAIL = 'eric.giemsa@gmail.com';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 254;
const MIN_MESSAGE_LENGTH = 5;
const MAX_MESSAGE_LENGTH = 5000;
const CHALLENGE_TTL_MS = 10 * 60 * 1000;
const DEFAULT_MIN_SUBMIT_DELAY_MS = 2500;
const DEFAULT_RATE_LIMIT_MAX = 5;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const DEFAULT_CHALLENGE_RATE_LIMIT_MAX = 30;
const DEFAULT_PBKDF2_COST = 5000;

function sanitizeHeaderValue(value) {
  return String(value).replace(/[\r\n]+/g, ' ').trim();
}

function parseAltchaPayload(rawPayload) {
  if (typeof rawPayload !== 'string' || rawPayload.length === 0 || rawPayload.length > 16384) {
    return null;
  }
  try {
    const decoded = Buffer.from(rawPayload, 'base64').toString('utf8');
    const parsed = JSON.parse(decoded);
    if (
      !parsed
      || typeof parsed !== 'object'
      || !parsed.challenge
      || typeof parsed.challenge !== 'object'
      || !parsed.solution
      || typeof parsed.solution !== 'object'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function createSmtpSender() {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) {
    return null;
  }

  const port = Number.parseInt(process.env.SMTP_PORT ?? '587', 10);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user && pass ? { user, pass } : undefined,
  });

  return async (mailOptions) => {
    await transporter.sendMail(mailOptions);
  };
}

function createRateLimiter({ max, windowMs }) {
  const hits = new Map();

  return (key) => {
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((timestamp) => now - timestamp < windowMs);
    if (recent.length >= max) {
      hits.set(key, recent);
      return false;
    }
    recent.push(now);
    hits.set(key, recent);

    if (hits.size > 1000) {
      for (const [entryKey, timestamps] of hits) {
        const alive = timestamps.filter((timestamp) => now - timestamp < windowMs);
        if (alive.length === 0) {
          hits.delete(entryKey);
        } else {
          hits.set(entryKey, alive);
        }
      }
    }

    return true;
  };
}

export function createContactRouter(options = {}) {
  const router = express.Router();

  const toEmail = options.toEmail ?? process.env.CONTACT_TO_EMAIL?.trim() ?? DEFAULT_TO_EMAIL;
  const fromEmail = options.fromEmail
    ?? process.env.CONTACT_FROM_EMAIL?.trim()
    ?? process.env.SMTP_USER?.trim()
    ?? 'no-reply@giemsa.local';

  const hmacSecret = options.hmacSecret
    ?? process.env.ALTCHA_HMAC_SECRET?.trim()
    ?? crypto.randomBytes(32).toString('hex');

  const challengeCost = options.challengeCost ?? DEFAULT_PBKDF2_COST;
  const minSubmitDelayMs = options.minSubmitDelayMs ?? DEFAULT_MIN_SUBMIT_DELAY_MS;
  const rateLimitMax = options.rateLimitMax ?? DEFAULT_RATE_LIMIT_MAX;
  const rateLimitWindowMs = options.rateLimitWindowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS;
  const sendMail = options.sendMail === undefined ? createSmtpSender() : options.sendMail;

  const usedSignatures = new CappedMap(5000);
  const checkRateLimit = createRateLimiter({ max: rateLimitMax, windowMs: rateLimitWindowMs });
  const checkChallengeRateLimit = createRateLimiter({
    max: options.challengeRateLimitMax ?? DEFAULT_CHALLENGE_RATE_LIMIT_MAX,
    windowMs: rateLimitWindowMs,
  });

  router.get('/altcha/challenge', async (request, response, next) => {
    const clientIp = request.ip || request.socket?.remoteAddress || 'unknown';
    if (!checkChallengeRateLimit(clientIp)) {
      return response.status(429).json({
        error: 'Zu viele Anfragen. Bitte warte einen Moment und versuche es erneut.',
      });
    }
    try {
      const challenge = await createChallenge({
        algorithm: 'PBKDF2/SHA-256',
        cost: challengeCost,
        keyLength: 32,
        keyPrefix: '00',
        deriveKey,
        hmacSignatureSecret: hmacSecret,
        expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
        data: { issuedAt: Date.now() },
      });

      response.setHeader('Cache-Control', 'no-store');
      response.status(200).json(challenge);
    } catch (error) {
      next(error);
    }
  });

  router.post('/contact', express.json({ limit: '32kb' }), async (request, response) => {
    const body = request.body;
    if (!body || typeof body !== 'object') {
      return response.status(400).json({ error: 'Ungültige Anfrage.' });
    }

    // Honeypot: silently accept filled trap field so bots do not retry.
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      return response.status(200).json({ ok: true });
    }

    const clientIp = request.ip || request.socket?.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      return response.status(429).json({
        error: 'Zu viele Anfragen. Bitte warte einen Moment und versuche es erneut.',
      });
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!name || name.length > MAX_NAME_LENGTH) {
      return response.status(400).json({
        error: `Bitte gib deinen Namen an (maximal ${MAX_NAME_LENGTH} Zeichen).`,
      });
    }

    if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
      return response.status(400).json({
        error: 'Bitte gib eine gültige E-Mail-Adresse an.',
      });
    }

    if (message.length < MIN_MESSAGE_LENGTH || message.length > MAX_MESSAGE_LENGTH) {
      return response.status(400).json({
        error: `Bitte gib eine Nachricht mit ${MIN_MESSAGE_LENGTH} bis ${MAX_MESSAGE_LENGTH} Zeichen ein.`,
      });
    }

    const altchaPayload = parseAltchaPayload(body.altcha);
    if (!altchaPayload) {
      return response.status(400).json({
        error: 'Bitte bestätige die Bot-Prüfung.',
      });
    }

    let verification;
    try {
      verification = await verifySolution({
        challenge: altchaPayload.challenge,
        solution: altchaPayload.solution,
        deriveKey,
        hmacSignatureSecret: hmacSecret,
      });
    } catch {
      return response.status(400).json({
        error: 'Die Bot-Prüfung konnte nicht verifiziert werden. Bitte lade sie neu.',
      });
    }

    if (!verification.verified || verification.expired) {
      return response.status(400).json({
        error: verification.expired
          ? 'Die Bot-Prüfung ist abgelaufen. Bitte bestätige sie erneut.'
          : 'Die Bot-Prüfung war nicht gültig. Bitte versuche es erneut.',
      });
    }

    const issuedAt = altchaPayload.challenge.parameters?.data?.issuedAt;
    if (typeof issuedAt === 'number' && Date.now() - issuedAt < minSubmitDelayMs) {
      return response.status(400).json({
        error: 'Bitte nimm dir einen kurzen Moment vor dem Absenden.',
      });
    }

    const signature = altchaPayload.challenge.signature;
    if (typeof signature === 'string' && signature.length > 0 && usedSignatures.has(signature)) {
      return response.status(400).json({
        error: 'Diese Bot-Prüfung wurde bereits verwendet. Bitte lade sie neu.',
      });
    }

    if (!sendMail) {
      return response.status(503).json({
        error: 'Der E-Mail-Versand ist derzeit noch nicht konfiguriert.',
      });
    }

    const safeName = sanitizeHeaderValue(name);
    const safeEmail = sanitizeHeaderValue(email);

    try {
      await sendMail({
        from: fromEmail,
        to: toEmail,
        replyTo: safeEmail,
        subject: `[giemsa.eu] Kontaktaufnahme von ${safeName}`,
        text: [
          'Neue Nachricht über das Kontaktformular auf Giemsa:',
          '',
          `Name: ${safeName}`,
          `E-Mail: ${safeEmail}`,
          '',
          'Nachricht:',
          message,
        ].join('\n'),
      });
      if (typeof signature === 'string' && signature.length > 0) {
        usedSignatures.set(signature, true);
      }
      return response.status(200).json({ ok: true });
    } catch (error) {
      console.error('Contact email send failed:', error);
      return response.status(502).json({
        error: 'Die Nachricht konnte leider nicht gesendet werden. Bitte versuche es später erneut.',
      });
    }
  });

  return router;
}
