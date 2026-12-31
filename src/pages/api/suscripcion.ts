/**
 * POST /api/suscripcion — alta a las novedades fiscales.
 * Avisa por correo (SMTP del buzón de AFM) cada nueva suscripción.
 */
import type { APIRoute } from 'astro';
import { getDestinatario, getSmtpConfig, json, origenPermitido } from '@/lib/correo';
import { conTiempoLimite, enviarSmtp } from '@/lib/smtp';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  const runtimeEnv = locals.runtime?.env;
  if (!origenPermitido(request)) return json({ ok: false, error: 'Origen no permitido' }, 403);

  let d: Record<string, unknown>;
  try {
    d = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: 'Solicitud inválida' }, 400);
  }
  if (String(d.sitio_web ?? '').trim() !== '') return json({ ok: true });
  const abierto = Number(d.t ?? 0);
  if (abierto > 0 && Date.now() - abierto < 2000) return json({ ok: true });

  const correo = String(d.correo ?? '').trim().slice(0, 160);
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(correo) || d.privacidad !== true) {
    return json({ ok: false, error: 'Datos inválidos' }, 400);
  }

  const cfg = getSmtpConfig(runtimeEnv);
  if (!cfg) return json({ ok: false, error: 'Correo no configurado' }, 503);
  const to = await getDestinatario(runtimeEnv, cfg);
  const ahora = new Date().toLocaleString('es-MX', { timeZone: 'America/Mexico_City' });

  try {
    await conTiempoLimite(
      enviarSmtp(cfg, {
        from: cfg.user,
        fromName: 'Página web AFM',
        to,
        replyTo: correo,
        replyName: correo,
        subject: `Nueva suscripción a novedades: ${correo}`,
        text: [
          'Nueva suscripción a las novedades de www.afmcontadores.com',
          '',
          `Correo: ${correo}`,
          `Fecha:  ${ahora}`,
          '',
          'La persona aceptó el aviso de privacidad y recibir correos de AFM.',
          'Agrega este correo a tu lista de distribución de novedades.',
        ].join('\n'),
      }),
      20000,
    );
  } catch (e) {
    console.error('Fallo SMTP suscripción:', e instanceof Error ? e.message : e);
    return json({ ok: false, error: 'No se pudo registrar' }, 502);
  }
  return json({ ok: true });
};

export const ALL: APIRoute = () => json({ ok: false, error: 'Método no permitido' }, 405);
