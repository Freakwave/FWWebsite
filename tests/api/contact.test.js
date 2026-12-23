import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { solveChallenge } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../server/app.js';

async function solveAltcha(app) {
  const challengeRes = await request(app).get('/api/altcha/challenge').expect(200);
  const challenge = challengeRes.body;
  const solution = await solveChallenge({ challenge, deriveKey });
  expect(solution).toBeTruthy();
  const payload = Buffer.from(JSON.stringify({ challenge, solution })).toString('base64');
  return { challengeRes, payload };
}

describe('Contact API & ALTCHA', () => {
  let staticDirectory;
  let sendMail;
  let app;

  beforeEach(async () => {
    staticDirectory = await mkdtemp(path.join(os.tmpdir(), 'fwwebsite-contact-'));
    await writeFile(path.join(staticDirectory, 'index.html'), '<!doctype html><title>Giemsa</title>');
    sendMail = vi.fn().mockResolvedValue(undefined);
    app = createApp({
      staticDirectory,
      contact: {
        hmacSecret: 'unit-test-hmac-secret-123456',
        challengeCost: 100,
        minSubmitDelayMs: 0,
        rateLimitMax: 5,
        rateLimitWindowMs: 60_000,
        sendMail,
      },
    });
  });

  afterEach(async () => {
    await rm(staticDirectory, { recursive: true, force: true });
  });

  it('serves a signed PBKDF2/SHA-256 ALTCHA challenge without caching', async () => {
    const res = await request(app).get('/api/altcha/challenge').expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.parameters.algorithm).toBe('PBKDF2/SHA-256');
    expect(typeof res.body.signature).toBe('string');
  });

  it('forwards valid contact submissions to eric.giemsa@gmail.com', async () => {
    const { payload } = await solveAltcha(app);
    await request(app)
      .post('/api/contact')
      .send({
        name: 'Max Mustermann',
        email: 'max@example.com',
        message: 'Hallo Eric, tolles Rätsel!',
        website: '',
        altcha: payload,
      })
      .expect(200, { ok: true });

    expect(sendMail).toHaveBeenCalledTimes(1);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe('eric.giemsa@gmail.com');
    expect(mail.replyTo).toBe('max@example.com');
    expect(mail.subject).toBe('[giemsa.eu] Kontaktaufnahme von Max Mustermann');
    expect(mail.text).toContain('Hallo Eric, tolles Rätsel!');
  });

  it('rejects replayed ALTCHA payloads', async () => {
    const { payload } = await solveAltcha(app);
    const body = {
      name: 'Max',
      email: 'max@example.com',
      message: 'Erste Nachricht.',
      altcha: payload,
    };

    await request(app).post('/api/contact').send(body).expect(200, { ok: true });
    await request(app).post('/api/contact').send(body).expect(400);
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('silently accepts honeypot submissions without sending email', async () => {
    await request(app)
      .post('/api/contact')
      .send({
        name: 'Bot',
        email: 'bot@example.com',
        message: 'Spam message here.',
        website: 'http://spam.example',
        altcha: '',
      })
      .expect(200, { ok: true });

    expect(sendMail).not.toHaveBeenCalled();
  });

  it('rejects missing fields or missing ALTCHA', async () => {
    await request(app)
      .post('/api/contact')
      .send({ name: '', email: 'bad', message: 'hi' })
      .expect(400);

    await request(app)
      .post('/api/contact')
      .send({ name: 'Max', email: 'max@example.com', message: 'Hallo Welt!' })
      .expect(400);

    expect(sendMail).not.toHaveBeenCalled();
  });

  it('enforces minimum submit delay on ALTCHA challenges', async () => {
    const slowApp = createApp({
      staticDirectory,
      contact: {
        hmacSecret: 'unit-test-hmac-secret-123456',
        challengeCost: 100,
        minSubmitDelayMs: 60_000,
        sendMail,
      },
    });
    const { payload } = await solveAltcha(slowApp);
    await request(slowApp)
      .post('/api/contact')
      .send({
        name: 'Too Fast',
        email: 'fast@example.com',
        message: 'Abgeschickt sofort!',
        altcha: payload,
      })
      .expect(400);

    expect(sendMail).not.toHaveBeenCalled();
  });

  it('rate limits repeated requests from the same IP', async () => {
    const limitedApp = createApp({
      staticDirectory,
      contact: {
        hmacSecret: 'unit-test-hmac-secret-123456',
        challengeCost: 100,
        minSubmitDelayMs: 0,
        rateLimitMax: 2,
        rateLimitWindowMs: 60_000,
        sendMail,
      },
    });

    await request(limitedApp).post('/api/contact').send({ name: 'A' }).expect(400);
    await request(limitedApp).post('/api/contact').send({ name: 'B' }).expect(400);
    await request(limitedApp).post('/api/contact').send({ name: 'C' }).expect(429);
  });

  it('returns 503 when SMTP is not configured', async () => {
    const unconfiguredApp = createApp({
      staticDirectory,
      contact: {
        hmacSecret: 'unit-test-hmac-secret-123456',
        challengeCost: 100,
        minSubmitDelayMs: 0,
        sendMail: null,
      },
    });
    const { payload } = await solveAltcha(unconfiguredApp);
    await request(unconfiguredApp)
      .post('/api/contact')
      .send({
        name: 'Max',
        email: 'max@example.com',
        message: 'Nachricht ohne SMTP.',
        altcha: payload,
      })
      .expect(503);
  });
});
