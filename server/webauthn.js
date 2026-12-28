import crypto from 'node:crypto';

const COSE_ALG_ES256 = -7;
const COSE_ALG_EDDSA = -8;
const COSE_ALG_RS256 = -257;

const COSE_KTY_OKP = 1;
const COSE_KTY_EC2 = 2;
const COSE_KTY_RSA = 3;

const COSE_CRV_P256 = 1;
const COSE_CRV_ED25519 = 6;

export const SUPPORTED_COSE_ALGS = [
  { type: 'public-key', alg: COSE_ALG_ES256 },
  { type: 'public-key', alg: COSE_ALG_EDDSA },
  { type: 'public-key', alg: COSE_ALG_RS256 },
];

export function base64urlEncode(buffer) {
  return Buffer.from(buffer)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/g, '');
}

export function base64urlDecode(input) {
  if (typeof input !== 'string' || !input) return null;
  if (!/^[A-Za-z0-9_-]+=*$/.test(input)) return null;
  const normalized = input.replaceAll('-', '+').replaceAll('_', '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + padding, 'base64');
}

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest();
}

function readCborLength(buf, offset, additionalInfo) {
  if (additionalInfo < 24) return { value: additionalInfo, nextOffset: offset };
  if (additionalInfo === 24) {
    if (offset + 1 > buf.length) throw new Error('CBOR truncated (1-byte length)');
    return { value: buf.readUInt8(offset), nextOffset: offset + 1 };
  }
  if (additionalInfo === 25) {
    if (offset + 2 > buf.length) throw new Error('CBOR truncated (2-byte length)');
    return { value: buf.readUInt16BE(offset), nextOffset: offset + 2 };
  }
  if (additionalInfo === 26) {
    if (offset + 4 > buf.length) throw new Error('CBOR truncated (4-byte length)');
    return { value: buf.readUInt32BE(offset), nextOffset: offset + 4 };
  }
  if (additionalInfo === 27) {
    if (offset + 8 > buf.length) throw new Error('CBOR truncated (8-byte length)');
    const big = buf.readBigUInt64BE(offset);
    if (big > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error('CBOR integer exceeds safe range');
    }
    return { value: Number(big), nextOffset: offset + 8 };
  }
  throw new Error('Unsupported CBOR additional info');
}

function decodeCborValue(buf, offset) {
  if (offset >= buf.length) throw new Error('CBOR unexpected end of input');
  const initial = buf.readUInt8(offset);
  const majorType = initial >> 5;
  const additionalInfo = initial & 0x1f;
  let nextOffset = offset + 1;

  if (majorType === 0) {
    const len = readCborLength(buf, nextOffset, additionalInfo);
    return { value: len.value, nextOffset: len.nextOffset };
  }
  if (majorType === 1) {
    const len = readCborLength(buf, nextOffset, additionalInfo);
    return { value: -1 - len.value, nextOffset: len.nextOffset };
  }
  if (majorType === 2) {
    const len = readCborLength(buf, nextOffset, additionalInfo);
    if (len.nextOffset + len.value > buf.length) throw new Error('CBOR byte string truncated');
    const slice = buf.subarray(len.nextOffset, len.nextOffset + len.value);
    return { value: Buffer.from(slice), nextOffset: len.nextOffset + len.value };
  }
  if (majorType === 3) {
    const len = readCborLength(buf, nextOffset, additionalInfo);
    if (len.nextOffset + len.value > buf.length) throw new Error('CBOR text string truncated');
    const str = buf.subarray(len.nextOffset, len.nextOffset + len.value).toString('utf8');
    return { value: str, nextOffset: len.nextOffset + len.value };
  }
  if (majorType === 4) {
    const len = readCborLength(buf, nextOffset, additionalInfo);
    if (len.value > 1000) throw new Error('CBOR array too large');
    const arr = [];
    nextOffset = len.nextOffset;
    for (let i = 0; i < len.value; i += 1) {
      const item = decodeCborValue(buf, nextOffset);
      arr.push(item.value);
      nextOffset = item.nextOffset;
    }
    return { value: arr, nextOffset };
  }
  if (majorType === 5) {
    const len = readCborLength(buf, nextOffset, additionalInfo);
    if (len.value > 1000) throw new Error('CBOR map too large');
    const map = new Map();
    nextOffset = len.nextOffset;
    for (let i = 0; i < len.value; i += 1) {
      const key = decodeCborValue(buf, nextOffset);
      const val = decodeCborValue(buf, key.nextOffset);
      map.set(key.value, val.value);
      nextOffset = val.nextOffset;
    }
    return { value: map, nextOffset };
  }
  if (majorType === 7) {
    if (additionalInfo === 20) return { value: false, nextOffset };
    if (additionalInfo === 21) return { value: true, nextOffset };
    if (additionalInfo === 22) return { value: null, nextOffset };
    if (additionalInfo === 23) return { value: undefined, nextOffset };
    throw new Error('Unsupported CBOR simple value');
  }
  throw new Error(`Unsupported CBOR major type: ${majorType}`);
}

