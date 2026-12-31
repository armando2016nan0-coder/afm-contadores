/**
 * POST /api/contacto — recibe el formulario de contacto y lo envía por SMTP
 * al buzón de AFM en cPanel.
 *
 * Variables en Cloudflare Pages (Settings > Variables and Secrets):
 *   SMTP_PASS  (secreto, obligatoria)  contraseña del buzón que envía
 *   SMTP_USER  (opcional)  buzón que envía    — por omisión contacto@afmcontadores.com
 *   SMTP_HOST  (opcional)  servidor de correo — por omisión mail.afmcontadores.com
 *   SMTP_PORT  (opcional)  puerto SSL         — por omisión 465
 *   MAIL_TO    (opcional)  quién recibe       — por omisión el correo de contacto del sitio
 */
import type { APIRoute } from 'astro';
import { getEnvVar } from '@/lib/env';
import { getSiteContact } from '@/lib/site-config';
import { conTiempoLimite, enviarSmtp } from '@/lib/smtp';

export const prerender = false;

const SERVICIOS: Record<string, string> = {
  auditoria: 'Auditoría & Compliance',
  fiscal: 'Fiscal',
  legal: 'Legal',
  bps: 'Business Process Solutions',
  servicio: 'Servicio / prácticas profesionales',
};

const LIMITES = { nombre: 120, correo: 160, telefono: 20, servicio: 20, mensaje: 3000 } as const;

const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });

export const POST: APIRoute = async ({ request, locals }) => {
  const runtimeEnv = locals.runtime?.env;

  // Solo se aceptan envíos desde el propio sitio.
  const origen = request.headers.get('origin');
  if (origen && new URL(origen).host !== new URL(request.url).host) {
    return json({ ok: false, error: 'Origen no permitido' }, 403);
  }

  let d: Record<string, unknown>;
  try {
    d = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: 'Solicitud inválida' }, 400);
  }

  // Trampa para robots: si el campo oculto viene lleno, fingimos éxito y no enviamos nada.
  if (String(d.sitio_web ?? '').trim() !== '') return json({ ok: true });
  // Un envío hecho en menos de 3 segundos desde que cargó el formulario es de un robot.
  const abierto = Number(d.t ?? 0);
  if (abierto > 0 && Date.now() - abierto < 3000) return json({ ok: true });

  const f = {} as Record<keyof typeof LIMITES, string>;
  for (const k of Object.keys(LIMITES) as (keyof typeof LIMITES)[]) {
    f[k] = String(d[k] ?? '').trim().slice(0, LIMITES[k]);
  }

  const errores: string[] = [];
  if (!f.nombre) errores.push('nombre');
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(f.correo)) errores.push('correo');
  if (f.telefono && !/^[0-9+()\-\s.]{7,20}$/.test(f.telefono)) errores.push('telefono');
  if (!(f.servicio in SERVICIOS)) errores.push('servicio');
  if (!f.mensaje) errores.push('mensaje');
  if (d.privacidad !== true) errores.push('privacidad');
  if (errores.length) return json({ ok: false, error: 'Campos inválidos: ' + errores.join(', ') }, 400);

  const pass = getEnvVar(runtimeEnv, 'SMTP_PASS');
  if (!pass) return json({ ok: false, error: 'Correo no configurado' }, 503);

  const user = getEnvVar(runtimeEnv, 'SMTP_USER') || 'contacto@afmcontadores.com';
  const host = getEnvVar(runtimeEnv, 'SMTP_HOST') || 'mail.afmcontadores.com';
  const port = Number(getEnvVar(runtimeEnv, 'SMTP_PORT') || 465);
  const to = getEnvVar(runtimeEnv, 'MAIL_TO') || (await getSiteContact(runtimeEnv)).correo || user;

  const servicio = SERVICIOS[f.servicio];
  const ahora = new Date().toLocaleString('es-MX', { timeZone: 'America/Mexico_City' });
  const texto = [
    'Nueva consulta desde el formulario de www.afmcontadores.com',
    '',
    `Servicio de interés: ${servicio}`,
    `Nombre:              ${f.nombre}`,
    `Correo:              ${f.correo}`,
    `Teléfono:            ${f.telefono || '—'}`,
    `Fecha:               ${ahora}`,
    '',
    'Mensaje:',
    f.mensaje,
    '',
    '—',
    'Responde a este correo para contestarle directamente a quien escribió.',
  ].join('\n');

  try {
    await conTiempoLimite(
      enviarSmtp(
        { host, port, user, pass },
        {
          from: user,
          fromName: 'Página web AFM',
          to,
          replyTo: f.correo,
          replyName: f.nombre,
          subject: `Nueva consulta web: ${servicio} — ${f.nombre}`,
          text: texto,
        },
      ),
      20000,
    );
  } catch (e) {
    console.error('Fallo SMTP:', e instanceof Error ? e.message : e);
    return json({ ok: false, error: 'No se pudo enviar' }, 502);
  }
  return json({ ok: true });
};

export const ALL: APIRoute = () => json({ ok: false, error: 'Método no permitido' }, 405);
