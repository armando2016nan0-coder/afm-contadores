import { test } from 'node:test';
import assert from 'node:assert/strict';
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
} from '../src/lib/calculos-fiscales';

const sinRet = { ivaFletes: false, ivaServicios: false, isrResico: false, isrServicios: false, tasaIva: 16 };

test('ISR por año: tablas 2025 y 2027 distintas; inverso regresa el ingreso', () => {
  assert.equal(calcularIsrPeriodo(10000, 'mensual', '2027').isr, 729.02);
  assert.equal(calcularIsrPeriodo(10000, 'mensual', '2025').isr, 770.9);
  assert.ok(Math.abs(ingresoDesdeIsr(729.02, 'mensual', '2027') - 10000) < 0.1);
  assert.ok(Math.abs(ingresoDesdeIsr(770.9, 'mensual', '2025') - 10000) < 0.1);
});

test('subsidio según mes y periodo', () => {
  assert.equal(calcularSubsidio(10000, 'mensual', '2026', 3).subsidio, 535.65);
  assert.equal(calcularSubsidio(10000, 'mensual', '2026', 1).subsidio, 536.21);
  assert.equal(calcularSubsidio(10000, 'mensual', '2025', 6).subsidio, 474.65);
  assert.equal(calcularSubsidio(10000, 'mensual', '2025', 1).subsidio, 474.95);
  assert.equal(calcularSubsidio(10000, 'mensual', '2027', 1).subsidio, 635.5);
  assert.equal(calcularSubsidio(12000, 'mensual', '2026', 5).subsidio, 0);
  assert.equal(calcularSubsidio(4000, 'semanal', '2026', 5).subsidio, 0);
  assert.equal(calcularSubsidio(2000, 'semanal', '2026', 5).subsidio, 123.34);
  assert.throws(() => calcularSubsidio(1000, 'mensual', '2024', 6));
});

test('tablas semanal y diaria coherentes con la mensual', () => {
  for (const anio of ['2025', '2027'] as const) {
    for (const [per, dias] of [['semanal', 7], ['diario', 1], ['quincenal', 15]] as const) {
      const isrMes = calcularIsrPeriodo(20000, 'mensual', anio).isr;
      const isrPer = calcularIsrPeriodo((20000 / 30.4) * dias, per, anio).isr;
      assert.ok(Math.abs(isrPer - (isrMes / 30.4) * dias) < 0.5, `${anio} ${per}`);
    }
  }
});

test('salario: neto y bruto desde neto son inversos', () => {
  const n = salarioNeto(20000, 'mensual', '2027');
  assert.ok(n.neto < 20000 && n.isrRetenido > 0 && n.imss > 0);
  const b = salarioBrutoDesdeNeto(n.neto, 'mensual', '2027');
  assert.ok(Math.abs(b.bruto - 20000) <= 0.02);
  const min = salarioNeto(348.12 * 30.4, 'mensual', '2027');
  assert.ok(salarioNeto(500, 'diario', '2027').neto < 500);
  assert.equal(min.isrRetenido, 0);
  assert.equal(min.neto, min.bruto);
});

test('RESICO directo e inverso', () => {
  const r = calcularResicoPf(40000, 200);
  assert.equal(r.isrMensual, 440);
  assert.equal(r.aPagar, 240);
  assert.deepEqual(resicoIngresosDesdeIsr(440), { ingresos: 40000, tasa: 1.1 });
});

test('IVA', () => {
  assert.deepEqual(calcularIva(1000, 'agregar'), { subtotal: 1000, iva: 160, total: 1160, tasa: 16 });
  assert.deepEqual(calcularIva(1160, 'desglosar'), { subtotal: 1000, iva: 160, total: 1160, tasa: 16 });
});

test('retenciones: profesionales, RESICO, fletes e inverso', () => {
  const h = calcularRetenciones(10000, { ...sinRet, ivaServicios: true, isrServicios: true });
  assert.deepEqual([h.retIvaServicios, h.retIsrServicios, h.total], [1066.67, 1000, 9533.33]);
  const f = calcularRetenciones(10000, { ...sinRet, ivaFletes: true });
  assert.deepEqual([f.retIvaFletes, f.total], [400, 11200]);
  const r = calcularRetenciones(10000, { ...sinRet, isrResico: true });
  assert.equal(r.total, 11475);
  const inv = retencionesDesdeTotal(9533.33, { ...sinRet, ivaServicios: true, isrServicios: true });
  assert.equal(inv.subtotal, 10000);
  assert.throws(() => calcularRetenciones(100, { ...sinRet, ivaFletes: true, ivaServicios: true }));
});
