import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../server/app.js';
import { base64urlEncode } from '../../server/webauthn.js';

function encodeCborHeader(majorType, length) {
  const prefix = majorType << 5;
  if (length < 24) return Buffer.from([prefix | length]);
  if (length < 256) return Buffer.from([prefix | 24, length]);
  if (length < 65536) {
    const b = Buffer.alloc(3);
    b[0] = prefix | 25;
    b.writeUInt16BE(length, 1);
    return b;
  }
  const b = Buffer.alloc(5);
  b[0] = prefix | 26;
  b.writeUInt32BE(length, 1);
  return b;
}

function encodeCbor(value) {
  if (typeof value === 'number') {
    if (value >= 0) return encodeCborHeader(0, value);
    return encodeCborHeader(1, -1 - value);
  }
  if (Buffer.isBuffer(value)) {
    return Buffer.concat([encodeCborHeader(2, value.length), value]);
  }
  if (typeof value === 'string') {
    const strBuf = Buffer.from(value, 'utf8');
    return Buffer.concat([encodeCborHeader(3, strBuf.length), strBuf]);
  }
  if (value instanceof Map) {
    const parts = [encodeCborHeader(5, value.size)];
    for (const [k, v] of value.entries()) {
      parts.push(encodeCbor(k), encodeCbor(v));
    }
    return Buffer.concat(parts);
  }
  throw new Error(`Unsupported CBOR test type: ${typeof value}`);
}

function buildRegistrationPayload({ keyPair, credentialIdBuf, rpId, origin, challenge, signCount = 0, flags = 0x5d }) {
  const jwk = keyPair.publicKey.export({ format: 'jwk' });
  const coseMap = new Map([
    [1, 2], // EC2
    [3, -7], // ES256
    [-1, 1], // P-256
    [-2, Buffer.from(jwk.x, 'base64url')],
    [-3, Buffer.from(jwk.y, 'base64url')],
  ]);
  const rpIdHash = crypto.createHash('sha256').update(rpId).digest();
  const counterBuf = Buffer.alloc(4);
  counterBuf.writeUInt32BE(signCount, 0);
  const aaguid = Buffer.alloc(16);
  const credIdLenBuf = Buffer.alloc(2);
  credIdLenBuf.writeUInt16BE(credentialIdBuf.length, 0);
  const authData = Buffer.concat([
    rpIdHash,
    Buffer.from([flags]),
    counterBuf,
    aaguid,
    credIdLenBuf,
    credentialIdBuf,
    encodeCbor(coseMap),
  ]);
  const attestationObject = encodeCbor(new Map([
    ['fmt', 'none'],
    ['attStmt', new Map()],
    ['authData', authData],
  ]));
  const clientDataJSON = Buffer.from(JSON.stringify({
    type: 'webauthn.create',
    challenge,
    origin,
  }));
  return {
    id: base64urlEncode(credentialIdBuf),
    rawId: base64urlEncode(credentialIdBuf),
    type: 'public-key',
    response: {
      clientDataJSON: base64urlEncode(clientDataJSON),
      attestationObject: base64urlEncode(attestationObject),
      transports: ['internal'],
    },
  };
}

function buildAssertionPayload({ keyPair, credentialIdBuf, rpId, origin, challenge, signCount = 1, flags = 0x1d }) {
  const rpIdHash = crypto.createHash('sha256').update(rpId).digest();
  const counterBuf = Buffer.alloc(4);
  counterBuf.writeUInt32BE(signCount, 0);
  const authData = Buffer.concat([rpIdHash, Buffer.from([flags]), counterBuf]);
  const clientDataJSON = Buffer.from(JSON.stringify({
    type: 'webauthn.get',
    challenge,
    origin,
  }));
  const clientDataHash = crypto.createHash('sha256').update(clientDataJSON).digest();
  const signedData = Buffer.concat([authData, clientDataHash]);
  const signature = crypto.sign('sha256', signedData, keyPair.privateKey);
  return {
    id: base64urlEncode(credentialIdBuf),
    rawId: base64urlEncode(credentialIdBuf),
    type: 'public-key',
    response: {
      clientDataJSON: base64urlEncode(clientDataJSON),
      authenticatorData: base64urlEncode(authData),
      signature: base64urlEncode(signature),
    },
  };
}

