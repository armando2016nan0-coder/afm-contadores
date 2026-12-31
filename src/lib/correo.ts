import { getEnvVar, type RuntimeEnv } from '@/lib/env';
import { getSiteContact } from '@/lib/site-config';
import type { SmtpConfig } from '@/lib/smtp';

/** Configuración SMTP del buzón de AFM en cPanel; null si falta la contraseña. */
export function getSmtpConfig(runtimeEnv: RuntimeEnv | undefined): SmtpConfig | null {
  const pass = getEnvVar(runtimeEnv, 'SMTP_PASS');
  if (!pass) return null;
  return {
    user: getEnvVar(runtimeEnv, 'SMTP_USER') || 'contacto@afmcontadores.com',
    host: getEnvVar(runtimeEnv, 'SMTP_HOST') || 'mail.afmcontadores.com',
    port: Number(getEnvVar(runtimeEnv, 'SMTP_PORT') || 465),
    pass,
  };
}

export async function getDestinatario(runtimeEnv: RuntimeEnv | undefined, cfg: SmtpConfig): Promise<string> {
  return getEnvVar(runtimeEnv, 'MAIL_TO') || (await getSiteContact(runtimeEnv)).correo || cfg.user;
}

export function origenPermitido(request: Request): boolean {
  const origen = request.headers.get('origin');
  return !origen || new URL(origen).host === new URL(request.url).host;
}

export const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
