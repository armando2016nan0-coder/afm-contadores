/**
 * Calculadoras fiscales de la sección Herramientas.
 * Cifras vigentes para 2027.
 */

import type { PeriodicidadIsr } from '@/lib/isr';
import { SALARIO_MINIMO, SUBSIDIO, TARIFA_ISR, UMA_DIARIA, type Anio } from '@/lib/tablas-fiscales';

export function redondear(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/* ---------- ISR de sueldos por año, directo e inverso ---------- */

export function calcularIsrPeriodo(ingreso: number, periodicidad: PeriodicidadIsr, anio: Anio) {
  if (!Number.isFinite(ingreso) || ingreso <= 0) throw new Error('Ingresa un monto mayor que cero.');
  const tramo = TARIFA_ISR[anio][periodicidad].find((t) => ingreso <= t.limiteSuperior)!;
  const excedente = redondear(ingreso - tramo.limiteInferior);
  const marginal = redondear((excedente * tramo.porcentaje) / 100);
  return {
    ingreso: redondear(ingreso),
    limiteInferior: tramo.limiteInferior,
    cuotaFija: tramo.cuotaFija,
    porcentaje: tramo.porcentaje,
    excedente,
    impuestoMarginal: marginal,
    isr: redondear(marginal + tramo.cuotaFija),
  };
}

/** Ingreso que genera un ISR dado (antes de subsidio). */
export function ingresoDesdeIsr(isr: number, periodicidad: PeriodicidadIsr, anio: Anio): number {
  if (!Number.isFinite(isr) || isr <= 0) throw new Error('Ingresa un ISR mayor que cero.');
  for (const t of TARIFA_ISR[anio][periodicidad]) {
    const ingreso = t.limiteInferior + ((isr - t.cuotaFija) * 100) / t.porcentaje;
    if (ingreso >= t.limiteInferior - 0.01 && ingreso <= t.limiteSuperior + 0.01) return redondear(ingreso);
  }
  throw new Error('No se encontró un ingreso para ese ISR.');
}

/* ---------- Subsidio para el empleo por año ---------- */

export const SUBSIDIO_2027 = { mensual: 635.38, mensualEnero: 635.5, limiteIngresosMensual: 12699.39 } as const;

export function calcularSubsidio(ingresoMensual: number, anio: Anio, enero = false) {
  if (!Number.isFinite(ingresoMensual) || ingresoMensual < 0) throw new Error('Ingresa un monto válido.');
  const s = SUBSIDIO[anio];
  if (!s) throw new Error('Para ese año no aplica este esquema de subsidio (vigente desde mayo de 2024).');
  const aplica = ingresoMensual <= s.limite;
  return { ingresoMensual, aplica, subsidio: aplica ? (enero ? s.enero : s.mensual) : 0, limite: s.limite };
}

export function calcularSubsidio2027(ingresoMensual: number, enero = false) {
  return calcularSubsidio(ingresoMensual, '2027', enero);
}

/* ---------- Salario bruto ↔ neto ---------- */

export interface ResultadoSalario {
  bruto: number;
  isrTarifa: number;
  subsidio: number;
  isrRetenido: number;
  imss: number;
  neto: number;
  salarioMinimo: boolean;
}

const DIAS: Record<PeriodicidadIsr, number> = { mensual: 30.4, quincenal: 15 };
/** Factor de integración con prestaciones mínimas de ley (15 días de aguinaldo, 12 de vacaciones, prima de 25%). */
export const FACTOR_INTEGRACION = 1.0493;

export function cuotasImssObrero(salarioDiario: number, dias: number, anio: Anio): number {
  const uma = UMA_DIARIA[anio];
  const sbc = Math.min(salarioDiario * FACTOR_INTEGRACION, 25 * uma);
  const excedente = Math.max(0, sbc - 3 * uma) * 0.004;
  // Prestaciones en dinero 0.25%, gastos médicos pensionados 0.375%, invalidez y vida 0.625%, cesantía y vejez 1.125%.
  return redondear((excedente + sbc * 0.02375) * dias);
}

export function salarioNeto(bruto: number, periodicidad: PeriodicidadIsr, anio: Anio, conImss = true, enero = false): ResultadoSalario {
  if (!Number.isFinite(bruto) || bruto <= 0) throw new Error('Ingresa un sueldo mayor que cero.');
  const dias = DIAS[periodicidad];
  const diario = bruto / dias;
  const minimo = diario <= SALARIO_MINIMO[anio] + 0.005;
  const isrTarifa = calcularIsrPeriodo(bruto, periodicidad, anio).isr;
  let subsidio = 0;
  const s = SUBSIDIO[anio];
  if (s) {
    const mensualEq = (bruto / dias) * 30.4;
    if (mensualEq <= s.limite) {
      const m = enero ? s.enero : s.mensual;
      subsidio = periodicidad === 'mensual' ? m : redondear((m / 30.4) * dias);
    }
  }
  const isrRetenido = minimo ? 0 : Math.max(0, redondear(isrTarifa - subsidio));
  const imss = conImss && !minimo ? cuotasImssObrero(diario, dias, anio) : 0;
  return {
    bruto: redondear(bruto),
    isrTarifa,
    subsidio: Math.min(subsidio, isrTarifa),
    isrRetenido,
    imss,
    neto: redondear(bruto - isrRetenido - imss),
    salarioMinimo: minimo,
  };
}

export function salarioBrutoDesdeNeto(neto: number, periodicidad: PeriodicidadIsr, anio: Anio, conImss = true, enero = false): ResultadoSalario {
  if (!Number.isFinite(neto) || neto <= 0) throw new Error('Ingresa un sueldo mayor que cero.');
  let lo = neto, hi = neto * 2 + 1000;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (salarioNeto(mid, periodicidad, anio, conImss, enero).neto < neto) lo = mid;
    else hi = mid;
  }
  return salarioNeto(redondear(hi), periodicidad, anio, conImss, enero);
}

