/**
 * API del Checador AFM.
 * /api/checador/{cliente}/{ruta}
 */
import type { APIRoute } from 'astro';
import { dbCliente, type D1 } from '@/lib/checador/clientes';
import {
  aleatorio,
  ahora,
  codigoNumerico,
  distanciaMetros,
  extrasMaximas,
  fechaLocal,
  hashSecreto,
  horaLocal,
  insertaRegistro,
  jornadaMaxima,
  resumenPorDia,
  sha256hex,
  TIPOS_REGISTRO,
  verificaAsercion,
  verificaCadena,
  verificaClientData,
  verificaSecreto,
  type DatosAsercion,
  type TipoRegistro,
} from '@/lib/checador/core';

export const prerender = false;

const json = (d: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(d), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
const error = (msg: string, status = 400) => json({ error: msg }, status);
const enMinutos = (m: number) => new Date(Date.now() + m * 60000).toISOString();
const txt = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);
const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));

type Emp = {
  id: number; numero: string; nombre: string; curp: string | null; puesto: string | null; sucursal_id: number | null;
  jornada: number; pin: string | null; celular: number; confianza: number; activo: number;
  alta_codigo: string | null; alta_expira: string | null;
};
type Suc = { id: number; nombre: string; lat: number | null; lng: number | null; radio: number; lector: number; activo: number };

async function bitacora(db: D1, usuario: string | null, accion: string, detalle: unknown) {
  await db.prepare('INSERT INTO bitacora (usuario,accion,detalle,ts) VALUES (?,?,?,?)').bind(usuario, accion, JSON.stringify(detalle ?? null), ahora()).run();
}

async function cfg(db: D1, k: string): Promise<string | null> {
  return (await db.prepare('SELECT v FROM config WHERE k=?').bind(k).first<{ v: string }>())?.v ?? null;
}

/** Evita registros repetidos del mismo tipo con menos de 2 minutos de diferencia. */
async function duplicado(db: D1, empleadoId: number, tipo: string, ts: string): Promise<boolean> {
  const ult = await db
    .prepare('SELECT tipo, ts FROM registros WHERE empleado_id=? ORDER BY ts DESC LIMIT 1')
    .bind(empleadoId)
    .first<{ tipo: string; ts: string }>();
  return Boolean(ult && ult.tipo === tipo && Math.abs(Date.parse(ts) - Date.parse(ult.ts)) < 120000);
}

async function hoyDe(db: D1, empleadoId: number) {
  const desde = new Date(Date.now() - 36 * 3600e3).toISOString();
  const { results } = await db
    .prepare('SELECT tipo, ts FROM registros WHERE empleado_id=? AND ts>=? ORDER BY ts')
    .bind(empleadoId, desde)
    .all<{ tipo: string; ts: string }>();
  const hoy = fechaLocal(ahora());
  const delDia = results.filter((r) => fechaLocal(r.ts) === hoy);
  const ultimo = delDia[delDia.length - 1]?.tipo;
  const siguiente: TipoRegistro =
    !ultimo || ultimo === 'salida' ? 'entrada' : ultimo === 'inicio_descanso' ? 'fin_descanso' : 'salida';
  return { registros: delDia.map((r) => ({ tipo: r.tipo, hora: horaLocal(r.ts) })), siguiente };
}

/** Verifica una huella o rostro del celular y regresa el empleado. */
async function empleadoPorAsercion(db: D1, b: Record<string, unknown>, origen: string, rpId: string): Promise<Emp> {
  const credId = txt(b.credencial, 400);
  const a = b.asercion as DatosAsercion | undefined;
  if (!credId || !a?.clientDataJSON) throw new Error('Falta la verificación biométrica');
  const cred = await db.prepare('SELECT * FROM credenciales WHERE id=?').bind(credId).first<{ empleado_id: number; llave: string; alg: number; contador: number }>();
  if (!cred) throw new Error('Este celular no está dado de alta. Pide un código nuevo a tu empresa.');
  const { reto } = await verificaClientData(a.clientDataJSON, 'webauthn.get', origen);
  const r = await db.prepare("SELECT * FROM retos WHERE reto=? AND tipo='checar'").bind(reto).first<{ expira: string }>();
  if (!r || r.expira < ahora()) throw new Error('La solicitud expiró, intenta de nuevo');
  await db.prepare('DELETE FROM retos WHERE reto=?').bind(reto).run();
  const { contador } = await verificaAsercion(a, cred.llave, cred.alg, rpId);
  if (contador > 0 && contador <= cred.contador) throw new Error('Credencial clonada o repetida');
  await db.prepare('UPDATE credenciales SET contador=? WHERE id=?').bind(contador, credId).run();
  const emp = await db.prepare('SELECT * FROM empleados WHERE id=?').bind(cred.empleado_id).first<Emp>();
  if (!emp || !emp.activo) throw new Error('Empleado dado de baja');
  return emp;
}

async function adminDe(db: D1, request: Request): Promise<string | null> {
  const t = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!t) return null;
  const s = await db.prepare('SELECT usuario, expira FROM sesiones WHERE token=?').bind(await sha256hex(t)).first<{ usuario: string; expira: string }>();
  return s && s.expira > ahora() ? s.usuario : null;
}

