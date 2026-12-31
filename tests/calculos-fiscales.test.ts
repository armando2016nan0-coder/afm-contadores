import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularIva,
  calcularResicoPf,
  calcularRetenciones,
  calcularSubsidio2027,
} from '../src/lib/calculos-fiscales';

test('subsidio 2027: aplica hasta el límite y no por encima', () => {
  assert.equal(calcularSubsidio2027(10000).subsidio, 635.38);
  assert.equal(calcularSubsidio2027(10000, true).subsidio, 635.5);
  assert.equal(calcularSubsidio2027(12699.39).aplica, true);
  assert.equal(calcularSubsidio2027(12699.4).subsidio, 0);
});

test('RESICO PF: tasa según tramo mensual y resta retenciones', () => {
  assert.deepEqual(
    [calcularResicoPf(25000).tasa, calcularResicoPf(25000.01).tasa, calcularResicoPf(100000).tasa],
    [1, 1.1, 2],
  );
  const r = calcularResicoPf(40000, 200);
  assert.equal(r.isrMensual, 440);
  assert.equal(r.aPagar, 240);
  assert.throws(() => calcularResicoPf(4000000));
});

test('IVA: agregar y desglosar', () => {
  assert.deepEqual(calcularIva(1000, 'agregar'), { subtotal: 1000, iva: 160, total: 1160, tasa: 16 });
  assert.deepEqual(calcularIva(1160, 'desglosar'), { subtotal: 1000, iva: 160, total: 1160, tasa: 16 });
  assert.equal(calcularIva(1080, 'desglosar', 8).subtotal, 1000);
});

test('retenciones: honorarios y RESICO', () => {
  const h = calcularRetenciones(10000, 'honorarios');
  assert.deepEqual(
    [h.iva, h.retencionIsr, h.retencionIva, h.total],
    [1600, 1000, 1066.67, 9533.33],
  );
  const r = calcularRetenciones(10000, 'resico', false);
  assert.deepEqual([r.retencionIsr, r.retencionIva, r.total], [125, 0, 11475]);
});