/* ---------- RESICO personas físicas, pago mensual (art. 113-E LISR) ---------- */

export const TASAS_RESICO_PF_MENSUAL: readonly { hasta: number; tasa: number }[] = [
  { hasta: 25000, tasa: 1.0 },
  { hasta: 50000, tasa: 1.1 },
  { hasta: 83333.33, tasa: 1.5 },
  { hasta: 208333.33, tasa: 2.0 },
  { hasta: 3500000, tasa: 2.5 },
];

export interface ResultadoResico {
  ingresos: number;
  tasa: number;
  isrMensual: number;
  retenciones: number;
  aPagar: number;
}

export function calcularResicoPf(ingresosMes: number, retenciones = 0): ResultadoResico {
  if (!Number.isFinite(ingresosMes) || ingresosMes <= 0) {
    throw new Error('Ingresa los ingresos cobrados del mes (mayores que cero).');
  }
  if (!Number.isFinite(retenciones) || retenciones < 0) {
    throw new Error('Las retenciones no pueden ser negativas.');
  }
  const tramo = TASAS_RESICO_PF_MENSUAL.find((t) => ingresosMes <= t.hasta);
  if (!tramo) {
    throw new Error('Los ingresos del mes superan el rango de la tabla mensual de RESICO.');
  }
  const isrMensual = redondear((ingresosMes * tramo.tasa) / 100);
  return {
    ingresos: ingresosMes,
    tasa: tramo.tasa,
    isrMensual,
    retenciones: redondear(retenciones),
    aPagar: Math.max(0, redondear(isrMensual - retenciones)),
  };
}

/** Ingresos mensuales que generan un ISR de RESICO dado. */
export function resicoIngresosDesdeIsr(isr: number): { ingresos: number; tasa: number } {
  if (!Number.isFinite(isr) || isr <= 0) throw new Error('Ingresa un ISR mayor que cero.');
  let desde = 0;
  for (const t of TASAS_RESICO_PF_MENSUAL) {
    const ingresos = (isr * 100) / t.tasa;
    if (ingresos > desde && ingresos <= t.hasta) return { ingresos: redondear(ingresos), tasa: t.tasa };
    desde = t.hasta;
  }
  throw new Error('Ese ISR excede la tabla mensual de RESICO.');
}

