/**
 * Tablas fiscales por año para las calculadoras de Herramientas.
 */
import { TARIFAS_ISR_2026, type TramoIsr } from '@/lib/isr';

export type Periodo = 'mensual' | 'quincenal' | 'semanal' | 'diario';
export const DIAS_PERIODO: Record<Periodo, number> = { mensual: 30.4, quincenal: 15, semanal: 7, diario: 1 };
export const NOMBRE_PERIODO: Record<Periodo, string> = {
  mensual: 'Mensual',
  quincenal: 'Quincenal (15 días)',
  semanal: 'Semanal (7 días)',
  diario: 'Diario',
};

type Fila = [number, number, number, number];
const tabla = (filas: Fila[]): TramoIsr[] =>
  filas.map(([limiteInferior, limiteSuperior, cuotaFija, porcentaje]) => ({ limiteInferior, limiteSuperior, cuotaFija, porcentaje }));
const INF = Number.POSITIVE_INFINITY;

export type Anio = '2024' | '2025' | '2026' | '2027';
export const ANIOS: Anio[] = ['2027', '2026', '2025', '2024'];

/** Tarifa del Anexo 8 de las RMF 2023 a 2025 (sin cambios en esos años). */
const TARIFAS_ISR_2023_2025: Record<Periodo, readonly TramoIsr[]> = {
  mensual: [
    { limiteInferior: 0.01, limiteSuperior: 746.04, cuotaFija: 0, porcentaje: 1.92 },
    { limiteInferior: 746.05, limiteSuperior: 6332.05, cuotaFija: 14.32, porcentaje: 6.4 },
    { limiteInferior: 6332.06, limiteSuperior: 11128.01, cuotaFija: 371.83, porcentaje: 10.88 },
    { limiteInferior: 11128.02, limiteSuperior: 12935.82, cuotaFija: 893.63, porcentaje: 16 },
    { limiteInferior: 12935.83, limiteSuperior: 15487.71, cuotaFija: 1182.88, porcentaje: 17.92 },
    { limiteInferior: 15487.72, limiteSuperior: 31236.49, cuotaFija: 1640.18, porcentaje: 21.36 },
    { limiteInferior: 31236.5, limiteSuperior: 49233.0, cuotaFija: 5004.12, porcentaje: 23.52 },
    { limiteInferior: 49233.01, limiteSuperior: 93993.9, cuotaFija: 9236.89, porcentaje: 30 },
    { limiteInferior: 93993.91, limiteSuperior: 125325.2, cuotaFija: 22665.17, porcentaje: 32 },
    { limiteInferior: 125325.21, limiteSuperior: 375975.61, cuotaFija: 32691.18, porcentaje: 34 },
    { limiteInferior: 375975.62, limiteSuperior: Number.POSITIVE_INFINITY, cuotaFija: 117912.32, porcentaje: 35 },
  ],
  quincenal: [
    { limiteInferior: 0.01, limiteSuperior: 368.1, cuotaFija: 0, porcentaje: 1.92 },
    { limiteInferior: 368.11, limiteSuperior: 3124.35, cuotaFija: 7.05, porcentaje: 6.4 },
    { limiteInferior: 3124.36, limiteSuperior: 5490.75, cuotaFija: 183.45, porcentaje: 10.88 },
    { limiteInferior: 5490.76, limiteSuperior: 6382.8, cuotaFija: 441.0, porcentaje: 16 },
    { limiteInferior: 6382.81, limiteSuperior: 7641.9, cuotaFija: 583.65, porcentaje: 17.92 },
    { limiteInferior: 7641.91, limiteSuperior: 15412.8, cuotaFija: 809.25, porcentaje: 21.36 },
    { limiteInferior: 15412.81, limiteSuperior: 24292.65, cuotaFija: 2469.15, porcentaje: 23.52 },
    { limiteInferior: 24292.66, limiteSuperior: 46378.5, cuotaFija: 4557.75, porcentaje: 30 },
    { limiteInferior: 46378.51, limiteSuperior: 61838.1, cuotaFija: 11183.4, porcentaje: 32 },
    { limiteInferior: 61838.11, limiteSuperior: 185514.3, cuotaFija: 15130.35, porcentaje: 34 },
    { limiteInferior: 185514.31, limiteSuperior: Number.POSITIVE_INFINITY, cuotaFija: 57178.2, porcentaje: 35 },
  ],
  semanal: tabla([
    [0.01, 171.78, 0, 1.92], [171.79, 1458.03, 3.29, 6.4], [1458.04, 2562.35, 85.61, 10.88],
    [2562.36, 2978.64, 205.8, 16], [2978.65, 3566.22, 272.37, 17.92], [3566.23, 7192.64, 377.65, 21.36],
    [7192.65, 11336.57, 1152.27, 23.52], [11336.58, 21643.3, 2126.95, 30], [21643.31, 28857.78, 5218.92, 32],
    [28857.79, 86573.34, 7527.59, 34], [86573.35, INF, 27150.83, 35],
  ]),
  diario: tabla([
    [0.01, 24.54, 0, 1.92], [24.55, 208.29, 0.47, 6.4], [208.3, 366.05, 12.23, 10.88],
    [366.06, 425.52, 29.4, 16], [425.53, 509.46, 38.91, 17.92], [509.47, 1027.52, 53.95, 21.36],
    [1027.53, 1619.51, 164.61, 23.52], [1619.52, 3091.9, 303.85, 30], [3091.91, 4122.54, 745.56, 32],
    [4122.55, 12367.62, 1075.37, 34], [12367.63, INF, 3878.69, 35],
  ]),
};

