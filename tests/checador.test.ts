import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  distanciaMetros,
  hashSecreto,
  jornadaMaxima,
  resumenPorDia,
  verificaSecreto,
} from '../src/lib/checador/core';

test('checador: geocerca y jornada', () => {
  assert.ok(Math.abs(distanciaMetros(18.1345, -94.459, 18.1354, -94.459) - 100) < 3);
  assert.deepEqual([2026, 2027, 2028, 2029, 2030, 2031].map(jornadaMaxima), [48, 46, 44, 42, 40, 40]);
});

test('checador: PIN con PBKDF2', async () => {
  const h = await hashSecreto('1234');
  assert.equal(await verificaSecreto('1234', h), true);
  assert.equal(await verificaSecreto('1235', h), false);
});

test('checador: resumen diario con descanso', () => {
  const r = resumenPorDia([
    { tipo: 'entrada', ts: '2027-01-04T15:00:00.000Z' },
    { tipo: 'inicio_descanso', ts: '2027-01-04T19:00:00.000Z' },
    { tipo: 'fin_descanso', ts: '2027-01-04T20:00:00.000Z' },
    { tipo: 'salida', ts: '2027-01-05T00:00:00.000Z' },
  ]);
  assert.equal(r.length, 1);
  assert.equal(r[0].fecha, '2027-01-04');
  assert.equal(r[0].trabajadas, 8);
  assert.equal(r[0].descanso, 1);
  assert.equal(r[0].incompleto, false);
});

import { b64url, sha256, verificaAsercion, verificaClientData } from '../src/lib/checador/core';

function rawADer(raw: Uint8Array): Uint8Array {
  const entero = (b: Uint8Array) => {
    let i = 0;
    while (i < b.length - 1 && b[i] === 0) i++;
    let v = b.slice(i);
    if (v[0] & 0x80) v = Uint8Array.from([0, ...v]);
    return Uint8Array.from([0x02, v.length, ...v]);
  };
  const r = entero(raw.slice(0, 32));
  const s = entero(raw.slice(32));
  return Uint8Array.from([0x30, r.length + s.length, ...r, ...s]);
}

test('checador: verificación WebAuthn ES256 de punta a punta', async () => {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const spki = b64url(await crypto.subtle.exportKey('spki', par.publicKey));
  const rpId = 'www.afmcontadores.com';
  const reto = 'reto-de-prueba';
  const clientData = new TextEncoder().encode(JSON.stringify({ type: 'webauthn.get', challenge: reto, origin: `https://${rpId}` }));
  const authData = new Uint8Array(37);
  authData.set(await sha256(rpId));
  authData[32] = 0x05; // presencia + verificación del usuario
  authData[36] = 7; // contador
  const datos = new Uint8Array([...authData, ...(await sha256(clientData))]);
  const firmaRaw = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, par.privateKey, datos));
  const a = { clientDataJSON: b64url(clientData), authenticatorData: b64url(authData), signature: b64url(rawADer(firmaRaw)) };
  assert.equal((await verificaClientData(a.clientDataJSON, 'webauthn.get', `https://${rpId}`)).reto, reto);
  assert.equal((await verificaAsercion(a, spki, -7, rpId)).contador, 7);
  await assert.rejects(verificaAsercion(a, spki, -7, 'otro.com'));
  await assert.rejects(verificaClientData(a.clientDataJSON, 'webauthn.get', 'https://malicioso.com'));
  const sinUV = new Uint8Array(authData); sinUV[32] = 0x01;
  await assert.rejects(verificaAsercion({ ...a, authenticatorData: b64url(sinUV) }, spki, -7, rpId));
});
