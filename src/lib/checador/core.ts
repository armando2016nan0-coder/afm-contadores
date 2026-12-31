/**
 * Núcleo del Checador AFM: utilidades de seguridad, geocerca, WebAuthn y registro
 * encadenado (cada registro guarda el hash del anterior para que no se pueda alterar).
 */
import type { D1 } from './clientes';

export const ZONA = 'America/Mexico_City';
const enc = new TextEncoder();
const bs = (u: Uint8Array) => u as unknown as BufferSource;

export const ahora = () => new Date().toISOString();

export function b64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function desdeB64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

export async function sha256(data: string | Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bs(typeof data === 'string' ? enc.encode(data) : data)));
}

export async function sha256hex(data: string): Promise<string> {
  return [...(await sha256(data))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function aleatorio(bytes = 32): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export function codigoNumerico(digitos = 6): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 10 ** digitos;
  return String(n).padStart(digitos, '0');
}

/* ---------- Contraseñas y PIN (PBKDF2) ---------- */

export async function hashSecreto(secreto: string): Promise<string> {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const llave = await crypto.subtle.importKey('raw', enc.encode(secreto), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 100000 }, llave, 256);
  return `pbkdf2$100000$${b64url(sal)}$${b64url(bits)}`;
}

export async function verificaSecreto(secreto: string, guardado: string | null | undefined): Promise<boolean> {
  if (!guardado) return false;
  const [, it, sal, hash] = guardado.split('$');
  const llave = await crypto.subtle.importKey('raw', enc.encode(secreto), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bs(desdeB64url(sal)), iterations: Number(it) },
    llave,
    256,
  );
  const a = b64url(bits);
  if (a.length !== hash.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ hash.charCodeAt(i);
  return d === 0;
}

/* ---------- Geocerca ---------- */