export function decodeCborFirst(buffer) {
  const buf = Buffer.from(buffer);
  return decodeCborValue(buf, 0).value;
}

export function parseAuthenticatorData(authDataBuf) {
  const buf = Buffer.from(authDataBuf);
  if (buf.length < 37) {
    throw new Error('Authenticator data is too short');
  }
  const rpIdHash = buf.subarray(0, 32);
  const flagsByte = buf.readUInt8(32);
  const signCount = buf.readUInt32BE(33);
  const flags = {
    up: Boolean(flagsByte & 0x01),
    uv: Boolean(flagsByte & 0x04),
    be: Boolean(flagsByte & 0x08),
    bs: Boolean(flagsByte & 0x10),
    at: Boolean(flagsByte & 0x40),
    ed: Boolean(flagsByte & 0x80),
  };

  let attestedCredentialData = null;
  if (flags.at) {
    if (buf.length < 55) {
      throw new Error('Attested credential data is truncated');
    }
    const aaguid = buf.subarray(37, 53);
    const credIdLen = buf.readUInt16BE(53);
    const credIdEnd = 55 + credIdLen;
    if (credIdEnd >= buf.length) {
      throw new Error('Credential ID is truncated');
    }
    const credentialId = buf.subarray(55, credIdEnd);
    const cosePublicKey = decodeCborFirst(buf.subarray(credIdEnd));
    if (!(cosePublicKey instanceof Map)) {
      throw new Error('COSE public key must be a CBOR map');
    }
    attestedCredentialData = {
      aaguid,
      credentialId: Buffer.from(credentialId),
      cosePublicKey,
    };
  }

  return {
    rpIdHash: Buffer.from(rpIdHash),
    flags,
    signCount,
    attestedCredentialData,
  };
}

export function cosePublicKeyToPem(coseKey) {
  const kty = coseKey.get(1);
  const alg = coseKey.get(3);

  if (kty === COSE_KTY_EC2) {
    const crv = coseKey.get(-1);
    const x = coseKey.get(-2);
    const y = coseKey.get(-3);
    if (crv !== COSE_CRV_P256 || !Buffer.isBuffer(x) || !Buffer.isBuffer(y) || x.length !== 32 || y.length !== 32) {
      throw new Error('Unsupported EC2 public key parameters');
    }
    const keyObject = crypto.createPublicKey({
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: base64urlEncode(x),
        y: base64urlEncode(y),
      },
      format: 'jwk',
    });
    return {
      algorithm: typeof alg === 'number' ? alg : COSE_ALG_ES256,
      publicKeyPem: keyObject.export({ type: 'spki', format: 'pem' }).toString(),
    };
  }

  if (kty === COSE_KTY_OKP) {
    const crv = coseKey.get(-1);
    const x = coseKey.get(-2);
    if (crv !== COSE_CRV_ED25519 || !Buffer.isBuffer(x) || x.length !== 32) {
      throw new Error('Unsupported OKP public key parameters');
    }
    const keyObject = crypto.createPublicKey({
      key: {
        kty: 'OKP',
        crv: 'Ed25519',
        x: base64urlEncode(x),
      },
      format: 'jwk',
    });
    return {
      algorithm: typeof alg === 'number' ? alg : COSE_ALG_EDDSA,
      publicKeyPem: keyObject.export({ type: 'spki', format: 'pem' }).toString(),
    };
  }

  if (kty === COSE_KTY_RSA) {
    const n = coseKey.get(-1);
    const e = coseKey.get(-2);
    if (!Buffer.isBuffer(n) || !Buffer.isBuffer(e) || n.length < 256) {
      throw new Error('Unsupported RSA public key parameters');
    }
    const keyObject = crypto.createPublicKey({
      key: {
        kty: 'RSA',
        n: base64urlEncode(n),
        e: base64urlEncode(e),
      },
      format: 'jwk',
    });
    return {
      algorithm: typeof alg === 'number' ? alg : COSE_ALG_RS256,
      publicKeyPem: keyObject.export({ type: 'spki', format: 'pem' }).toString(),
    };
  }

  throw new Error(`Unsupported COSE key type: ${String(kty)}`);
}

