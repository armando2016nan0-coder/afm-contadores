/**
 * Calculadoras fiscales de la sección Herramientas.
 * Cifras vigentes para 2027.
 */

export function redondear(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/* ---------- Subsidio para el empleo 2027 (Decreto DOF 28/12/2026) ---------- */

/** 17.13% de la UMA mensual vigente desde febrero de 2027 (UMA 2026 hasta enero). */
export const SUBSIDIO_2027 = {
  mensual: 635.38,
  /** Enero de 2027: 17.82% de la UMA mensual 2026. */
  mensualEnero: 635.5,
  diario: 20.9,
  limiteIngresosMensual: 12699.39,
} as const;

export interface ResultadoSubsidio {
  ingresoMensual: number;
  aplica: boolean;
  subsidio: number;
  limite: number;
}

export function calcularSubsidio2027(ingresoMensual: number, enero = false): ResultadoSubsidio {
  if (!Number.isFinite(ingresoMensual) || ingresoMensual < 0) {
    throw new Error('Ingresa un monto válido.');
  }
  const aplica = ingresoMensual <= SUBSIDIO_2027.limiteIngresosMensual;
  return {
    ingresoMensual,
    aplica,
    subsidio: aplica ? (enero ? SUBSIDIO_2027.mensualEnero : SUBSIDIO_2027.mensual) : 0,
    limite: SUBSIDIO_2027.limiteIngresosMensual,
  };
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

/* ---------- Retenciones en facturas de personas físicas a personas morales ---------- */

export type TipoEmisor = 'honorarios' | 'arrendamiento' | 'resico';

export const TIPOS_EMISOR: Record<TipoEmisor, string> = {
  honorarios: 'Servicios profesionales (honorarios)',
  arrendamiento: 'Arrendamiento de inmuebles',
  resico: 'Persona física en RESICO',
};

export interface ResultadoRetenciones {
  subtotal: number;
  iva: number;
  retencionIsr: number;
  retencionIva: number;
  total: number;
  tasaIsr: number;
}

/**
 * Persona moral que paga a persona física:
 * - Honorarios y arrendamiento: retiene 10% de ISR y dos terceras partes del IVA.
 * - RESICO: retiene 1.25% de ISR y, si es por servicios o arrendamiento, dos terceras partes del IVA.
 */
export function calcularRetenciones(subtotal: number, tipo: TipoEmisor, retieneIva = true): ResultadoRetenciones {
  if (!Number.isFinite(subtotal) || subtotal <= 0) throw new Error('Ingresa un importe mayor que cero.');
  const tasaIsr = tipo === 'resico' ? 1.25 : 10;
  const iva = redondear(subtotal * 0.16);
  const retencionIsr = redondear((subtotal * tasaIsr) / 100);
  const retencionIva = retieneIva ? redondear((iva * 2) / 3) : 0;
  return {
    subtotal: redondear(subtotal),
    iva,
    retencionIsr,
    retencionIva,
    total: redondear(subtotal + iva - retencionIsr - retencionIva),
    tasaIsr,
  };
}