/* ---------- IVA: agregar o desglosar ---------- */

export type ModoIva = 'agregar' | 'desglosar';

export interface ResultadoIva {
  subtotal: number;
  iva: number;
  total: number;
  tasa: number;
}

export function calcularIva(monto: number, modo: ModoIva, tasa = 16): ResultadoIva {
  if (!Number.isFinite(monto) || monto <= 0) throw new Error('Ingresa un monto mayor que cero.');
  if (![16, 8, 0].includes(tasa)) throw new Error('Tasa de IVA no válida.');
  if (modo === 'agregar') {
    const iva = redondear((monto * tasa) / 100);
    return { subtotal: redondear(monto), iva, total: redondear(monto + iva), tasa };
  }
  const subtotal = redondear(monto / (1 + tasa / 100));
  return { subtotal, iva: redondear(monto - subtotal), total: redondear(monto), tasa };
}

/* ---------- Retenciones en facturas ---------- */

export interface OpcionesRetencion {
  ivaFletes: boolean; // 4% sobre el subtotal (autotransporte terrestre de bienes)
  ivaServicios: boolean; // dos terceras partes del IVA (servicios profesionales, arrendamiento)
  isrResico: boolean; // 1.25% RESICO
  isrServicios: boolean; // 10% servicios profesionales / arrendamiento
  tasaIva: number; // 16 u 8
}

export interface ResultadoRetenciones {
  subtotal: number;
  iva: number;
  retIvaFletes: number;
  retIvaServicios: number;
  retIsrResico: number;
  retIsrServicios: number;
  totalRetenido: number;
  total: number;
}

export function calcularRetenciones(subtotal: number, o: OpcionesRetencion): ResultadoRetenciones {
  if (!Number.isFinite(subtotal) || subtotal <= 0) throw new Error('Ingresa un importe mayor que cero.');
  if (o.ivaFletes && o.ivaServicios) throw new Error('Elige solo una retención de IVA (4% o servicios profesionales).');
  if (o.isrResico && o.isrServicios) throw new Error('Elige solo una retención de ISR (1.25% o servicios profesionales).');
  const iva = redondear((subtotal * o.tasaIva) / 100);
  const retIvaFletes = o.ivaFletes ? redondear(subtotal * 0.04) : 0;
  const retIvaServicios = o.ivaServicios ? redondear((iva * 2) / 3) : 0;
  const retIsrResico = o.isrResico ? redondear(subtotal * 0.0125) : 0;
  const retIsrServicios = o.isrServicios ? redondear(subtotal * 0.1) : 0;
  const totalRetenido = redondear(retIvaFletes + retIvaServicios + retIsrResico + retIsrServicios);
  return {
    subtotal: redondear(subtotal),
    iva,
    retIvaFletes,
    retIvaServicios,
    retIsrResico,
    retIsrServicios,
    totalRetenido,
    total: redondear(subtotal + iva - totalRetenido),
  };
}

/** Subtotal necesario para que el total a pagar (después de retenciones) sea el indicado. */
export function retencionesDesdeTotal(total: number, o: OpcionesRetencion): ResultadoRetenciones {
  if (!Number.isFinite(total) || total <= 0) throw new Error('Ingresa un total mayor que cero.');
  const factor =
    1 + o.tasaIva / 100 - (o.ivaFletes ? 0.04 : 0) - (o.ivaServicios ? ((o.tasaIva / 100) * 2) / 3 : 0) -
    (o.isrResico ? 0.0125 : 0) - (o.isrServicios ? 0.1 : 0);
  let sub = redondear(total / factor);
  // Ajuste de centavos por redondeo
  for (const d of [0, 0.01, -0.01, 0.02, -0.02]) {
    const r = calcularRetenciones(redondear(sub + d), o);
    if (Math.abs(r.total - total) < 0.005) return r;
  }
  return calcularRetenciones(sub, o);
}
