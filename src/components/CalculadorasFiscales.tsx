import { useState, type SyntheticEvent } from 'react';
import { formatMxn } from '@/lib/isr';
import {
  calcularIsrPeriodo,
  calcularIva,
  calcularResicoPf,
  calcularRetenciones,
  calcularSubsidio,
  ingresoDesdeIsr,
  resicoIngresosDesdeIsr,
  retencionesDesdeTotal,
  salarioBrutoDesdeNeto,
  salarioNeto,
  type ModoIva,
  type OpcionesRetencion,
} from '@/lib/calculos-fiscales';
import {
  ANIOS,
  FUENTE_TARIFA,
  MESES,
  NOMBRE_PERIODO,
  SUBSIDIO,
  subsidioMensual,
  type Anio,
  type Periodo,
} from '@/lib/tablas-fiscales';
import styles from './IsrCalculator.module.css';

type Valores = Record<string, string>;
type Texto = string | ((v: Valores) => string);
type Campo = { nombre: string; ocultoSi?: (v: Valores) => boolean } & (
  | { tipo: 'monto'; etiqueta: Texto; ayuda?: Texto; opcional?: boolean }
  | { tipo: 'select'; etiqueta: Texto; opciones: [string, string][]; ayuda?: Texto }
  | { tipo: 'check'; etiqueta: Texto; inicial?: boolean }
);
const txt = (t: Texto | undefined, v: Valores) => (typeof t === 'function' ? t(v) : t);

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
  nota: Texto;
  calcular: (v: Valores) => Resultado;
}

const MONTO = /^\d{1,10}(?:\.\d{1,2})?$/;

