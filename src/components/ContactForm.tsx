import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import styles from './ContactForm.module.css';


const SERVICIOS_OPCIONES: Record<string, string> = {
  auditoria: 'Auditoría & Compliance',
  fiscal: 'Fiscal',
  legal: 'Legal',
  bps: 'Business Process Solutions',
  productos: 'ERP / Punto de Venta / Reloj Checador AFM',
  servicio: 'Servicio / prácticas profesionales',
};

export default function ContactForm() {
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [telefono, setTelefono] = useState('');
  const [servicio, setServicio] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [privacidad, setPrivacidad] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  const abiertoEn = useRef(Date.now());

  useEffect(() => {
    const pre = new URLSearchParams(window.location.search).get('servicio');
    if (pre && pre in SERVICIOS_OPCIONES) setServicio(pre);
  }, []);

  const [errores, setErrores] = useState<string[]>([]);
  const [exito, setExito] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setExito('');

    // Honeypot: silently pretend success for bots.
    if (honeypot.trim() !== '') {
      setExito(
        'Tu consulta ha sido enviada con éxito. Nos pondremos en contacto contigo a la brevedad.',
      );
      return;
    }

    const listaErrores: string[] = [];
    const nombreLimpio = nombre.trim();
    const correoLimpio = correo.trim();
    const telefonoLimpio = telefono.trim();
    const mensajeLimpio = mensaje.trim();

    if (!nombreLimpio || nombreLimpio.length > 120) {
      listaErrores.push('Ingresa tu nombre completo.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoLimpio)) {
      listaErrores.push('Ingresa un correo electrónico válido.');
    }
    if (telefonoLimpio && !/^[0-9+()\-\s.]{7,20}$/.test(telefonoLimpio)) {
      listaErrores.push('Revisa el número de teléfono.');
    }
    if (!(servicio in SERVICIOS_OPCIONES)) {
      listaErrores.push('Selecciona un servicio de interés válido.');
    }
    if (!mensajeLimpio || mensajeLimpio.length > 3000) {
      listaErrores.push('Escribe el mensaje o resumen de tu consulta.');
    }
    if (!privacidad) {
      listaErrores.push('Debes aceptar el aviso de privacidad y la política de tratamiento de datos personales.');
    }

    if (listaErrores.length > 0) {
      setErrores(listaErrores);
      return;
    }

    setErrores([]);
    setEnviando(true);

    try {
      const response = await fetch('/api/contacto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          nombre: nombreLimpio,
          correo: correoLimpio,
          telefono: telefonoLimpio,
          servicio,
          mensaje: mensajeLimpio,
          privacidad,
          sitio_web: honeypot,
          t: abiertoEn.current,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as { ok?: boolean };
      if (!response.ok || !result.ok) {
        throw new Error('No se pudo procesar el envío.');
      }

      setExito(
        'Tu consulta ha sido enviada con éxito. Nos pondremos en contacto contigo a la brevedad.',
      );
      setNombre('');
      setCorreo('');
      setTelefono('');
      setServicio('');
      setMensaje('');
      setPrivacidad(false);
    } catch {
      setErrores([
        'No se pudo enviar el mensaje en este momento. Por favor inténtalo más tarde o contáctanos por WhatsApp.',
      ]);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <article className="contacto-formulario">
      <h3>Solicite su Asesoría Personalizada</h3>

      {exito && (
        <div className="alerta-exito" role="status">
          <p>{exito}</p>
        </div>
      )}

      {errores.length > 0 && (
        <div className="alerta-error" role="alert">
          {errores.map((err) => (
            <p key={err}>{err}</p>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="form-contacto" noValidate>
        <div className="campo-verificacion" aria-hidden="true">
          <label htmlFor="sitio_web">Sitio web</label>
          <input
            type="text"
            id="sitio_web"
            name="sitio_web"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
        </div>

        <div className="form-fila">
          <div className="form-campo">
            <label htmlFor="nombre">
              Nombre Completo <span className="requerido">*</span>
            </label>
            <input
              type="text"
              id="nombre"
              name="nombre"
              placeholder="Nombre completo"
              maxLength={120}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
            />
          </div>

          <div className="form-campo">
            <label htmlFor="correo">
              Correo Electrónico <span className="requerido">*</span>
            </label>
            <input
              type="email"
              id="correo"
              name="correo"
              placeholder="ejemplo@empresa.com"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="form-fila">
          <div className="form-campo">
            <label htmlFor="telefono">
              Número de teléfono <span className="opcional">(Opcional)</span>
            </label>
            <input
              type="tel"
              id="telefono"
              name="telefono"
              placeholder="+52 921 255 2550"
              maxLength={20}
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
            />
          </div>

          <div className="form-campo">
            <label htmlFor="servicio">
              Servicio de Interés <span className="requerido">*</span>
            </label>
            <select
              id="servicio"
              name="servicio"
              value={servicio}
              onChange={(e) => setServicio(e.target.value)}
              required
            >
              <option value="" disabled>
                Seleccione un servicio...
              </option>
              {Object.entries(SERVICIOS_OPCIONES).map(([clave, etiqueta]) => (
                <option key={clave} value={clave}>
                  {etiqueta}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-campo">
          <label htmlFor="mensaje">
            Mensaje de su consulta <span className="requerido">*</span>
          </label>
          <textarea
            id="mensaje"
            name="mensaje"
            rows={4}
            maxLength={3000}
            placeholder="Describa brevemente su situación, dudas tributarias o requerimiento contable..."
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            required
          />
        </div>

        <label className="form-check">
          <input
            type="checkbox"
            name="privacidad"
            checked={privacidad}
            onChange={(e) => setPrivacidad(e.target.checked)}
            required
          />
          <span>
            He leído el{' '}
            <a href="/aviso-de-privacidad" target="_blank" rel="noopener">
              Aviso de privacidad
            </a>{' '}
            y acepto la{' '}
            <a href="/politica-de-datos-personales" target="_blank" rel="noopener">
              Política de tratamiento de datos personales
            </a>
          </span>
        </label>

        <button
          type="submit"
          className={`btn-enviar ${enviando ? styles.btnEnviando : ''}`}
          disabled={enviando}
        >
          <img src="/assets/img/icon-send.svg" alt="" width="16" height="14" />
          <span>{enviando ? 'Enviando...' : 'Enviar Consulta'}</span>
        </button>
      </form>
    </article>
  );
}