describe('Player Sync API (/api/sync — Passkeys + Anonymous Sync-Codes)', () => {
  it('enforces X-Requested-With header on mutating endpoints', async () => {
    const app = createApp();
    const res = await request(app).post('/api/sync/code/create').send({});
    expect(res.status).toBe(403);
  });

  it('supports Passkey registration, state merge across devices, Passkey login, and Sync-Code pairing + rotation', async () => {
    const app = createApp();
    const deviceA = request.agent(app);
    const deviceB = request.agent(app);
    const origin = 'http://localhost';
    const rpId = 'localhost';

    // 1. Unauthenticated session check
    const initialSession = await deviceA.get('/api/sync/session');
    expect(initialSession.status).toBe(200);
    expect(initialSession.body.authenticated).toBe(false);

    // 2. Device A registers a Passkey to start a new anonymous sync profile
    const regOptRes = await deviceA
      .post('/api/sync/passkey/register/options')
      .set('Origin', origin)
      .set('X-Requested-With', 'fetch');
    expect(regOptRes.status).toBe(200);
    expect(regOptRes.body.challenge).toBeTruthy();

    const keyPairA = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const credIdA = crypto.randomBytes(32);
    const regPayloadA = buildRegistrationPayload({
      keyPair: keyPairA,
      credentialIdBuf: credIdA,
      rpId,
      origin,
      challenge: regOptRes.body.challenge,
    });

    const regVerifyRes = await deviceA
      .post('/api/sync/passkey/register/verify')
      .set('Origin', origin)
      .set('X-Requested-With', 'fetch')
      .send({ challenge: regOptRes.body.challenge, credential: regPayloadA, name: 'iPhone' });
    expect(regVerifyRes.status).toBe(201);
    expect(regVerifyRes.body.authenticated).toBe(true);
    expect(regVerifyRes.body.isNewProfile).toBe(true);
    expect(regVerifyRes.body.syncCode).toMatch(/^[a-z]+-[a-z]+-[a-z]+-[a-z]+$/);
    expect(regVerifyRes.body.passkeys).toHaveLength(1);
    const initialSyncCode = regVerifyRes.body.syncCode;

    // 3. Device A pushes a solved river puzzle and an in-progress tracks puzzle
    const pushA = await deviceA
      .post('/api/sync/push')
      .set('X-Requested-With', 'fetch')
      .send({
        states: {
          'flussschleife:5:2026-12-29:0': { paths: ['0,0-0,1'], seconds: 64, hintsUsed: 0, solved: true, updated: 1000 },
          'gleiswechsel:5:2026-12-29:0': { tiles: { '0,0': 'NS' }, seconds: 20, solved: false, updated: 1000 },
          'ignored_non_game_key': { foo: 'bar' },
        },
      });
    expect(pushA.status).toBe(200);
    expect(pushA.body.states['flussschleife:5:2026-12-29:0'].solved).toBe(true);
    expect(pushA.body.states['ignored_non_game_key']).toBeUndefined();

    // 4. Device B connects using the 4-word Sync-Code (Option 5 cross-ecosystem bridge)
    const connectB = await deviceB
      .post('/api/sync/code/connect')
      .set('X-Requested-With', 'fetch')
      .send({ code: initialSyncCode.toUpperCase().replaceAll('-', ' ') });
    expect(connectB.status).toBe(200);
    expect(connectB.body.authenticated).toBe(true);
    expect(connectB.body.profileId).toBe(regVerifyRes.body.profileId);

    // 5. Device B pushes an unsolved river (should NOT overwrite solved!) and a solved tracks puzzle
    const pushB = await deviceB
      .post('/api/sync/push')
      .set('X-Requested-With', 'fetch')
      .send({
        states: {
          'flussschleife:5:2026-12-29:0': { paths: [], seconds: 5, solved: false, updated: 9999 },
          'gleiswechsel:5:2026-12-29:0': { tiles: { '0,0': 'NS', '1,0': 'NS' }, seconds: 55, hintsUsed: 0, solved: true, updated: 2000 },
        },
      });
    expect(pushB.status).toBe(200);
    expect(pushB.body.states['flussschleife:5:2026-12-29:0'].solved).toBe(true);
    expect(pushB.body.states['gleiswechsel:5:2026-12-29:0'].solved).toBe(true);

    // 6. Device B adds its own Passkey to the same profile
    const regOptB = await deviceB
      .post('/api/sync/passkey/register/options')
      .set('Origin', origin)
      .set('X-Requested-With', 'fetch');
    expect(regOptB.status).toBe(200);
    expect(regOptB.body.excludeCredentials).toHaveLength(1);

    const keyPairB = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const credIdB = crypto.randomBytes(32);
    const regVerifyB = await deviceB
      .post('/api/sync/passkey/register/verify')
      .set('Origin', origin)
      .set('X-Requested-With', 'fetch')
      .send({
        challenge: regOptB.body.challenge,
        credential: buildRegistrationPayload({
          keyPair: keyPairB,
          credentialIdBuf: credIdB,
          rpId,
          origin,
          challenge: regOptB.body.challenge,
        }),
        name: 'Laptop',
      });
    expect(regVerifyB.status).toBe(201);
    expect(regVerifyB.body.isNewProfile).toBe(false);
    expect(regVerifyB.body.passkeys).toHaveLength(2);

    // 7. Device B logs out and signs back in via Passkey (Option 7)
    await deviceB.post('/api/sync/logout').set('X-Requested-With', 'fetch').expect(200);
    const afterLogout = await deviceB.get('/api/sync/session');
    expect(afterLogout.body.authenticated).toBe(false);

    const loginOptRes = await deviceB
      .post('/api/sync/passkey/login/options')
      .set('Origin', origin)
      .set('X-Requested-With', 'fetch');
    expect(loginOptRes.status).toBe(200);

    const loginVerifyRes = await deviceB
      .post('/api/sync/passkey/login/verify')
      .set('Origin', origin)
      .set('X-Requested-With', 'fetch')
      .send({
        challenge: loginOptRes.body.challenge,
        credential: buildAssertionPayload({
          keyPair: keyPairB,
          credentialIdBuf: credIdB,
          rpId,
          origin,
          challenge: loginOptRes.body.challenge,
          signCount: 1,
        }),
      });
    expect(loginVerifyRes.status).toBe(200);
    expect(loginVerifyRes.body.authenticated).toBe(true);
    expect(loginVerifyRes.body.profileId).toBe(regVerifyRes.body.profileId);

    // 8. Rotate Sync-Code: old code stops working, new code works
    const rotateRes = await deviceA
      .post('/api/sync/code/rotate')
      .set('X-Requested-With', 'fetch');
    expect(rotateRes.status).toBe(200);
    expect(rotateRes.body.syncCode).not.toBe(initialSyncCode);

    const deviceC = request.agent(app);
    const oldCodeTry = await deviceC
      .post('/api/sync/code/connect')
      .set('X-Requested-With', 'fetch')
      .send({ code: initialSyncCode });
    expect(oldCodeTry.status).toBe(401);

    const newCodeTry = await deviceC
      .post('/api/sync/code/connect')
      .set('X-Requested-With', 'fetch')
      .send({ code: rotateRes.body.syncCode });
    expect(newCodeTry.status).toBe(200);

    // 8b. Admin dashboard metrics accurately report lightweight sync accounts
    const metricsBeforeDelete = app.locals.adminStore.getDashboardMetrics(14);
    expect(metricsBeforeDelete.syncAccounts).toMatchObject({
      totalProfiles: 1,
      newInPeriod: 1,
      activeInPeriod: 1,
      withPasskey: 1,
      totalPasskeys: 2,
      totalSavedStates: 2,
    });
    const dbStatsBeforeDelete = app.locals.adminStore.getDatabaseStats();
    expect(dbStatsBeforeDelete.syncProfiles).toBe(1);
    expect(dbStatsBeforeDelete.syncStates).toBe(2);

    // 9. Deleting the profile removes all server data and invalidates all sessions
    const deleteRes = await deviceA
      .delete('/api/sync/profile')
      .set('X-Requested-With', 'fetch');
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.deleted).toBe(true);

    const metricsAfterDelete = app.locals.adminStore.getDashboardMetrics(14);
    expect(metricsAfterDelete.syncAccounts.totalProfiles).toBe(0);
    expect(metricsAfterDelete.syncAccounts.totalSavedStates).toBe(0);

    const deviceCPullAfterDelete = await deviceC.get('/api/sync/pull');
    expect(deviceCPullAfterDelete.status).toBe(401);
  });
});
