/**
 * Lectores de huella o rostro ZKTeco y compatibles (protocolo ADMS / "PUSH").
 * El lector se configura con el servidor www.afmcontadores.com y envía sus marcas a /iclock/cdata.
 * Se identifica por su número de serie, dado de alta en el panel del checador del cliente.
 */
import type { APIRoute } from 'astro';
import { CLIENTES, dbCliente, type D1 } from '@/lib/checador/clientes';
import { ahora, insertaRegistro, type TipoRegistro } from '@/lib/checador/core';

export const prerender = false;

const texto = (t: string, status = 200) =>
  new Response(t, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

const ESTADO: Record<string, TipoRegistro> = {
  '0': 'entrada',
  '1': 'salida',
  '2': 'inicio_descanso',
  '3': 'fin_descanso',
  '4': 'entrada',
  '5': 'salida',
};

function metodoVerificacion(v: string): string {
  if (v === '15' || v === '25') return 'rostro_lector';
  if (v === '1') return 'huella_lector';
  if (v === '4' || v === '2') return 'tarjeta_lector';
  if (v === '0' || v === '3') return 'clave_lector';
  return 'lector';
}

async function buscaLector(env: unknown, serie: string) {
  for (const clave of Object.keys(CLIENTES)) {
    const ctx = dbCliente(env, clave);
    if (!ctx) continue;
    const d = await ctx.db
      .prepare("SELECT id, sucursal_id FROM dispositivos WHERE serie=? AND tipo='lector' AND activo=1")
      .bind(serie)
      .first<{ id: number; sucursal_id: number | null }>();
    if (d) return { db: ctx.db, d };
  }
  return null;
}

async function siguiente(db: D1, empleadoId: number, ts: string): Promise<TipoRegistro> {
  const ult = await db
    .prepare('SELECT tipo FROM registros WHERE empleado_id=? AND ts<=? ORDER BY ts DESC LIMIT 1')
    .bind(empleadoId, ts)
    .first<{ tipo: string }>();
  return !ult || ult.tipo === 'salida' ? 'entrada' : ult.tipo === 'inicio_descanso' ? 'fin_descanso' : 'salida';
}

const handler: APIRoute = async ({ params, request, url, locals }) => {
  const ruta = String(params.ruta || '');
  const serie = (url.searchParams.get('SN') || '').trim().slice(0, 60);
  if (!serie) return texto('OK');
  const env = locals.runtime?.env;
  const lector = await buscaLector(env, serie);
  if (!lector) return texto('OK');
  const { db, d } = lector;
  await db.prepare('UPDATE dispositivos SET ultimo_contacto=? WHERE id=?').bind(ahora(), d.id).run();

  if (ruta === 'cdata' && request.method === 'GET') {
    return texto(
      [
        `GET OPTION FROM: ${serie}`,
        'ATTLOGStamp=None',
        'OPERLOGStamp=9999',
        'ATTPHOTOStamp=None',
        'ErrorDelay=30',
        'Delay=10',
        'TransTimes=00:00;14:05',
        'TransInterval=1',
        'TransFlag=TransData AttLog',
        'TimeZone=-6',
        'Realtime=1',
        'Encrypt=None',
      ].join('\n'),
    );
  }

  if (ruta === 'cdata' && request.method === 'POST') {
    const tabla = url.searchParams.get('table') || '';
    const cuerpo = (await request.text()).slice(0, 200000);
    if (tabla !== 'ATTLOG') return texto('OK');
    let n = 0;
    for (const linea of cuerpo.split(/\r?\n/)) {
      const [pin, fechaHora, estado = '', verifica = ''] = linea.split('\t');
      if (!pin || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(fechaHora || '')) continue;
      const emp = await db.prepare('SELECT id FROM empleados WHERE numero=? AND activo=1').bind(pin.trim()).first<{ id: number }>();
      if (!emp) continue;
      const ts = new Date(`${fechaHora.replace(' ', 'T')}-06:00`).toISOString();
      const existe = await db
        .prepare('SELECT id FROM registros WHERE empleado_id=? AND ts=? AND dispositivo_id=?')
        .bind(emp.id, ts, d.id)
        .first();
      if (existe) continue;
      const tipo = ESTADO[estado.trim()] ?? (await siguiente(db, emp.id, ts));
      await insertaRegistro(db, {
        empleado_id: emp.id, tipo, ts, ts_captura: ts, origen: 'lector', metodo: metodoVerificacion(verifica.trim()),
        sucursal_id: d.sucursal_id, dispositivo_id: d.id,
      });
      n++;
    }
    return texto(`OK: ${n}`);
  }

  return texto('OK');
};

export const GET = handler;
export const POST = handler;
