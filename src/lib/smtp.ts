/**
 * Envío de correo por SMTP directo al servidor de correo de cPanel,
 * usando sockets TCP de Cloudflare (sin servicios de terceros).
 */
import { connect } from 'cloudflare:sockets';

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
}

export interface SmtpMensaje {
  from: string;
  fromName: string;
  to: string;
  replyTo: string;
  replyName: string;
  subject: string;
  text: string;
}

const sinSaltos = (s: string) => String(s).replace(/[\r\n]+/g, ' ');

function b64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

const encabezado = (s: string) => `=?UTF-8?B?${b64(sinSaltos(s))}?=`;

function partirLineas(s: string, n = 76): string {
  const out: string[] = [];
  for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n));
  return out.join('\r\n');
}

export function conTiempoLimite<T>(promesa: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promesa,
    new Promise<T>((_, rej) => setTimeout(() => rej(new Error('Tiempo agotado')), ms)),
  ]);
}

export async function enviarSmtp(cfg: SmtpConfig, m: SmtpMensaje): Promise<void> {
  const socket = connect(
    { hostname: cfg.host, port: cfg.port },
    { secureTransport: 'on', allowHalfOpen: false },
  );
  const writer = socket.writable.getWriter();
  const reader = socket.readable.getReader();
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  let buf = '';

  async function leerRespuesta(): Promise<{ codigo: number; texto: string }> {
    for (;;) {
      const lineas = buf.split('\r\n');
      for (let i = 0; i < lineas.length - 1; i++) {
        if (/^\d{3} /.test(lineas[i])) {
          const codigo = Number(lineas[i].slice(0, 3));
          const texto = lineas.slice(0, i + 1).join(' | ');
          buf = lineas.slice(i + 1).join('\r\n');
          return { codigo, texto };
        }
      }
      const { value, done } = await reader.read();
      if (done) throw new Error('El servidor cerró la conexión');
      buf += dec.decode(value, { stream: true });
    }
  }

  async function cmd(linea: string | null, esperados: number[], ocultar = false) {
    if (linea !== null) await writer.write(enc.encode(linea + '\r\n'));
    const r = await leerRespuesta();
    if (!esperados.includes(r.codigo)) {
      throw new Error(
        `SMTP ${r.codigo} tras ${ocultar ? '[credencial]' : linea ?? 'saludo'}: ${r.texto}`,
      );
    }
    return r;
  }

  const dominio = (m.from.split('@')[1] || 'afmcontadores.com').trim();
  try {
    await cmd(null, [220]);
    await cmd(`EHLO ${dominio}`, [250]);
    await cmd('AUTH LOGIN', [334]);
    await cmd(b64(cfg.user), [334], true);
    await cmd(b64(cfg.pass), [235], true);
    await cmd(`MAIL FROM:<${sinSaltos(m.from)}>`, [250]);
    await cmd(`RCPT TO:<${sinSaltos(m.to)}>`, [250, 251]);
    await cmd('DATA', [354]);

    const id = `${Date.now()}.${Math.random().toString(36).slice(2)}@${dominio}`;
    const mensaje = [
      `From: ${encabezado(m.fromName)} <${sinSaltos(m.from)}>`,
      `To: <${sinSaltos(m.to)}>`,
      `Reply-To: ${encabezado(m.replyName)} <${sinSaltos(m.replyTo)}>`,
      `Subject: ${encabezado(m.subject)}`,
      `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
      `Message-ID: <${id}>`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      partirLineas(b64(m.text.replace(/\r?\n/g, '\r\n'))),
      '.',
    ].join('\r\n');
    await cmd(mensaje, [250]);
    try {
      await cmd('QUIT', [221]);
    } catch {
      /* sin importancia */
    }
  } finally {
    try {
      await writer.close();
    } catch {}
    try {
      socket.close();
    } catch {}
  }
}
