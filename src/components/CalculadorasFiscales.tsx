import { useState, type SyntheticEvent } from 'react';
import { formatMxn } from '@/lib/isr';
import {
  calcularIva,
  calcularResicoPf,
  calcularRetenciones,
  calcularSubsidio2027,
  SUBSIDIO_2027,
  TIPOS_EMISOR,
  type ModoIva,
  type TipoEmisor,
} from '@/lib/calculos-fiscales';
import styles from './IsrCalculator.module.css';

type Campo =
  | { tipo: 'monto'; nombre: string; etiqueta: string; ayuda?: string; opcional?: boolean }
  | { tipo: 'select'; nombre: string; etiqueta: string; opciones: [string, string][]; ayuda?: string }
  | { tipo: 'check'; nombre: string; etiqueta: string };

interface Resultado {
  principal: { etiqueta: string; valor: string; estado?: string };
  filas: [string, string][];
}

interface Props {
  id: string;
  titulo: string;
  descripcion: string;
  campos: Campo[];
  boton: string;
  nota: string;
  calcular: (v: Record<string, string>) => Resultado;
}

const MONTO = /^\d{1,10}(?:\.\d{1,2})?$/;

function Calculadora({ id, titulo, descripcion, campos, boton, nota, calcular }: Props) {
  const inicial: Record<string, string> = {};
  for (const c of campos) {
    inicial[c.nombre] = c.tipo === 'select' ? c.opciones[0][0] : c.tipo === 'check' ? '1' : '';
  }
  const [valores, setValores] = useState(inicial);
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const set = (k: string, v: string) => setValores((p) => ({ ...p, [k]: v }));

  function enviar(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    for (const c of campos) {
      if (c.tipo !== 'monto') continue;
      const v = valores[c.nombre].trim();
      if (!v && c.opcional) continue;
      if (!MONTO.test(v)) {
        setError(`Revisa el campo "${c.etiqueta}": usa números con hasta dos decimales.`);
        setResultado(null);
        return;
      }
    }
    try {
      setResultado(calcular(valores));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo calcular.');
      setResultado(null);
    }
  }

  return (
    <section className="isr" id={id} aria-labelledby={`${id}-titulo`}>
      <div className="isr-encabezado">
        <h2 id={`${id}-titulo`}>{titulo}</h2>
        <p>{descripcion}</p>
      </div>
      <div className="isr-contenido">
        <section className="isr-formulario" aria-label="Datos">
          <h3>Datos</h3>
          {error && (
            <p className="isr-alerta" role="alert">
              {error}
            </p>
          )}
          <form onSubmit={enviar} noValidate>
            {campos.map((c) => {
              const fid = `${id}-${c.nombre}`;
              if (c.tipo === 'check') {
                return (
                  <label key={c.nombre} className="form-check" style={{ marginBottom: 24 }}>
                    <input
                      type="checkbox"
                      checked={valores[c.nombre] === '1'}
                      onChange={(e) => set(c.nombre, e.target.checked ? '1' : '')}
                    />
                    <span>{c.etiqueta}</span>
                  </label>
                );
              }
              return (
                <div className="isr-campo" key={c.nombre}>
                  <label htmlFor={fid}>{c.etiqueta}</label>
                  {c.tipo === 'monto' ? (
                    <div className="isr-monto">
                      <span className="isr-simbolo" aria-hidden="true">
                        $
                      </span>
                      <input
                        type="number"
                        id={fid}
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        inputMode="decimal"
                        value={valores[c.nombre]}
                        onChange={(e) => set(c.nombre, e.target.value)}
                      />
                    </div>
                  ) : (
                    <select id={fid} value={valores[c.nombre]} onChange={(e) => set(c.nombre, e.target.value)}>
                      {c.opciones.map(([v, t]) => (
                        <option key={v} value={v}>
                          {t}
                        </option>
                      ))}
                    </select>
                  )}
                  {c.ayuda && <small>{c.ayuda}</small>}
                </div>
              );
            })}
            <div className={styles.acciones}>
              <button type="submit" className="btn-enviar">
                {boton}
              </button>
              {resultado && (
                <button
                  type="button"
                  className={styles.btnLimpiar}
                  onClick={() => {
                    setValores(inicial);
                    setResultado(null);
                    setError('');
                  }}
                >
                  Limpiar
                </button>
              )}
            </div>
          </form>
        </section>
        <section className="isr-resultados" aria-label="Resultado">
          <h3>Resultado</h3>
          <div className="isr-resultado-principal" aria-live="polite">
            <span>{resultado ? resultado.principal.etiqueta : 'Resultado'}</span>
            <p className="isr-cantidad">{resultado ? resultado.principal.valor : '—'}</p>
            {resultado?.principal.estado && <span className="isr-estado">{resultado.principal.estado}</span>}
          </div>
          {resultado && (
            <dl className="isr-resumen">
              {resultado.filas.map(([dt, dd]) => (
                <div className="isr-resumen-fila" key={dt}>
                  <dt>{dt}</dt>
                  <dd>{dd}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className={styles.nota}>{nota}</p>
        </section>
      </div>
    </section>
  );
}

const n = (v: string) => Number(v || 0);

export function CalculadoraSubsidio() {
  return (
    <Calculadora
      id="subsidio"
      titulo="Subsidio para el empleo 2027"
      descripcion="Revisa si el trabajador tiene derecho al subsidio y de cuánto es en el mes."
      boton="Calcular subsidio"
      campos={[
        { tipo: 'monto', nombre: 'ingreso', etiqueta: 'Ingresos por salarios del mes (MXN)', ayuda: 'Suma de los ingresos gravados y exentos por salarios del mes.' },
        { tipo: 'select', nombre: 'mes', etiqueta: 'Mes', opciones: [['feb', 'Febrero a diciembre'], ['ene', 'Enero 2027']] },
      ]}
      nota={`Decreto publicado en el DOF el 28/12/2026: ${formatMxn(SUBSIDIO_2027.mensual)} mensuales (17.13% de la UMA mensual), ${formatMxn(SUBSIDIO_2027.mensualEnero)} en enero, para ingresos de hasta ${formatMxn(SUBSIDIO_2027.limiteIngresosMensual)} al mes. Para periodos menores a un mes se aplica la parte proporcional (${formatMxn(SUBSIDIO_2027.diario)} por día).`}
      calcular={(v) => {
        const r = calcularSubsidio2027(n(v.ingreso), v.mes === 'ene');
        return {
          principal: {
            etiqueta: 'Subsidio mensual',
            valor: formatMxn(r.subsidio),
            estado: r.aplica ? 'Sí aplica el subsidio' : 'No aplica: los ingresos superan el límite',
          },
          filas: [
            ['Ingresos del mes', formatMxn(r.ingresoMensual)],
            ['Límite de ingresos', formatMxn(r.limite)],
          ],
        };
      }}
    />
  );
}

export function CalculadoraResico() {
  return (
    <Calculadora
      id="resico"
      titulo="RESICO personas físicas: pago mensual"
      descripcion="Calcula el ISR mensual del Régimen Simplificado de Confianza sobre tus ingresos cobrados."
      boton="Calcular ISR RESICO"
      campos={[
        { tipo: 'monto', nombre: 'ingresos', etiqueta: 'Ingresos cobrados del mes, sin IVA (MXN)' },
        { tipo: 'monto', nombre: 'ret', etiqueta: 'ISR que te retuvieron personas morales (MXN)', ayuda: 'Opcional. Es el 1.25% que retienen las empresas en tus facturas.', opcional: true },
      ]}
      nota="Tabla mensual del artículo 113-E de la Ley del ISR. La tasa se aplica al total de ingresos cobrados del mes, sin deducciones. Estimación informativa."
      calcular={(v) => {
        const r = calcularResicoPf(n(v.ingresos), n(v.ret));
        return {
          principal: { etiqueta: 'ISR a pagar del mes', valor: formatMxn(r.aPagar), estado: `Tasa aplicable: ${r.tasa.toFixed(2)}%` },
          filas: [
            ['Ingresos cobrados', formatMxn(r.ingresos)],
            ['ISR mensual', formatMxn(r.isrMensual)],
            ['Retenciones acreditables', formatMxn(r.retenciones)],
          ],
        };
      }}
    />
  );
}

export function CalculadoraIva() {
  return (
    <Calculadora
      id="iva"
      titulo="Calculadora de IVA"
      descripcion="Agrega el IVA a un importe o desglósalo de un total que ya lo incluye."
      boton="Calcular IVA"
      campos={[
        { tipo: 'monto', nombre: 'monto', etiqueta: 'Importe (MXN)' },
        { tipo: 'select', nombre: 'modo', etiqueta: '¿Qué quieres hacer?', opciones: [['agregar', 'Agregar IVA al importe'], ['desglosar', 'Desglosar el IVA de un total']] },
        { tipo: 'select', nombre: 'tasa', etiqueta: 'Tasa', opciones: [['16', '16% (general)'], ['8', '8% (región fronteriza)']] },
      ]}
      nota="La tasa del 8% solo aplica a contribuyentes inscritos en el estímulo de la región fronteriza norte o sur."
      calcular={(v) => {
        const r = calcularIva(n(v.monto), v.modo as ModoIva, Number(v.tasa));
        return {
          principal: { etiqueta: 'IVA', valor: formatMxn(r.iva), estado: `Tasa ${r.tasa}%` },
          filas: [
            ['Subtotal', formatMxn(r.subtotal)],
            ['IVA', formatMxn(r.iva)],
            ['Total', formatMxn(r.total)],
          ],
        };
      }}
    />
  );
}

export function CalculadoraRetenciones() {
  return (
    <Calculadora
      id="retenciones"
      titulo="Retenciones en facturas de personas físicas"
      descripcion="Calcula el ISR y el IVA que retiene una empresa (persona moral) cuando le factura una persona física."
      boton="Calcular retenciones"
      campos={[
        { tipo: 'monto', nombre: 'subtotal', etiqueta: 'Subtotal de la factura, sin IVA (MXN)' },
        { tipo: 'select', nombre: 'tipo', etiqueta: 'Quién factura', opciones: Object.entries(TIPOS_EMISOR) as [string, string][] },
        { tipo: 'check', nombre: 'retIva', etiqueta: 'Retener 2/3 partes del IVA (servicios o arrendamiento)' },
      ]}
      nota="Honorarios y arrendamiento: 10% de ISR (art. 106 y 116 LISR). RESICO: 1.25% de ISR (art. 113-J LISR). IVA retenido: dos terceras partes del IVA trasladado (art. 1-A LIVA y art. 3 RLIVA)."
      calcular={(v) => {
        const r = calcularRetenciones(n(v.subtotal), v.tipo as TipoEmisor, v.retIva === '1');
        return {
          principal: { etiqueta: 'Total a pagar al proveedor', valor: formatMxn(r.total) },
          filas: [
            ['Subtotal', formatMxn(r.subtotal)],
            ['IVA 16%', formatMxn(r.iva)],
            [`Retención de ISR (${r.tasaIsr}%)`, `− ${formatMxn(r.retencionIsr)}`],
            ['Retención de IVA', `− ${formatMxn(r.retencionIva)}`],
          ],
        };
      }}
    />
  );
}