function parseClientDataJson(clientDataJSONBase64url) {
  const raw = base64urlDecode(clientDataJSONBase64url);
  if (!raw) throw new Error('Ungültige Client-Daten.');
  let parsed;
  try {
    parsed = JSON.parse(raw.toString('utf8'));
  } catch {
    throw new Error('Client-Daten sind kein gültiges JSON.');
  }
  return { raw, parsed };
}

function verifyOriginAndChallenge({ parsed, expectedType, expectedChallenge, expectedOrigin }) {
  if (parsed.type !== expectedType) {
    throw new Error('Ungültiger WebAuthn-Typ.');
  }
  if (typeof parsed.challenge !== 'string' || !expectedChallenge) {
    throw new Error('Fehlende Challenge.');
  }
  const actualBuf = Buffer.from(parsed.challenge);
  const expectedBuf = Buffer.from(expectedChallenge);
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    throw new Error('Challenge stimmt nicht überein oder ist abgelaufen.');
  }
  if (typeof parsed.origin !== 'string') {
    throw new Error('Fehlende Origin in Client-Daten.');
  }
  const normalizedExpected = expectedOrigin.replace(/\/+$/g, '');
  const normalizedActual = parsed.origin.replace(/\/+$/g, '');
  if (normalizedActual !== normalizedExpected) {
    throw new Error('Origin stimmt nicht überein.');
  }
}

export function resolveRpContext(request) {
  const originHeader = request.get('origin');
  const forwardedProto = (request.get('x-forwarded-proto') || '').split(',')[0].trim();
  const proto = forwardedProto || (request.secure ? 'https' : 'http');
  const hostHeader = (request.get('x-forwarded-host') || request.get('host') || 'localhost').split(',')[0].trim();

  let origin = `${proto}://${hostHeader}`;
  let rpId = hostHeader.replace(/:\d+$/, '').toLowerCase();

  if (originHeader) {
    try {
      const parsed = new URL(originHeader);
      origin = parsed.origin;
      rpId = parsed.hostname.toLowerCase();
    } catch {
      // Keep fallback derived from host/proto.
    }
  }

  return { rpId, origin };
}

export function sanitizeTransports(transports) {
  const allowed = new Set(['usb', 'nfc', 'ble', 'hybrid', 'internal']);
  if (!Array.isArray(transports)) return [];
  return [...new Set(transports.filter((t) => typeof t === 'string' && allowed.has(t)))];
}