function Calculadora({ id, titulo, descripcion, campos, boton, nota, calcular }: Props) {
  const inicial: Record<string, string> = {};
  for (const c of campos) {
    inicial[c.nombre] = c.tipo === 'select' ? c.opciones[0][0] : c.tipo === 'check' ? (c.inicial === false ? '' : '1') : '';
  }
  const [valores, setValores] = useState(inicial);
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const set = (k: string, v: string) => setValores((p) => ({ ...p, [k]: v }));

  function enviar(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    for (const c of campos) {
      if (c.tipo !== 'monto' || c.ocultoSi?.(valores)) continue;
      const v = valores[c.nombre].trim();
      if (!v && c.opcional) continue;
      if (!MONTO.test(v)) {
        setError(`Revisa el campo "${txt(c.etiqueta, valores)}": usa números con hasta dos decimales.`);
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
              if (c.ocultoSi?.(valores)) return null;
              const fid = `${id}-${c.nombre}`;
              if (c.tipo === 'check') {
                return (
                  <label key={c.nombre} className="form-check" style={{ marginBottom: 24 }}>
                    <input
                      type="checkbox"
                      checked={valores[c.nombre] === '1'}
                      onChange={(e) => set(c.nombre, e.target.checked ? '1' : '')}
                    />
                    <span>{txt(c.etiqueta, valores)}</span>
                  </label>
                );
              }
              return (
                <div className="isr-campo" key={c.nombre}>
                  <label htmlFor={fid}>{txt(c.etiqueta, valores)}</label>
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
                  {c.ayuda && <small>{txt(c.ayuda, valores)}</small>}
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
          <p className={styles.nota}>{txt(nota, valores)}</p>
        </section>
      </div>
    </section>
  );
}

const n = (v: string) => Number(v || 0);
const OPC_ANIOS: [string, string][] = ANIOS.map((a) => [a, a]);
const OPC_PERIODO = Object.entries(NOMBRE_PERIODO) as [string, string][];
const OPC_MES: [string, string][] = MESES.map((m, i) => [String(i + 1), m]);
const umaTexto = (anio: Anio, mes: number) => {
  const s = subsidioMensual(anio, mes);
  if (!s) return '';
  return `UMA ${s.uma.anioUma}${s.uma.estimada ? ' (estimada; el INEGI la publica en enero)' : ''}: ${formatMxn(s.uma.mensual)} mensuales`;
};
const pct = (x: number) => `${x.toFixed(2)}%`;

export function CalculadoraIsr() {
  return (
    <Calculadora
      id="isr"
      titulo="ISR de sueldos y salarios"
      descripcion="Calcula el ISR de un sueldo con la tarifa del año que elijas, o haz el cálculo inverso."
      boton="Calcular"
      campos={[
        { tipo: 'select', nombre: 'modo', etiqueta: '¿Qué quieres calcular?', opciones: [['directo', 'El ISR de un ingreso'], ['inverso', 'El ingreso a partir del ISR (inverso)']] },
        { tipo: 'monto', nombre: 'monto', etiqueta: (v) => (v.modo === 'inverso' ? 'ISR según tarifa (MXN)' : 'Ingreso gravable del periodo (MXN)') },
        { tipo: 'select', nombre: 'anio', etiqueta: 'Año de la tarifa', opciones: OPC_ANIOS },
        { tipo: 'select', nombre: 'periodo', etiqueta: 'Periodicidad', opciones: OPC_PERIODO },
      ]}
      nota={(v) => `Tarifa del ${FUENTE_TARIFA[(v.anio || '2027') as Anio]}, tablas I, II, IV y V (diaria, semanal, quincenal y mensual). Resultado antes de subsidio para el empleo y de ajustes anuales.`}
      calcular={(v) => {
        const anio = v.anio as Anio;
        const per = v.periodo as Periodo;
        const ingreso = v.modo === 'inverso' ? ingresoDesdeIsr(n(v.monto), per, anio) : n(v.monto);
        const r = calcularIsrPeriodo(ingreso, per, anio);
        return {
          principal:
            v.modo === 'inverso'
              ? { etiqueta: 'Ingreso gravable del periodo', valor: formatMxn(r.ingreso), estado: `Tarifa ${anio}` }
              : { etiqueta: 'ISR según tarifa, antes de subsidio', valor: formatMxn(r.isr), estado: `Tarifa ${anio}` },
          filas: [
            ['Ingreso gravable', formatMxn(r.ingreso)],
            ['Límite inferior', formatMxn(r.limiteInferior)],
            ['Excedente', formatMxn(r.excedente)],
            ['Tasa marginal', pct(r.porcentaje)],
            ['Impuesto marginal', formatMxn(r.impuestoMarginal)],
            ['Cuota fija', formatMxn(r.cuotaFija)],
            ['ISR', formatMxn(r.isr)],
          ],
        };
      }}
    />
  );
}

export function CalculadoraSalario() {
  return (
    <Calculadora
      id="salario"
      titulo="Salario bruto o neto"
      descripcion="Convierte un sueldo bruto en lo que recibe el trabajador, o calcula el bruto necesario para pagar un neto."
      boton="Calcular sueldo"
      campos={[
        { tipo: 'select', nombre: 'modo', etiqueta: '¿Qué dato tienes?', opciones: [['bruto', 'Sueldo bruto: calcular el neto'], ['neto', 'Sueldo neto: calcular el bruto (inverso)']] },
        { tipo: 'monto', nombre: 'monto', etiqueta: (v) => (v.modo === 'neto' ? 'Sueldo neto deseado (MXN)' : 'Sueldo bruto (MXN)') },
        { tipo: 'select', nombre: 'periodo', etiqueta: 'Periodicidad', opciones: OPC_PERIODO },
        { tipo: 'select', nombre: 'anio', etiqueta: 'Año', opciones: OPC_ANIOS },
        { tipo: 'select', nombre: 'mes', etiqueta: 'Mes', opciones: OPC_MES, ayuda: (v) => `Define la UMA del subsidio y del IMSS. ${umaTexto(v.anio as Anio, Number(v.mes || 1))}` },
        { tipo: 'check', nombre: 'imss', etiqueta: 'Descontar cuotas del IMSS del trabajador' },
      ]}
      nota={(v) =>
        `Considera que todo el sueldo es gravado, el subsidio para el empleo del mes y, si eliges el IMSS, las cuotas obreras con un salario base de cotización integrado con prestaciones mínimas de ley (factor 1.0493). En enero se usa la UMA del año anterior. No incluye INFONAVIT, FONACOT ni otras deducciones. Quien gana el salario mínimo no tiene retención de ISR ni descuento de IMSS.`
      }
      calcular={(v) => {
        const anio = v.anio as Anio;
        const per = v.periodo as Periodo;
        const imss = v.imss === '1';
        const mes = Number(v.mes || 1);
        const r = v.modo === 'neto' ? salarioBrutoDesdeNeto(n(v.monto), per, anio, imss, mes) : salarioNeto(n(v.monto), per, anio, imss, mes);
        return {
          principal:
            v.modo === 'neto'
              ? { etiqueta: 'Sueldo bruto necesario', valor: formatMxn(r.bruto), estado: r.salarioMinimo ? 'Salario mínimo: sin retención de ISR ni IMSS' : `Año ${anio}` }
              : { etiqueta: 'Sueldo neto a recibir', valor: formatMxn(r.neto), estado: r.salarioMinimo ? 'Salario mínimo: sin retención de ISR ni IMSS' : `Año ${anio}` },
          filas: [
            ['Sueldo bruto', formatMxn(r.bruto)],
            ['ISR según tarifa', formatMxn(r.isrTarifa)],
            ['Subsidio para el empleo', `− ${formatMxn(r.subsidio)}`],
            ['ISR retenido', `− ${formatMxn(r.isrRetenido)}`],
            ['Cuotas IMSS del trabajador', `− ${formatMxn(r.imss)}`],
            ['Sueldo neto', formatMxn(r.neto)],
          ],
        };
      }}
    />
  );
}

export function CalculadoraSubsidio() {
  return (
    <Calculadora
      id="subsidio"
      titulo="Subsidio para el empleo"
      descripcion="Revisa si un trabajador tiene derecho al subsidio en el mes y periodo de pago que elijas, o hasta qué ingreso aplica."
      boton="Calcular subsidio"
      campos={[
        { tipo: 'select', nombre: 'modo', etiqueta: '¿Qué quieres saber?', opciones: [['directo', '¿Le corresponde subsidio y de cuánto?'], ['inverso', '¿Hasta qué ingreso aplica? (inverso)']] },
        { tipo: 'monto', nombre: 'ingreso', etiqueta: 'Ingresos por salarios del periodo (MXN)', ocultoSi: (v) => v.modo === 'inverso' },
        { tipo: 'select', nombre: 'periodo', etiqueta: 'Periodicidad', opciones: OPC_PERIODO },
        { tipo: 'select', nombre: 'anio', etiqueta: 'Año', opciones: OPC_ANIOS.filter(([a]) => SUBSIDIO[a as Anio]) },
        { tipo: 'select', nombre: 'mes', etiqueta: 'Mes', opciones: OPC_MES, ayuda: (v) => umaTexto(v.anio as Anio, Number(v.mes || 1)) },
      ]}
      nota="El subsidio es un porcentaje de la UMA mensual vigente en el mes: de febrero a diciembre rige la UMA del año y en enero la del año anterior, con su propio porcentaje. Para periodos menores a un mes se paga la parte proporcional por día (monto mensual entre 30.4) y el límite de ingresos se compara con su equivalente mensual. El subsidio no puede ser mayor que el ISR del trabajador."
      calcular={(v) => {
        const anio = v.anio as Anio;
        const mes = Number(v.mes || 1);
        const per = v.periodo as Periodo;
        const s = subsidioMensual(anio, mes)!;
        const filasBase: [string, string][] = [
          ['Mes', `${MESES[mes - 1]} ${anio}`],
          [`UMA ${s.uma.anioUma} mensual${s.uma.estimada ? ' (estimada)' : ''}`, formatMxn(s.uma.mensual)],
          ['Porcentaje aplicable', `${s.pct}%`],
          ['Subsidio mensual', formatMxn(s.monto)],
        ];
        if (v.modo === 'inverso') {
          const limitePeriodo = (s.limite / 30.4) * (per === 'mensual' ? 30.4 : per === 'quincenal' ? 15 : per === 'semanal' ? 7 : 1);
          return {
            principal: { etiqueta: `Ingreso máximo con subsidio (${NOMBRE_PERIODO[per].split(' ')[0].toLowerCase()})`, valor: formatMxn(limitePeriodo), estado: `Límite mensual: ${formatMxn(s.limite)}` },
            filas: filasBase,
          };
        }
        const r = calcularSubsidio(n(v.ingreso), per, anio, mes);
        return {
          principal: {
            etiqueta: `Subsidio del periodo (${NOMBRE_PERIODO[per].split(' ')[0].toLowerCase()})`,
            valor: formatMxn(r.subsidio),
            estado: r.aplica ? 'Sí aplica el subsidio' : 'No aplica: los ingresos superan el límite',
          },
          filas: [
            ...filasBase,
            ['Ingresos del periodo', formatMxn(r.ingresoPeriodo)],
            ['Equivalente mensual', formatMxn(r.mensualEquivalente)],
            ['Límite de ingresos mensual', formatMxn(r.limite)],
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
      descripcion="Calcula el ISR mensual del Régimen Simplificado de Confianza, o los ingresos que corresponden a un ISR."
      boton="Calcular ISR RESICO"
      campos={[
        { tipo: 'select', nombre: 'modo', etiqueta: '¿Qué quieres calcular?', opciones: [['directo', 'El ISR de mis ingresos'], ['inverso', 'Los ingresos a partir del ISR (inverso)']] },
        { tipo: 'monto', nombre: 'monto', etiqueta: (v) => (v.modo === 'inverso' ? 'ISR mensual (MXN)' : 'Ingresos cobrados del mes, sin IVA (MXN)') },
        { tipo: 'monto', nombre: 'ret', etiqueta: 'ISR que te retuvieron personas morales (MXN)', ayuda: 'Opcional. Es el 1.25% que retienen las empresas en tus facturas.', opcional: true, ocultoSi: (v) => v.modo === 'inverso' },
      ]}
      nota="Tabla mensual del artículo 113-E de la Ley del ISR. La tasa se aplica al total de ingresos cobrados del mes, sin deducciones. Estimación informativa."
      calcular={(v) => {
        if (v.modo === 'inverso') {
          const x = resicoIngresosDesdeIsr(n(v.monto));
          return {
            principal: { etiqueta: 'Ingresos cobrados del mes', valor: formatMxn(x.ingresos), estado: `Tasa aplicable: ${pct(x.tasa)}` },
            filas: [['ISR mensual', formatMxn(n(v.monto))]],
          };
        }
        const r = calcularResicoPf(n(v.monto), n(v.ret));
        return {
          principal: { etiqueta: 'ISR a pagar del mes', valor: formatMxn(r.aPagar), estado: `Tasa aplicable: ${pct(r.tasa)}` },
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
      descripcion="Agrega el IVA a un importe o desglósalo de un total que ya lo incluye (cálculo inverso)."
      boton="Calcular IVA"
      campos={[
        { tipo: 'select', nombre: 'modo', etiqueta: '¿Qué quieres hacer?', opciones: [['agregar', 'Agregar IVA al importe'], ['desglosar', 'Desglosar el IVA de un total (inverso)']] },
        { tipo: 'monto', nombre: 'monto', etiqueta: (v) => (v.modo === 'desglosar' ? 'Total con IVA (MXN)' : 'Importe sin IVA (MXN)') },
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
      titulo="Retenciones de ISR e IVA en facturas"
      descripcion="Elige las retenciones que aplican a la factura y obtén el total a pagar, o el subtotal a partir del total (inverso)."
      boton="Calcular retenciones"
      campos={[
        { tipo: 'select', nombre: 'modo', etiqueta: '¿Qué dato tienes?', opciones: [['subtotal', 'El subtotal: calcular el total'], ['total', 'El total a pagar: calcular el subtotal (inverso)']] },
        { tipo: 'monto', nombre: 'monto', etiqueta: (v) => (v.modo === 'total' ? 'Total a pagar después de retenciones (MXN)' : 'Subtotal de la factura, sin IVA (MXN)') },
        { tipo: 'select', nombre: 'tasa', etiqueta: 'Tasa de IVA', opciones: [['16', '16% (general)'], ['8', '8% (región fronteriza)']] },
        { tipo: 'check', nombre: 'ivaServ', etiqueta: 'Retención de IVA por servicios profesionales o arrendamiento (2/3 del IVA)' },
        { tipo: 'check', nombre: 'ivaFletes', etiqueta: 'Retención de IVA del 4% (autotransporte terrestre de bienes)', inicial: false },
        { tipo: 'check', nombre: 'isrServ', etiqueta: 'Retención de ISR por servicios profesionales o arrendamiento (10%)' },
        { tipo: 'check', nombre: 'isrResico', etiqueta: 'Retención de ISR del 1.25% (RESICO)', inicial: false },
      ]}
      nota="Las retenciones las hace la persona moral que paga. IVA: dos terceras partes del IVA trasladado por servicios profesionales y arrendamiento, y 4% del valor en autotransporte terrestre de bienes (art. 1-A LIVA y art. 3 RLIVA). ISR: 10% por servicios profesionales y arrendamiento (arts. 106 y 116 LISR) y 1.25% a personas físicas en RESICO (art. 113-J LISR)."
      calcular={(v) => {
        const o: OpcionesRetencion = {
          ivaServicios: v.ivaServ === '1',
          ivaFletes: v.ivaFletes === '1',
          isrServicios: v.isrServ === '1',
          isrResico: v.isrResico === '1',
          tasaIva: Number(v.tasa),
        };
        const r = v.modo === 'total' ? retencionesDesdeTotal(n(v.monto), o) : calcularRetenciones(n(v.monto), o);
        const filas: [string, string][] = [
          ['Subtotal', formatMxn(r.subtotal)],
          [`IVA ${o.tasaIva}%`, formatMxn(r.iva)],
        ];
        if (o.ivaServicios) filas.push(['Retención de IVA (2/3)', `− ${formatMxn(r.retIvaServicios)}`]);
        if (o.ivaFletes) filas.push(['Retención de IVA (4%)', `− ${formatMxn(r.retIvaFletes)}`]);
        if (o.isrServicios) filas.push(['Retención de ISR (10%)', `− ${formatMxn(r.retIsrServicios)}`]);
        if (o.isrResico) filas.push(['Retención de ISR (1.25%)', `− ${formatMxn(r.retIsrResico)}`]);
        filas.push(['Total retenido', formatMxn(r.totalRetenido)], ['Total a pagar', formatMxn(r.total)]);
        return {
          principal:
            v.modo === 'total'
              ? { etiqueta: 'Subtotal de la factura', valor: formatMxn(r.subtotal) }
              : { etiqueta: 'Total a pagar al proveedor', valor: formatMxn(r.total) },
          filas,
        };
      }}
    />
  );
}
