/**
 * Tablas fiscales por año para las calculadoras de Herramientas.
 */
import { TARIFAS_ISR_2026, type PeriodicidadIsr, type TramoIsr } from '@/lib/isr';

export type Anio = '2024' | '2025' | '2026' | '2027';
export const ANIOS: Anio[] = ['2027', '2026', '2025', '2024'];

/** Tarifa del Anexo 8 de las RMF 2023 a 2025 (sin cambios en esos años). */
const TARIFAS_ISR_2023_2025: Record<PeriodicidadIsr, readonly TramoIsr[]> = {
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
};

export const TARIFA_ISR: Record<Anio, Record<PeriodicidadIsr, readonly TramoIsr[]>> = {
  '2024': TARIFAS_ISR_2023_2025,
  '2025': TARIFAS_ISR_2023_2025,
  '2026': TARIFAS_ISR_2026,
  '2027': TARIFAS_ISR_2026,
};

export const FUENTE_TARIFA: Record<Anio, string> = {
  '2024': 'Anexo 8 de la RMF 2024 (misma tarifa de 2023 a 2025)',
  '2025': 'Anexo 8 de la RMF 2025 (misma tarifa de 2023 a 2025)',
  '2026': 'Anexo 8 de la RMF 2026',
  '2027': 'Anexo 8 de la RMF 2027 (mismas cifras que 2026)',
};

/** Valor diario de la UMA. La UMA 2027 se publica en enero; mientras, se usa la de 2026. */
export const UMA_DIARIA: Record<Anio, number> = {
  '2024': 108.57,
  '2025': 113.14,
  '2026': 117.31,
  '2027': 117.31,
};
export const UMA_2027_PENDIENTE = true;

/** Salario mínimo general diario (fuera de la Zona Libre de la Frontera Norte). */
export const SALARIO_MINIMO: Record<Anio, number> = {
  '2024': 248.93,
  '2025': 278.8,
  '2026': 315.04,
  '2027': 348.12,
};

/**
 * Subsidio para el empleo (decreto vigente desde mayo de 2024 y sus reformas).
 * mensual: de febrero a diciembre; enero: monto del mes de enero (UMA del año anterior).
 */
export const SUBSIDIO: Record<Anio, { mensual: number; enero: number; limite: number; texto: string } | null> = {
  '2024': null,
  '2025': { mensual: 474.65, enero: 474.95, limite: 10171.0, texto: '13.8% de la UMA mensual (14.39% de la UMA 2024 en enero)' },
  '2026': { mensual: 535.65, enero: 536.21, limite: 11492.66, texto: '15.02% de la UMA mensual (15.59% de la UMA 2025 en enero)' },
  '2027': { mensual: 635.38, enero: 635.5, limite: 12699.39, texto: '17.13% de la UMA mensual (17.82% de la UMA 2026 en enero)' },
};