export function verifyRegistrationResponse({
  credential,
  expectedChallenge,
  expectedOrigin,
  expectedRpId,
}) {
  if (!credential || typeof credential !== 'object') {
    return { ok: false, error: 'Ungültige Passkey-Antwort.' };
  }
  const response = credential.response;
  if (!response || typeof response !== 'object') {
    return { ok: false, error: 'Ungültige Passkey-Antwort.' };
  }

  try {
    const { parsed } = parseClientDataJson(response.clientDataJSON);
    verifyOriginAndChallenge({
      parsed,
      expectedType: 'webauthn.create',
      expectedChallenge,
      expectedOrigin,
    });

    const attestationBuf = base64urlDecode(response.attestationObject);
    if (!attestationBuf) {
      throw new Error('Attestation-Objekt fehlt.');
    }
    const attestationObject = decodeCborFirst(attestationBuf);
    if (!(attestationObject instanceof Map)) {
      throw new Error('Ungültiges Attestation-Objekt.');
    }
    const authDataBuf = attestationObject.get('authData');
    if (!Buffer.isBuffer(authDataBuf)) {
      throw new Error('Authenticator-Daten fehlen.');
    }

    const authData = parseAuthenticatorData(authDataBuf);
    const expectedRpHash = sha256(expectedRpId);
    if (!crypto.timingSafeEqual(authData.rpIdHash, expectedRpHash)) {
      throw new Error('RP-ID stimmt nicht überein.');
    }
    if (!authData.flags.up) {
      throw new Error('Nutzerbestätigung (User Presence) fehlt.');
    }
    if (!authData.attestedCredentialData) {
      throw new Error('Credential-Daten fehlen.');
    }

    const credentialId = base64urlEncode(authData.attestedCredentialData.credentialId);
    if (credential.id && credential.id !== credentialId) {
      throw new Error('Credential-ID stimmt nicht überein.');
    }

    const { algorithm, publicKeyPem } = cosePublicKeyToPem(authData.attestedCredentialData.cosePublicKey);
    const transports = sanitizeTransports(response.transports);

    return {
      ok: true,
      credentialId,
      publicKeyPem,
      algorithm,
      signCount: authData.signCount,
      transports,
      backedUp: authData.flags.bs,
    };
  } catch (error) {
    return { ok: false, error: error?.message || 'Passkey-Registrierung fehlgeschlagen.' };
  }
}

export function verifyAuthenticationResponse({
  credential,
  expectedChallenge,
  expectedOrigin,
  expectedRpId,
  storedPasskey,
}) {
  if (!credential || typeof credential !== 'object' || !storedPasskey) {
    return { ok: false, error: 'Ungültige Passkey-Anmeldung.' };
  }
  const response = credential.response;
  if (!response || typeof response !== 'object') {
    return { ok: false, error: 'Ungültige Passkey-Antwort.' };
  }

  try {
    const { raw: clientDataRaw, parsed } = parseClientDataJson(response.clientDataJSON);
    verifyOriginAndChallenge({
      parsed,
      expectedType: 'webauthn.get',
      expectedChallenge,
      expectedOrigin,
    });

    const authDataBuf = base64urlDecode(response.authenticatorData);
    const signatureBuf = base64urlDecode(response.signature);
    if (!authDataBuf || !signatureBuf) {
      throw new Error('Signatur oder Authenticator-Daten fehlen.');
    }

    const authData = parseAuthenticatorData(authDataBuf);
    const expectedRpHash = sha256(expectedRpId);
    if (!crypto.timingSafeEqual(authData.rpIdHash, expectedRpHash)) {
      throw new Error('RP-ID stimmt nicht überein.');
    }
    if (!authData.flags.up) {
      throw new Error('Nutzerbestätigung (User Presence) fehlt.');
    }

    const signedData = Buffer.concat([authDataBuf, sha256(clientDataRaw)]);
    const publicKey = crypto.createPublicKey(storedPasskey.publicKeyPem);

    let signatureValid = false;
    if (storedPasskey.algorithm === COSE_ALG_EDDSA) {
      signatureValid = crypto.verify(null, signedData, publicKey, signatureBuf);
    } else if (storedPasskey.algorithm === COSE_ALG_ES256 || storedPasskey.algorithm === COSE_ALG_RS256) {
      signatureValid = crypto.verify('sha256', signedData, publicKey, signatureBuf);
    } else {
      throw new Error('Nicht unterstützter Signatur-Algorithmus.');
    }

    if (!signatureValid) {
      throw new Error('Passkey-Signatur ungültig.');
    }

    if (
      (authData.signCount > 0 || storedPasskey.signCount > 0)
      && authData.signCount <= storedPasskey.signCount
    ) {
      throw new Error('Sicherheitswarnung: Passkey-Zähler ist nicht gestiegen.');
    }

    return {
      ok: true,
      newSignCount: authData.signCount,
      backedUp: authData.flags.bs,
    };
  } catch (error) {
    return { ok: false, error: error?.message || 'Passkey-Anmeldung fehlgeschlagen.' };
  }
}