async function dispositivoDe(db: D1, request: Request, tipo: string) {
  const t = (request.headers.get('x-dispositivo') || request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!t) return null;
  const d = await db
    .prepare('SELECT * FROM dispositivos WHERE token=? AND tipo=? AND activo=1')
    .bind(await sha256hex(t), tipo)
    .first<{ id: number; nombre: string; sucursal_id: number | null }>();
  if (d) await db.prepare('UPDATE dispositivos SET ultimo_contacto=? WHERE id=?').bind(ahora(), d.id).run();
  return d;
}

function csv(filas: (string | number | null)[][]): string {
  return '\ufeff' + filas.map((f) => f.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
}

const handler: APIRoute = async ({ params, request, locals, url }) => {
  const ctx = dbCliente(locals.runtime?.env, String(params.cliente));
  if (!ctx) return error('Cliente no encontrado', 404);
  const { db, cliente } = ctx;
  const ruta = String(params.ruta || '');
  const metodo = request.method;
  const origen = url.origin;
  const rpId = url.hostname;
  let b: Record<string, unknown> = {};
  if (metodo === 'POST') {
    const ct = request.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return error('Formato no válido', 415);
    if (ruta !== 'lector') {
      const o = request.headers.get('origin');
      if (o && o !== origen) return error('Origen no permitido', 403);
    }
    b = ((await request.json().catch(() => ({}))) as Record<string, unknown>) || {};
  }

  try {
    /* ---------------- Celular ---------------- */
    if (ruta === 'info' && metodo === 'GET') {
      return json({ empresa: (await cfg(db, 'razon_social')) || cliente.nombre });
    }

    if (ruta === 'alta/iniciar' && metodo === 'POST') {
      const emp = await db.prepare('SELECT * FROM empleados WHERE numero=? AND activo=1').bind(txt(b.numero, 30)).first<Emp>();
      if (!emp || !emp.celular || !emp.alta_codigo || (emp.alta_expira ?? '') < ahora() || !(await verificaSecreto(txt(b.codigo, 20), emp.alta_codigo))) {
        return error('Número de empleado o código de alta incorrectos o vencidos');
      }
      const reto = aleatorio();
      await db.prepare("INSERT INTO retos (reto, empleado_id, tipo, expira) VALUES (?,?,'alta',?)").bind(reto, emp.id, enMinutos(10)).run();
      return json({
        empleado: { id: emp.id, nombre: emp.nombre },
        opciones: {
          challenge: reto,
          rp: { id: rpId, name: 'Checador AFM' },
          user: { id: btoa(`${cliente.clave}:${emp.id}`).replace(/=+$/, ''), name: emp.numero, displayName: emp.nombre },
        },
      });
    }

    if (ruta === 'alta/finalizar' && metodo === 'POST') {
      const { reto } = await verificaClientData(txt(b.clientDataJSON, 4000), 'webauthn.create', origen);
      const r = await db.prepare("SELECT * FROM retos WHERE reto=? AND tipo='alta'").bind(reto).first<{ empleado_id: number; expira: string }>();
      if (!r || r.expira < ahora()) return error('El alta expiró, vuelve a intentarlo');
      const alg = Number(b.alg);
      if (![-7, -257].includes(alg) || !b.llave || !b.id) return error('Este celular no es compatible con la verificación biométrica');
      await db.prepare('DELETE FROM retos WHERE reto=?').bind(reto).run();
      await db
        .prepare('INSERT INTO credenciales (id, empleado_id, llave, alg, contador, equipo, creado) VALUES (?,?,?,?,0,?,?)')
        .bind(txt(b.id, 400), r.empleado_id, txt(b.llave, 2000), alg, txt(b.equipo, 120), ahora())
        .run();
      await db.prepare('UPDATE empleados SET alta_codigo=NULL, alta_expira=NULL WHERE id=?').bind(r.empleado_id).run();
      await bitacora(db, null, 'alta_celular', { empleado_id: r.empleado_id });
      const emp = await db.prepare('SELECT nombre FROM empleados WHERE id=?').bind(r.empleado_id).first<{ nombre: string }>();
      return json({ ok: true, nombre: emp?.nombre });
    }

    if (ruta === 'reto' && metodo === 'POST') {
      const reto = aleatorio();
      await db.prepare("INSERT INTO retos (reto, tipo, expira) VALUES (?, 'checar', ?)").bind(reto, enMinutos(5)).run();
      await db.prepare('DELETE FROM retos WHERE expira < ?').bind(ahora()).run();
      return json({ challenge: reto, rpId });
    }

    if (ruta === 'estado' && metodo === 'POST') {
      const cred = await db.prepare('SELECT empleado_id FROM credenciales WHERE id=?').bind(txt(b.credencial, 400)).first<{ empleado_id: number }>();
      if (!cred) return error('Este celular no está dado de alta', 404);
      const emp = await db.prepare('SELECT nombre, activo FROM empleados WHERE id=?').bind(cred.empleado_id).first<{ nombre: string; activo: number }>();
      if (!emp?.activo) return error('Empleado dado de baja', 404);
      return json({ nombre: emp.nombre, ...(await hoyDe(db, cred.empleado_id)) });
    }

    if (ruta === 'checar' && metodo === 'POST') {
      const tipo = txt(b.tipo, 20) as TipoRegistro;
      if (!TIPOS_REGISTRO.includes(tipo)) return error('Tipo de registro inválido');
      const emp = await empleadoPorAsercion(db, b, origen, rpId);
      const lat = num(b.lat), lng = num(b.lng), prec = num(b.precision);
      const suc = emp.sucursal_id ? await db.prepare('SELECT * FROM sucursales WHERE id=?').bind(emp.sucursal_id).first<Suc>() : null;
      let distancia: number | null = null;
      if (suc && suc.lat !== null && suc.lng !== null) {
        if (lat === null || lng === null) return error('Activa la ubicación del celular para checar');
        if (prec !== null && prec > 300) return error('La señal de ubicación es imprecisa. Sal a un lugar abierto e intenta de nuevo.');
        distancia = distanciaMetros(lat, lng, suc.lat, suc.lng);
        if (distancia > suc.radio + Math.min(prec ?? 0, 100)) {
          return error(`Estás a ${distancia} m de ${suc.nombre}. Debes estar dentro de ${suc.radio} m para checar.`);
        }
      }
      const ts = ahora();
      if (await duplicado(db, emp.id, tipo, ts)) return error('Ya registraste este movimiento hace un momento');
      await insertaRegistro(db, {
        empleado_id: emp.id, tipo, ts, origen: 'celular', metodo: 'biometria_celular+gps',
        lat, lng, precision: prec, distancia, sucursal_id: suc?.id ?? null,
      });
      return json({ ok: true, nombre: emp.nombre, tipo, hora: horaLocal(ts), distancia, ...(await hoyDe(db, emp.id)) });
    }

    if (ruta === 'mis-registros' && metodo === 'POST') {
      const emp = await empleadoPorAsercion(db, b, origen, rpId);
      const desde = new Date(Date.now() - 16 * 864e5).toISOString();
      const { results } = await db
        .prepare('SELECT tipo, ts, origen FROM registros WHERE empleado_id=? AND ts>=? ORDER BY ts DESC')
        .bind(emp.id, desde)
        .all<{ tipo: string; ts: string; origen: string }>();
      const acl = await db.prepare('SELECT fecha, tipo, hora_propuesta, motivo, estado, respuesta FROM aclaraciones WHERE empleado_id=? ORDER BY id DESC LIMIT 20').bind(emp.id).all();
      return json({
        nombre: emp.nombre,
        registros: results.map((r) => ({ fecha: fechaLocal(r.ts), hora: horaLocal(r.ts), tipo: r.tipo, origen: r.origen })),
        aclaraciones: acl.results,
      });
    }

    if (ruta === 'aclaracion' && metodo === 'POST') {
      const emp = await empleadoPorAsercion(db, b, origen, rpId);
      const fecha = txt(b.fecha, 10);
      const tipo = txt(b.tipo_registro, 20);
      const motivo = txt(b.motivo, 500);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !TIPOS_REGISTRO.includes(tipo as TipoRegistro) || !motivo) return error('Completa la fecha, el movimiento y el motivo');
      const dias = (Date.parse(fechaLocal(ahora())) - Date.parse(fecha)) / 864e5;
      if (dias < 0 || dias > 15) return error('Solo puedes pedir aclaraciones de los últimos 15 días');
      const hora = txt(b.hora, 5);
      if (hora && !/^\d{2}:\d{2}$/.test(hora)) return error('Hora inválida');
      await db
        .prepare('INSERT INTO aclaraciones (empleado_id, fecha, tipo, hora_propuesta, motivo, creado) VALUES (?,?,?,?,?,?)')
        .bind(emp.id, fecha, tipo, hora || null, motivo, ahora())
        .run();
      return json({ ok: true });
    }

    /* ---------------- Tableta ---------------- */
    if (ruta === 'tableta/vincular' && metodo === 'POST') {
      const codigo = txt(b.codigo, 20);
      const { results } = await db.prepare("SELECT * FROM dispositivos WHERE tipo='tableta' AND activo=1 AND vinculo_codigo IS NOT NULL").all<{ id: number; nombre: string; vinculo_codigo: string; vinculo_expira: string; sucursal_id: number | null }>();
      let disp = null;
      for (const d of results) if (d.vinculo_expira > ahora() && (await verificaSecreto(codigo, d.vinculo_codigo))) disp = d;
      if (!disp) return error('Código de vinculación incorrecto o vencido');
      const token = aleatorio();
      await db.prepare('UPDATE dispositivos SET token=?, vinculo_codigo=NULL, vinculo_expira=NULL, ultimo_contacto=? WHERE id=?').bind(await sha256hex(token), ahora(), disp.id).run();
      await bitacora(db, null, 'tableta_vinculada', { id: disp.id });
      const suc = disp.sucursal_id ? await db.prepare('SELECT * FROM sucursales WHERE id=?').bind(disp.sucursal_id).first<Suc>() : null;
      return json({ token, nombre: disp.nombre, sucursal: suc?.nombre ?? null, lector: Boolean(suc?.lector) });
    }

    if (ruta === 'tableta/estado' && metodo === 'GET') {
      const d = await dispositivoDe(db, request, 'tableta');
      if (!d) return error('Tableta no vinculada', 401);
      const suc = d.sucursal_id ? await db.prepare('SELECT * FROM sucursales WHERE id=?').bind(d.sucursal_id).first<Suc>() : null;
      return json({ nombre: d.nombre, sucursal: suc?.nombre ?? null, lector: Boolean(suc?.lector), geocerca: Boolean(suc && !suc.lector && suc.lat !== null) });
    }

    if (ruta === 'tableta/checar' && metodo === 'POST') {
      const d = await dispositivoDe(db, request, 'tableta');
      if (!d) return error('Tableta no vinculada', 401);
      const tipo = txt(b.tipo, 20) as TipoRegistro;
      if (!TIPOS_REGISTRO.includes(tipo)) return error('Tipo de registro inválido');
      const emp = await db.prepare('SELECT * FROM empleados WHERE numero=? AND activo=1').bind(txt(b.numero, 30)).first<Emp>();
      if (!emp || !(await verificaSecreto(txt(b.pin, 12), emp.pin))) return error('Número de empleado o PIN incorrectos');
      const foto = txt(b.foto, 400000);
      if (!/^data:image\/jpeg;base64,/.test(foto)) return error('Se requiere la foto para checar en la tableta');
      const suc = d.sucursal_id ? await db.prepare('SELECT * FROM sucursales WHERE id=?').bind(d.sucursal_id).first<Suc>() : null;
      const lat = num(b.lat), lng = num(b.lng), prec = num(b.precision);
      const sinConexion = b.sin_conexion ? 1 : 0;
      let ts = ahora();
      if (sinConexion) {
        const cap = txt(b.ts_captura, 30);
        const t = Date.parse(cap);
        if (!Number.isFinite(t) || t > Date.now() + 60000 || Date.now() - t > 72 * 3600e3) return error('Registro sin conexión con fecha inválida');
        ts = new Date(t).toISOString();
      }
      let distancia: number | null = null;
      let fuera = 0;
      if (suc && !suc.lector && suc.lat !== null && suc.lng !== null) {
        if (lat === null || lng === null) return error('La tableta no tiene ubicación. Activa el GPS.');
        distancia = distanciaMetros(lat, lng, suc.lat, suc.lng);
        if (distancia > suc.radio + Math.min(prec ?? 0, 100)) {
          if (!sinConexion) return error(`La tableta está a ${distancia} m de ${suc.nombre}, fuera de la geocerca.`);
          fuera = 1;
        }
      }
      if (await duplicado(db, emp.id, tipo, ts)) return error('Ya registraste este movimiento hace un momento');
      const id = await insertaRegistro(db, {
        empleado_id: emp.id, tipo, ts, ts_captura: sinConexion ? ts : null, origen: 'tableta',
        metodo: suc?.lector ? 'pin+foto (sucursal con lector)' : 'pin+foto+gps', lat, lng, precision: prec, distancia,
        sucursal_id: suc?.id ?? null, dispositivo_id: d.id, fuera_de_cerca: fuera, sin_conexion: sinConexion,
      });
      await db.prepare('INSERT INTO fotos (registro_id, img) VALUES (?,?)').bind(id, foto).run();
      return json({ ok: true, nombre: emp.nombre, tipo, hora: horaLocal(ts), ...(await hoyDe(db, emp.id)) });
    }

    if (ruta === 'tableta/siguiente' && metodo === 'POST') {
      const d = await dispositivoDe(db, request, 'tableta');
      if (!d) return error('Tableta no vinculada', 401);
      const emp = await db.prepare('SELECT * FROM empleados WHERE numero=? AND activo=1').bind(txt(b.numero, 30)).first<Emp>();
      if (!emp || !(await verificaSecreto(txt(b.pin, 12), emp.pin))) return error('Número de empleado o PIN incorrectos');
      return json({ nombre: emp.nombre, ...(await hoyDe(db, emp.id)) });
    }

    /* ---------------- Lector con API (otras marcas) ---------------- */
    if (ruta === 'lector' && metodo === 'POST') {
      const d = await dispositivoDe(db, request, 'lector');
      if (!d) return error('Lector no autorizado', 401);
      const emp = await db.prepare('SELECT * FROM empleados WHERE numero=? AND activo=1').bind(txt(b.numero, 30)).first<Emp>();
      if (!emp) return error('Empleado no encontrado', 404);
      const ts = b.ts && Number.isFinite(Date.parse(String(b.ts))) ? new Date(String(b.ts)).toISOString() : ahora();
      let tipo = txt(b.tipo, 20) as TipoRegistro;
      if (!TIPOS_REGISTRO.includes(tipo)) tipo = (await hoyDe(db, emp.id)).siguiente;
      if (await duplicado(db, emp.id, tipo, ts)) return json({ ok: true, duplicado: true });
      const m = txt(b.metodo, 20) === 'rostro' ? 'rostro_lector' : 'huella_lector';
      await insertaRegistro(db, { empleado_id: emp.id, tipo, ts, origen: 'lector', metodo: m, sucursal_id: d.sucursal_id, dispositivo_id: d.id });
      return json({ ok: true, nombre: emp.nombre, tipo, hora: horaLocal(ts) });
    }

    /* ---------------- Administración ---------------- */
    if (ruta === 'admin/estado' && metodo === 'GET') {
      const n = await db.prepare('SELECT COUNT(*) AS n FROM admins').first<{ n: number }>();
      return json({ empresa: (await cfg(db, 'razon_social')) || cliente.nombre, configurado: (n?.n ?? 0) > 0 });
    }

    if (ruta === 'admin/configurar-inicial' && metodo === 'POST') {
      const n = await db.prepare('SELECT COUNT(*) AS n FROM admins').first<{ n: number }>();
      if ((n?.n ?? 0) > 0) return error('El checador ya tiene administrador', 409);
      const setup = await cfg(db, 'setup_hash');
      const exp = await cfg(db, 'setup_expira');
      if (!setup || !exp || exp < ahora() || (await sha256hex(txt(b.codigo, 100))) !== setup) return error('Código de configuración incorrecto o vencido', 403);
      const usuario = txt(b.usuario, 40).toLowerCase();
      const pass = String(b.password ?? '');
      if (!/^[a-z0-9._-]{3,40}$/.test(usuario) || pass.length < 10) return error('Usuario de 3 a 40 caracteres y contraseña de al menos 10');
      await db.prepare('INSERT INTO admins (usuario, nombre, pass, creado) VALUES (?,?,?,?)').bind(usuario, txt(b.nombre, 120), await hashSecreto(pass), ahora()).run();
      await db.prepare("DELETE FROM config WHERE k IN ('setup_hash','setup_expira')").run();
      await bitacora(db, usuario, 'admin_creado', null);
      return json({ ok: true });
    }

    if (ruta === 'admin/login' && metodo === 'POST') {
      const usuario = txt(b.usuario, 40).toLowerCase();
      const a = await db.prepare('SELECT * FROM admins WHERE usuario=?').bind(usuario).first<{ pass: string }>();
      if (!a || !(await verificaSecreto(String(b.password ?? ''), a.pass))) {
        await bitacora(db, usuario, 'login_fallido', null);
        return error('Usuario o contraseña incorrectos', 401);
      }
      const token = aleatorio();
      await db.prepare('INSERT INTO sesiones (token, usuario, expira) VALUES (?,?,?)').bind(await sha256hex(token), usuario, enMinutos(12 * 60)).run();
      await db.prepare('DELETE FROM sesiones WHERE expira < ?').bind(ahora()).run();
      return json({ token, usuario });
    }

    if (ruta.startsWith('admin/')) {
      const admin = await adminDe(db, request);
      if (!admin) return error('Sesión vencida. Vuelve a iniciar sesión.', 401);
      const accion = ruta.slice(6);

      if (accion === 'logout' && metodo === 'POST') {
        const t = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
        await db.prepare('DELETE FROM sesiones WHERE token=?').bind(await sha256hex(t)).run();
        return json({ ok: true });
      }

      if (accion === 'datos' && metodo === 'GET') {
        const conf = await db.prepare('SELECT k, v FROM config').all<{ k: string; v: string }>();
        const config = Object.fromEntries(conf.results.filter((c) => !c.k.startsWith('setup')).map((c) => [c.k, c.v]));
        const suc = await db.prepare('SELECT * FROM sucursales ORDER BY nombre').all();
        const emp = await db
          .prepare(`SELECT e.id, e.numero, e.nombre, e.curp, e.puesto, e.sucursal_id, e.jornada, e.celular, e.confianza, e.activo,
                    (e.pin IS NOT NULL) AS tiene_pin, (e.alta_codigo IS NOT NULL AND e.alta_expira > ?) AS alta_pendiente,
                    (SELECT COUNT(*) FROM credenciales c WHERE c.empleado_id = e.id) AS celulares
                    FROM empleados e ORDER BY e.nombre`)
          .bind(ahora())
          .all();
        const disp = await db.prepare('SELECT id, tipo, nombre, sucursal_id, serie, (token IS NOT NULL) AS vinculado, ultimo_contacto, activo FROM dispositivos ORDER BY id').all();
        const pend = await db.prepare("SELECT COUNT(*) AS n FROM aclaraciones WHERE estado='pendiente'").first<{ n: number }>();
        return json({
          config, sucursales: suc.results, empleados: emp.results, dispositivos: disp.results,
          aclaracionesPendientes: pend?.n ?? 0, admin,
          jornadaMaxima: jornadaMaxima(Number(fechaLocal(ahora()).slice(0, 4))),
        });
      }

      if (accion === 'config' && metodo === 'POST') {
        for (const k of ['razon_social', 'registro_patronal', 'rfc']) {
          await db.prepare('INSERT OR REPLACE INTO config (k, v) VALUES (?,?)').bind(k, txt(b[k], 150)).run();
        }
        await bitacora(db, admin, 'config', b);
        return json({ ok: true });
      }

      if (accion === 'sucursal' && metodo === 'POST') {
        const nombre = txt(b.nombre, 100);
        if (!nombre) return error('Escribe el nombre de la sucursal');
        const lat = num(b.lat), lng = num(b.lng);
        if ((lat !== null && (lat < -90 || lat > 90)) || (lng !== null && (lng < -180 || lng > 180))) return error('Coordenadas inválidas');
        const radio = Math.min(Math.max(Number(b.radio) || 150, 30), 2000);
        const vals = [nombre, lat, lng, radio, b.lector ? 1 : 0, b.activo === false ? 0 : 1];
        if (b.id) await db.prepare('UPDATE sucursales SET nombre=?, lat=?, lng=?, radio=?, lector=?, activo=? WHERE id=?').bind(...vals, Number(b.id)).run();
        else await db.prepare('INSERT INTO sucursales (nombre, lat, lng, radio, lector, activo) VALUES (?,?,?,?,?,?)').bind(...vals).run();
        await bitacora(db, admin, 'sucursal', b);
        return json({ ok: true });
      }

      if (accion === 'empleado' && metodo === 'POST') {
        const numero = txt(b.numero, 30);
        const nombre = txt(b.nombre, 150);
        const curp = txt(b.curp, 18).toUpperCase();
        if (!numero || !nombre) return error('Número y nombre son obligatorios');
        if (curp && !/^[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z0-9]\d$/.test(curp)) return error('CURP inválida');
        const pin = txt(b.pin, 12);
        if (pin && !/^\d{4,8}$/.test(pin)) return error('El PIN debe tener de 4 a 8 números');
        const vals = [numero, nombre, curp || null, txt(b.puesto, 100) || null, num(b.sucursal_id), Number(b.jornada) || 46, b.celular === false ? 0 : 1, b.confianza ? 1 : 0, b.activo === false ? 0 : 1];
        if (b.id) {
          await db.prepare('UPDATE empleados SET numero=?, nombre=?, curp=?, puesto=?, sucursal_id=?, jornada=?, celular=?, confianza=?, activo=? WHERE id=?').bind(...vals, Number(b.id)).run();
          if (pin) await db.prepare('UPDATE empleados SET pin=? WHERE id=?').bind(await hashSecreto(pin), Number(b.id)).run();
        } else {
          await db
            .prepare('INSERT INTO empleados (numero, nombre, curp, puesto, sucursal_id, jornada, celular, confianza, activo, pin, creado) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
            .bind(...vals, pin ? await hashSecreto(pin) : null, ahora())
            .run();
        }
        await bitacora(db, admin, 'empleado', { ...b, pin: pin ? '***' : undefined });
        return json({ ok: true });
      }

      if (accion === 'empleado/codigo' && metodo === 'POST') {
        const codigo = codigoNumerico(8);
        await db.prepare('UPDATE empleados SET alta_codigo=?, alta_expira=? WHERE id=?').bind(await hashSecreto(codigo), enMinutos(72 * 60), Number(b.id)).run();
        await bitacora(db, admin, 'codigo_alta', { id: b.id });
        return json({ codigo, vence: '72 horas' });
      }

      if (accion === 'empleado/quitar-celulares' && metodo === 'POST') {
        await db.prepare('DELETE FROM credenciales WHERE empleado_id=?').bind(Number(b.id)).run();
        await bitacora(db, admin, 'quitar_celulares', { id: b.id });
        return json({ ok: true });
      }

      if (accion === 'dispositivo' && metodo === 'POST') {
        const tipo = txt(b.tipo, 10);
        const nombre = txt(b.nombre, 100);
        if (!['tableta', 'lector'].includes(tipo) || !nombre) return error('Indica el tipo y el nombre del dispositivo');
        const serie = txt(b.serie, 60) || null;
        const res = await db
          .prepare('INSERT INTO dispositivos (tipo, nombre, sucursal_id, serie, creado) VALUES (?,?,?,?,?)')
          .bind(tipo, nombre, num(b.sucursal_id), serie, ahora())
          .run();
        const id = res.meta.last_row_id;
        let codigo: string | null = null;
        let token: string | null = null;
        if (tipo === 'tableta') {
          codigo = codigoNumerico(8);
          await db.prepare('UPDATE dispositivos SET vinculo_codigo=?, vinculo_expira=? WHERE id=?').bind(await hashSecreto(codigo), enMinutos(24 * 60), id).run();
        } else if (!serie) {
          token = aleatorio();
          await db.prepare('UPDATE dispositivos SET token=? WHERE id=?').bind(await sha256hex(token), id).run();
        }
        if (tipo === 'lector' && b.sucursal_id) await db.prepare('UPDATE sucursales SET lector=1 WHERE id=?').bind(Number(b.sucursal_id)).run();
        await bitacora(db, admin, 'dispositivo', { tipo, nombre, serie });
        return json({ ok: true, id, codigo, token });
      }

      if (accion === 'dispositivo/codigo' && metodo === 'POST') {
        const codigo = codigoNumerico(8);
        await db.prepare("UPDATE dispositivos SET vinculo_codigo=?, vinculo_expira=?, token=NULL WHERE id=? AND tipo='tableta'").bind(await hashSecreto(codigo), enMinutos(24 * 60), Number(b.id)).run();
        return json({ codigo });
      }

      if (accion === 'dispositivo/baja' && metodo === 'POST') {
        await db.prepare('UPDATE dispositivos SET activo=0, token=NULL WHERE id=?').bind(Number(b.id)).run();
        await bitacora(db, admin, 'dispositivo_baja', { id: b.id });
        return json({ ok: true });
      }

      if (accion === 'registros' && metodo === 'GET') {
        const desde = url.searchParams.get('desde') || fechaLocal(ahora());
        const hasta = url.searchParams.get('hasta') || desde;
        const ini = new Date(`${desde}T00:00:00-06:00`).toISOString();
        const fin = new Date(new Date(`${hasta}T00:00:00-06:00`).getTime() + 864e5).toISOString();
        const emp = url.searchParams.get('empleado');
        const { results } = await db
          .prepare(`SELECT r.id, r.empleado_id, e.numero, e.nombre, r.tipo, r.ts, r.origen, r.metodo, r.distancia, r.fuera_de_cerca,
                    r.sin_conexion, r.corrige_id, r.nota, s.nombre AS sucursal, (f.registro_id IS NOT NULL) AS foto
                    FROM registros r JOIN empleados e ON e.id = r.empleado_id LEFT JOIN sucursales s ON s.id = r.sucursal_id
                    LEFT JOIN fotos f ON f.registro_id = r.id
                    WHERE r.ts >= ? AND r.ts < ? ${emp ? 'AND r.empleado_id = ?' : ''} ORDER BY r.ts DESC LIMIT 2000`)
          .bind(...(emp ? [ini, fin, Number(emp)] : [ini, fin]))
          .all<Record<string, unknown> & { ts: string }>();
        return json({ registros: results.map((r) => ({ ...r, fecha: fechaLocal(r.ts), hora: horaLocal(r.ts) })) });
      }

      if (accion === 'foto' && metodo === 'GET') {
        const f = await db.prepare('SELECT img FROM fotos WHERE registro_id=?').bind(Number(url.searchParams.get('id'))).first<{ img: string }>();
        return json({ img: f?.img ?? null });
      }

      if (accion === 'reporte' && metodo === 'GET') {
        const desde = url.searchParams.get('desde') || fechaLocal(ahora());
        const hasta = url.searchParams.get('hasta') || desde;
        const ini = new Date(`${desde}T00:00:00-06:00`).toISOString();
        const fin = new Date(new Date(`${hasta}T00:00:00-06:00`).getTime() + 864e5).toISOString();
        const emps = await db.prepare('SELECT id, numero, nombre, curp, puesto, jornada FROM empleados ORDER BY nombre').all<{ id: number; numero: string; nombre: string; curp: string; puesto: string; jornada: number }>();
        const regs = await db.prepare('SELECT empleado_id, tipo, ts FROM registros WHERE ts >= ? AND ts < ? ORDER BY ts').bind(ini, fin).all<{ empleado_id: number; tipo: string; ts: string }>();
        const anio = Number(desde.slice(0, 4));
        const conf = await db.prepare('SELECT k, v FROM config').all<{ k: string; v: string }>();
        const c = Object.fromEntries(conf.results.map((x) => [x.k, x.v]));
        const filas = emps.results.map((e) => {
          const dias = resumenPorDia(regs.results.filter((r) => r.empleado_id === e.id));
          const total = Math.round(dias.reduce((s, d) => s + d.trabajadas, 0) * 100) / 100;
          const semanas = Math.max(1, Math.round(((Date.parse(hasta) - Date.parse(desde)) / 864e5 + 1) / 7));
          const ordinarias = Math.min(total, e.jornada * semanas);
          return { ...e, dias, total, ordinarias, extras: Math.round((total - ordinarias) * 100) / 100 };
        });
        if (url.searchParams.get('formato') === 'csv') {
          const tabla: (string | number | null)[][] = [
            ['Empresa', c.razon_social || cliente.nombre, 'Registro patronal', c.registro_patronal || '', 'Periodo', `${desde} a ${hasta}`],
            [],
            ['Número', 'Nombre', 'CURP', 'Puesto', 'Fecha', 'Entrada', 'Salida', 'Horas trabajadas', 'Descanso (h)', 'Incompleto'],
          ];
          for (const f of filas) {
            for (const d of f.dias) {
              tabla.push([f.numero, f.nombre, f.curp, f.puesto, d.fecha, d.entrada ? horaLocal(d.entrada) : '', d.salida ? horaLocal(d.salida) : '', d.trabajadas, d.descanso, d.incompleto ? 'Sí' : '']);
            }
            tabla.push([f.numero, f.nombre, '', '', 'TOTAL', '', '', f.total, '', `Ordinarias ${f.ordinarias} / Extra ${f.extras}`]);
          }
          return new Response(csv(tabla), {
            headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="jornada-${desde}-${hasta}.csv"` },
          });
        }
        const datos = { empresa: c.razon_social || cliente.nombre, registro_patronal: c.registro_patronal || '', desde, hasta, jornadaMaxima: jornadaMaxima(anio), extrasMaximas: extrasMaximas(anio), empleados: filas };
        if (url.searchParams.get('formato') === 'json') {
          return new Response(JSON.stringify(datos, null, 2), {
            headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="jornada-${desde}-${hasta}.json"` },
          });
        }
        return json(datos);
      }

      if (accion === 'aclaraciones' && metodo === 'GET') {
        const { results } = await db
          .prepare('SELECT a.*, e.numero, e.nombre FROM aclaraciones a JOIN empleados e ON e.id = a.empleado_id ORDER BY a.estado = \'pendiente\' DESC, a.id DESC LIMIT 200')
          .all();
        return json({ aclaraciones: results });
      }

      if (accion === 'aclaracion/resolver' && metodo === 'POST') {
        const a = await db.prepare("SELECT * FROM aclaraciones WHERE id=? AND estado='pendiente'").bind(Number(b.id)).first<{ id: number; empleado_id: number; fecha: string; tipo: TipoRegistro; hora_propuesta: string | null }>();
        if (!a) return error('Aclaración no encontrada o ya resuelta');
        let registroId: number | null = null;
        if (b.aprobar) {
          const hora = txt(b.hora, 5) || a.hora_propuesta;
          if (!hora || !/^\d{2}:\d{2}$/.test(hora)) return error('Indica la hora correcta para registrar el ajuste');
          registroId = await insertaRegistro(db, {
            empleado_id: a.empleado_id, tipo: a.tipo, ts: new Date(`${a.fecha}T${hora}:00-06:00`).toISOString(),
            origen: 'ajuste', metodo: 'aclaracion_aprobada', nota: `Aclaración ${a.id} aprobada por ${admin}`,
          });
        }
        await db
          .prepare('UPDATE aclaraciones SET estado=?, respuesta=?, resuelto_por=?, registro_id=?, resuelto=? WHERE id=?')
          .bind(b.aprobar ? 'aprobada' : 'rechazada', txt(b.respuesta, 500), admin, registroId, ahora(), a.id)
          .run();
        await bitacora(db, admin, 'aclaracion', { id: a.id, aprobar: Boolean(b.aprobar) });
        return json({ ok: true });
      }

      if (accion === 'registro-manual' && metodo === 'POST') {
        const tipo = txt(b.tipo, 20) as TipoRegistro;
        const fecha = txt(b.fecha, 10), hora = txt(b.hora, 5), nota = txt(b.nota, 300);
        if (!TIPOS_REGISTRO.includes(tipo) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/^\d{2}:\d{2}$/.test(hora)) return error('Datos incompletos');
        if (!nota) return error('Escribe el motivo de la captura manual (por ejemplo, falla de luz o de internet)');
        await insertaRegistro(db, {
          empleado_id: Number(b.empleado_id), tipo, ts: new Date(`${fecha}T${hora}:00-06:00`).toISOString(),
          origen: 'ajuste', metodo: 'captura_manual', nota: `${nota} (capturó ${admin})`,
        });
        await bitacora(db, admin, 'registro_manual', b);
        return json({ ok: true });
      }

      if (accion === 'verificar' && metodo === 'GET') {
        return json(await verificaCadena(db));
      }

      if (accion === 'password' && metodo === 'POST') {
        const a = await db.prepare('SELECT pass FROM admins WHERE usuario=?').bind(admin).first<{ pass: string }>();
        if (!a || !(await verificaSecreto(String(b.actual ?? ''), a.pass))) return error('La contraseña actual no es correcta');
        if (String(b.nueva ?? '').length < 10) return error('La nueva contraseña debe tener al menos 10 caracteres');
        await db.prepare('UPDATE admins SET pass=? WHERE usuario=?').bind(await hashSecreto(String(b.nueva)), admin).run();
        return json({ ok: true });
      }

      if (accion === 'admin' && metodo === 'POST') {
        const usuario = txt(b.usuario, 40).toLowerCase();
        if (!/^[a-z0-9._-]{3,40}$/.test(usuario) || String(b.password ?? '').length < 10) return error('Usuario de 3 a 40 caracteres y contraseña de al menos 10');
        await db.prepare('INSERT INTO admins (usuario, nombre, pass, creado) VALUES (?,?,?,?)').bind(usuario, txt(b.nombre, 120), await hashSecreto(String(b.password)), ahora()).run();
        await bitacora(db, admin, 'admin_nuevo', { usuario });
        return json({ ok: true });
      }
    }

    return error('Ruta no encontrada', 404);
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Error';
    if (/UNIQUE/i.test(msg)) return error('Ya existe un registro con ese número o identificador');
    console.error('checador', ruta, msg);
    return error(msg.length < 160 ? msg : 'No se pudo completar la operación', 400);
  }
};

export const GET = handler;
export const POST = handler;
