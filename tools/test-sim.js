#!/usr/bin/env node
// Testy matematyki symulacji: node tools/test-sim.js  (wszystkie liczby zmyślone)
'use strict';
const assert = require('assert');
const S = require('../sim.js');
const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

// ZUS netto
near(S.zusNet(0), 0);
near(S.zusNet(2000), 2000 - 180);                 // podatek mniejszy niż kwota zmniejszająca
near(S.zusNet(5000), 5000 - 450 - 300);

// OFE: wartość / 220 miesięcy, po 21% potrąceń
near(S.ofeNet(22000, 0, 10), 79);
near(S.ofeNet(22000, 0.03, 10), 79 * Math.pow(1.03, 10));

// najem: opłata za zarządzanie, ryczałt od brutto, potem koszty
const props = [{ rentMonthly: 1000 }, { rentMonthly: 2000, managementFee: 0.1 }, { value: 1 }];
near(S.rentNet(props, 0), 1000 + 1800 - 255);
near(S.rentNet(props, 0.1), (1000 + 1800 - 255) * 0.9);

// renta kapitałowa, także przy stopie 0
near(S.annuity(1200, 0, 12), 100);
near(S.grow(0, 100, 0, 12), 1200);
const m = S.monthly(0.03);
near(S.grow(100000, -S.annuity(100000, m, 240), m, 240), 0, 0.001);
near(S.afterTax(0.03, 0.025), 0.03 - 0.19 * 0.055, 1e-12);
near(S.afterTax(-0.03, 0.025), -0.03, 1e-12);     // podatek nie spada poniżej zera

const positions = [
  { value: 50000, wrapper: 'zwykle', category: 'oszczednosci' },
  { value: 40000, wrapper: 'zwykle', category: 'etf' },
  { value: 20000, wrapper: 'IKE', category: 'etf' },
  { value: 10000, wrapper: 'IKZE', category: 'etf' },
  { value: 5000, wrapper: 'PPK', category: 'fundusze' },
  { value: 22000, wrapper: 'OFE', category: 'fundusze' }
];
assert.deepStrictEqual(S.capital(positions, 30000), { taxable: 60000, other: 25000, ikze: 10000, ofe: 22000, buffer: 30000 });
assert.strictEqual(S.capital(positions, 80000).buffer, 50000);   // poduszka tylko z gotówki

const base = {
  positions, properties: props, pension: { forecastKeepWorking: 5000, forecastStopNow: 2000 },
  age: 45, retireAge: 65, endAge: 85, monthlySavings: 0, rBefore: 0, rDuring: 0, inflation: 0,
  buffer: 30000, keepWorking: true, rentCost: 0, target: 10000
};
const r = S.simulate(base);
near(r.capitalAtStart, 60000 + 25000 + 9000);     // IKZE po 10% podatku, OFE poza kapitałem
near(r.ofe, 79);
near(r.fromCapital, 94000 / 240);
near(r.total, 4250 + 79 + 2545 + 94000 / 240);
near(r.extraCapital, -r.gap * 240);
near(r.extraSaving, r.extraCapital / 240);
assert.strictEqual(r.series.length, 41);
near(r.series[40].adv + r.series[40].taxable, 0);
const stop = S.simulate({ ...base, keepWorking: false });
assert.strictEqual(stop.zusGross, 2000);
near(stop.ofe, 79);                               // OFE zostaje także po przerwaniu pracy

// po dopłaceniu wyliczonej kwoty luka znika (także ze stopami i podatkiem)
const withRates = { ...base, rBefore: 0.03, rDuring: 0.02, inflation: 0.025 };
const q = S.simulate(withRates);
near(S.simulate({ ...withRates, monthlySavings: q.extraSaving }).gap, 0);

// wiek emerytalny już osiągnięty
const old = S.simulate({ ...base, age: 70 });
assert.ok(old.retired && old.years === 0 && old.start === 70 && old.extraSaving === null);
assert.ok(S.simulate({ ...base, age: 95, endAge: 90 }).end === 96);

// puste dane nie dają NaN
const empty = S.simulate({ ...base, positions: [], properties: [], pension: undefined });
assert.ok(empty.total === 0 && empty.zusMissing);
console.log('OK: symulacja');