/** Tarifa del Anexo 8 de las RMF 2026 y 2027 (mismas cifras). */
const TARIFAS_ISR_2026_2027: Record<Periodo, readonly TramoIsr[]> = {
  mensual: TARIFAS_ISR_2026.mensual,
  quincenal: TARIFAS_ISR_2026.quincenal,
  semanal: tabla([
    [0.01, 194.46, 0, 1.92], [194.47, 1650.67, 3.71, 6.4], [1650.68, 2900.87, 96.95, 10.88],
    [2900.88, 3372.11, 232.96, 16], [3372.12, 4037.32, 308.35, 17.92], [4037.33, 8142.75, 427.56, 21.36],
    [8142.76, 12834.08, 1304.45, 23.52], [12834.09, 24502.45, 2407.86, 30], [24502.46, 32669.91, 5908.35, 32],
    [32669.92, 98009.66, 8521.94, 34], [98009.67, INF, 30737.49, 35],
  ]),
  diario: tabla([
    [0.01, 27.78, 0, 1.92], [27.79, 235.81, 0.53, 6.4], [235.82, 414.41, 13.85, 10.88],
    [414.42, 481.73, 33.28, 16], [481.74, 576.76, 44.05, 17.92], [576.77, 1163.25, 61.08, 21.36],
    [1163.26, 1833.44, 186.35, 23.52], [1833.45, 3500.35, 343.98, 30], [3500.36, 4667.13, 844.05, 32],
    [4667.14, 14001.38, 1217.42, 34], [14001.39, INF, 4391.07, 35],
  ]),
};

export const TARIFA_ISR: Record<Anio, Record<Periodo, readonly TramoIsr[]>> = {
  '2024': TARIFAS_ISR_2023_2025,
  '2025': TARIFAS_ISR_2023_2025,
  '2026': TARIFAS_ISR_2026_2027,
  '2027': TARIFAS_ISR_2026_2027,
};

export const FUENTE_TARIFA: Record<Anio, string> = {
  '2024': 'Anexo 8 de la RMF 2024 (misma tarifa de 2023 a 2025)',
  '2025': 'Anexo 8 de la RMF 2025 (misma tarifa de 2023 a 2025)',
  '2026': 'Anexo 8 de la RMF 2026',
  '2027': 'Anexo 8 de la RMF 2027 (mismas cifras que 2026)',
};

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/**
 * Valor diario de la UMA de cada año; rige del 1 de febrero de ese año al 31 de enero del siguiente.
 * 2027: estimado (el INEGI la publica en enero de 2027); se infiere del subsidio de $635.38 = 17.13% de la UMA mensual.
 */
const UMA_DIARIA_ANUAL: Record<'2023' | Anio, number> = {
  '2023': 103.74,
  '2024': 108.57,
  '2025': 113.14,
  '2026': 117.31,
  '2027': 122.01,
};
export const UMA_ESTIMADA: Partial<Record<Anio, boolean>> = { '2027': true };

/** UMA vigente en un mes: en enero sigue la del año anterior. */
export function umaDelMes(anio: Anio, mes: number): { diaria: number; mensual: number; anioUma: string; estimada: boolean } {
  const anioUma = mes === 1 ? String(Number(anio) - 1) : anio;
  const diaria = UMA_DIARIA_ANUAL[anioUma as Anio];
  return {
    diaria,
    mensual: Math.round(diaria * 30.4 * 100) / 100,
    anioUma,
    estimada: Boolean(UMA_ESTIMADA[anioUma as Anio]),
  };
}

/** Salario mínimo general diario (fuera de la Zona Libre de la Frontera Norte). */
export const SALARIO_MINIMO: Record<Anio, number> = {
  '2024': 248.93,
  '2025': 278.8,
  '2026': 315.04,
  '2027': 348.12,
};

/**
 * Subsidio para el empleo (decreto vigente desde mayo de 2024 y sus reformas):
 * porcentaje de la UMA mensual y límite de ingresos mensuales. En enero se usa otro porcentaje
 * porque todavía rige la UMA del año anterior.
 */
export const SUBSIDIO: Record<Anio, { pct: number; pctEnero: number; limite: number } | null> = {
  '2024': null,
  '2025': { pct: 13.8, pctEnero: 14.39, limite: 10171.0 },
  '2026': { pct: 15.02, pctEnero: 15.59, limite: 11492.66 },
  '2027': { pct: 17.13, pctEnero: 17.82, limite: 12699.39 },
};

export function subsidioMensual(anio: Anio, mes: number) {
  const s = SUBSIDIO[anio];
  if (!s) return null;
  const uma = umaDelMes(anio, mes);
  const pct = mes === 1 ? s.pctEnero : s.pct;
  return { monto: Math.round(uma.mensual * pct) / 100, pct, uma, limite: s.limite };
}