export function distanciaMetros(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const r = (x: number) => (x * Math.PI) / 180;
  const dLat = r(lat2 - lat1);
  const dLng = r(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

/* ---------- WebAuthn (huella o rostro del propio celular) ---------- */

/** Convierte una firma ECDSA en DER a formato r||s (64 bytes) para WebCrypto. */
function derARaw(der: Uint8Array): Uint8Array {
  let i = 2;
  if (der[1] & 0x80) i += der[1] & 0x7f;
  const leer = () => {
    if (der[i] !== 0x02) throw new Error('Firma inválida');
    const len = der[i + 1];
    let v = der.slice(i + 2, i + 2 + len);
    i += 2 + len;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    const out = new Uint8Array(32);
    out.set(v, 32 - v.length);
    return out;
  };
  const r = leer();
  const s = leer();
  const out = new Uint8Array(64);
  out.set(r);
  out.set(s, 32);
  return out;
}

export interface DatosAsercion {
  clientDataJSON: string; // b64url
  authenticatorData: string; // b64url
  signature: string; // b64url
}

export async function verificaClientData(
  clientDataB64: string,
  tipo: 'webauthn.create' | 'webauthn.get',
  origen: string,
): Promise<{ reto: string }> {
  const cd = JSON.parse(new TextDecoder().decode(desdeB64url(clientDataB64))) as {
    type: string;
    challenge: string;
    origin: string;
  };
  if (cd.type !== tipo) throw new Error('Tipo de operación inválido');
  if (cd.origin !== origen) throw new Error('Origen no permitido');
  return { reto: cd.challenge };
}

export async function verificaAsercion(
  a: DatosAsercion,
  llaveSpki: string,
  alg: number,
  rpId: string,
): Promise<{ contador: number }> {
  const authData = desdeB64url(a.authenticatorData);
  const rpHash = await sha256(rpId);
  for (let i = 0; i < 32; i++) if (authData[i] !== rpHash[i]) throw new Error('Dominio no coincide');
  const flags = authData[32];
  if (!(flags & 0x01)) throw new Error('No hubo presencia del usuario');
  if (!(flags & 0x04)) throw new Error('No se verificó la huella o el rostro');
  const contador = new DataView(authData.buffer, authData.byteOffset + 33, 4).getUint32(0);
  const cdHash = await sha256(desdeB64url(a.clientDataJSON));
  const datos = new Uint8Array(authData.length + 32);
  datos.set(authData);
  datos.set(cdHash, authData.length);
  const firma = desdeB64url(a.signature);
  let ok: boolean;
  if (alg === -7) {
    const k = await crypto.subtle.importKey('spki', bs(desdeB64url(llaveSpki)), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, bs(derARaw(firma)), bs(datos));
  } else if (alg === -257) {
    const k = await crypto.subtle.importKey('spki', bs(desdeB64url(llaveSpki)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, bs(firma), bs(datos));
  } else {
    throw new Error('Algoritmo no soportado');
  }
  if (!ok) throw new Error('La verificación biométrica no es válida');
  return { contador };
}

/* ---------- Registro encadenado ---------- */

export const TIPOS_REGISTRO = ['entrada', 'salida', 'inicio_descanso', 'fin_descanso'] as const;
export type TipoRegistro = (typeof TIPOS_REGISTRO)[number];

export interface NuevoRegistro {
  empleado_id: number;
  tipo: TipoRegistro;
  ts: string;
  ts_captura?: string | null;
  origen: 'celular' | 'tableta' | 'lector' | 'ajuste';
  metodo: string;
  lat?: number | null;
  lng?: number | null;
  precision?: number | null;
  distancia?: number | null;
  sucursal_id?: number | null;
  dispositivo_id?: number | null;
  fuera_de_cerca?: number;
  sin_conexion?: number;
  corrige_id?: number | null;
  nota?: string | null;
}

export async function insertaRegistro(db: D1, r: NuevoRegistro): Promise<number> {
  const prev = await db.prepare('SELECT hash FROM registros ORDER BY id DESC LIMIT 1').first<{ hash: string }>();
  const hashPrev = prev?.hash ?? 'inicio';
  const creado = ahora();
  const canon = JSON.stringify([
    hashPrev, r.empleado_id, r.tipo, r.ts, r.ts_captura ?? null, r.origen, r.metodo,
    r.lat ?? null, r.lng ?? null, r.distancia ?? null, r.dispositivo_id ?? null, r.corrige_id ?? null, creado,
  ]);
  const hash = await sha256hex(canon);
  const res = await db
    .prepare(
      `INSERT INTO registros (empleado_id,tipo,ts,ts_captura,origen,metodo,lat,lng,precision,distancia,sucursal_id,
       dispositivo_id,fuera_de_cerca,sin_conexion,corrige_id,nota,hash_prev,hash,creado)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .bind(
      r.empleado_id, r.tipo, r.ts, r.ts_captura ?? null, r.origen, r.metodo, r.lat ?? null, r.lng ?? null,
      r.precision ?? null, r.distancia ?? null, r.sucursal_id ?? null, r.dispositivo_id ?? null,
      r.fuera_de_cerca ?? 0, r.sin_conexion ?? 0, r.corrige_id ?? null, r.nota ?? null, hashPrev, hash, creado,
    )
    .run();
  return res.meta.last_row_id;
}

/** Revisa que ningún registro haya sido alterado ni borrado. */
export async function verificaCadena(db: D1): Promise<{ ok: boolean; total: number; error?: string }> {
  const { results } = await db.prepare('SELECT * FROM registros ORDER BY id').all<Record<string, unknown>>();
  let prev = 'inicio';
  for (const r of results) {
    if (r.hash_prev !== prev) return { ok: false, total: results.length, error: `Cadena rota en el registro ${r.id}` };
    const canon = JSON.stringify([
      prev, r.empleado_id, r.tipo, r.ts, r.ts_captura ?? null, r.origen, r.metodo,
      r.lat ?? null, r.lng ?? null, r.distancia ?? null, r.dispositivo_id ?? null, r.corrige_id ?? null, r.creado,
    ]);
    if ((await sha256hex(canon)) !== r.hash) return { ok: false, total: results.length, error: `El registro ${r.id} fue modificado` };
    prev = String(r.hash);
  }
  return { ok: true, total: results.length };
}

/* ---------- Jornada ---------- */

/** Jornada semanal máxima según la reforma (transición gradual a 40 horas). */
export function jornadaMaxima(anio: number): number {
  if (anio <= 2026) return 48;
  return Math.max(40, 48 - 2 * (anio - 2026));
}

/** Horas extra semanales máximas permitidas (artículo cuarto transitorio). */
export function extrasMaximas(anio: number): number {
  const t: Record<number, number> = { 2026: 9, 2027: 9, 2028: 10, 2029: 11, 2030: 12 };
  return t[anio] ?? (anio > 2030 ? 12 : 9);
}

export function fechaLocal(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

export function horaLocal(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
}

export interface ResumenDia {
  fecha: string;
  entrada: string | null;
  salida: string | null;
  trabajadas: number; // horas
  descanso: number; // horas
  incompleto: boolean;
}

/** Agrupa los registros de un empleado por día y calcula horas trabajadas y de descanso. */
export function resumenPorDia(regs: { tipo: string; ts: string }[]): ResumenDia[] {
  const dias = new Map<string, { tipo: string; ts: string }[]>();
  for (const r of [...regs].sort((a, b) => a.ts.localeCompare(b.ts))) {
    const f = fechaLocal(r.ts);
    if (!dias.has(f)) dias.set(f, []);
    dias.get(f)!.push(r);
  }
  const out: ResumenDia[] = [];
  for (const [fecha, lista] of dias) {
    let trabajadas = 0;
    let descanso = 0;
    let inicio: number | null = null;
    let inicioDesc: number | null = null;
    let entrada: string | null = null;
    let salida: string | null = null;
    for (const r of lista) {
      const t = Date.parse(r.ts);
      if (r.tipo === 'entrada') {
        if (!entrada) entrada = r.ts;
        inicio = t;
      } else if (r.tipo === 'salida' && inicio !== null) {
        trabajadas += t - inicio;
        inicio = null;
        salida = r.ts;
      } else if (r.tipo === 'inicio_descanso' && inicio !== null) {
        trabajadas += t - inicio;
        inicio = null;
        inicioDesc = t;
      } else if (r.tipo === 'fin_descanso' && inicioDesc !== null) {
        descanso += t - inicioDesc;
        inicioDesc = null;
        inicio = t;
      }
    }
    out.push({
      fecha,
      entrada,
      salida,
      trabajadas: Math.round((trabajadas / 36e5) * 100) / 100,
      descanso: Math.round((descanso / 36e5) * 100) / 100,
      incompleto: inicio !== null || inicioDesc !== null,
    });
  }
  return out;
}
