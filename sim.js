/* Symulacja dochodu na emeryturze. Czysta matematyka, bez DOM.
   Wszystkie kwoty w dzisiejszych pieniądzach, po podatkach (w uproszczeniu). */
(function (root) {
  'use strict';
  var ADVANTAGED = ['IKE', 'IKZE', 'PPK'];
  var CASH = ['oszczednosci', 'gotowka'];
  var BELKA = 0.19, IKZE_TAX = 0.10, RENT_TAX = 0.085;
  // OFE: przybliżone dalsze trwanie życia w wieku 65 lat (miesiące) i część po podatku i składce zdrowotnej
  var OFE_MONTHS = 220, OFE_NET = 0.79;

  function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
  function sum(list) { return list.reduce(function (a, p) { return a + num(p.value); }, 0); }

  // realna stopa po podatku od nominalnego zysku
  function afterTax(real, inflation) { return real - Math.max(0, BELKA * (real + inflation)); }
  function monthly(annual) { return Math.pow(1 + annual, 1 / 12) - 1; }
  // wartość kapitału po n miesiącach z dopłatą s na koniec miesiąca
  function grow(p, s, m, n) {
    var f = Math.pow(1 + m, n);
    return p * f + (Math.abs(m) < 1e-12 ? s * n : s * (f - 1) / m);
  }
  // równa miesięczna wypłata wyczerpująca kapitał w n miesięcy
  function annuity(k, m, n) { return Math.abs(m) < 1e-12 ? k / n : k * m / (1 - Math.pow(1 + m, -n)); }
  function presentValue(a, m, n) { return Math.abs(m) < 1e-12 ? a * n : a * (1 - Math.pow(1 + m, -n)) / m; }

  function zusNet(g) { return g > 0 ? g - 0.09 * g - Math.max(0, 0.12 * g - 300) : 0; }
  function ofeNet(value, rate, years) { return value * Math.pow(1 + rate, years) / OFE_MONTHS * OFE_NET; }
  function rentNet(properties, costs) {
    var gross = 0, afterFee = 0;
    (properties || []).forEach(function (p) {
      var r = num(p.rentMonthly);
      if (r <= 0) return;
      gross += r;
      afterFee += r * (1 - num(p.managementFee));
    });
    return Math.max(0, afterFee - RENT_TAX * gross) * (1 - costs);
  }

  // dzisiejszy kapitał prywatny: bez OFE (liczone osobno) i bez odłożonej poduszki
  function capital(positions, buffer) {
    var ofe = sum(positions.filter(function (p) { return p.wrapper === 'OFE'; }));
    var list = positions.filter(function (p) { return p.wrapper !== 'OFE'; });
    var cash = function (wrappers) {
      return sum(list.filter(function (p) { return CASH.indexOf(p.category) >= 0 && wrappers(p.wrapper); }));
    };
    var ikze = sum(list.filter(function (p) { return p.wrapper === 'IKZE'; }));
    var adv = sum(list.filter(function (p) { return ADVANTAGED.indexOf(p.wrapper) >= 0; }));
    var taxable = sum(list) - adv;
    // poduszka najpierw z gotówki poza IKE/IKZE/PPK
    var fromTaxable = Math.min(buffer, cash(function (w) { return ADVANTAGED.indexOf(w) < 0; }));
    var fromOther = Math.min(buffer - fromTaxable, cash(function (w) { return w === 'IKE' || w === 'PPK'; }));
    var fromIkze = Math.min(buffer - fromTaxable - fromOther, cash(function (w) { return w === 'IKZE'; }));
    return { taxable: taxable - fromTaxable, other: adv - ikze - fromOther, ikze: ikze - fromIkze, ofe: ofe, buffer: fromTaxable + fromOther + fromIkze };
  }

  /* input: { positions, properties, pension, age, retireAge, endAge, monthlySavings,
     rBefore, rDuring, inflation, buffer, keepWorking, rentCost, target }  (stopy jako ułamki) */
  function simulate(x) {
    var start = Math.max(x.age, x.retireAge);
    var end = Math.max(x.endAge, start + 1);
    var years = start - x.age, n = years * 12, N = (end - start) * 12;
    var c = capital(x.positions, x.buffer);

    var mAdv = monthly(x.rBefore), mTax = monthly(afterTax(x.rBefore, x.inflation));
    function accumulate(months) {
      return {
        taxable: grow(c.taxable, x.monthlySavings, mTax, months),
        other: grow(c.other, 0, mAdv, months),
        ikze: grow(c.ikze, 0, mAdv, months)
      };
    }
    var at = accumulate(n);
    var ikzeTax = at.ikze * IKZE_TAX;
    var advK = at.other + at.ikze - ikzeTax, taxK = at.taxable;
    var dAdv = monthly(x.rDuring), dTax = monthly(afterTax(x.rDuring, x.inflation));
    var payAdv = annuity(advK, dAdv, N), payTax = annuity(taxK, dTax, N);

    var pension = x.pension || {};
    var gross = x.keepWorking ? pension.forecastKeepWorking : pension.forecastStopNow;
    var zus = zusNet(num(gross));
    var ofe = ofeNet(c.ofe, x.rBefore, years);
    var rent = rentNet(x.properties, x.rentCost);
    var fromCapital = payAdv + payTax;
    var total = zus + ofe + rent + fromCapital;
    var gap = total - x.target;

    var extraCapital = null, extraSaving = null;
    if (gap < -0.5) {
      extraCapital = presentValue(-gap, dTax, N);
      if (n > 0) extraSaving = extraCapital / grow(0, 1, mTax, n);
    }

    var series = [];
    for (var a = x.age; a < start; a++) {
      var v = accumulate((a - x.age) * 12);
      series.push({ age: a, adv: v.other + v.ikze, taxable: v.taxable });
    }
    function left(k, pay, m, months) { return Math.max(0, grow(k, -pay, m, months)); }
    for (var b = start; b <= end; b++) {
      var months = (b - start) * 12;
      series.push({ age: b, adv: left(advK, payAdv, dAdv, months), taxable: left(taxK, payTax, dTax, months) });
    }

    var interest = advK * Math.max(0, dAdv) + taxK * Math.max(0, dTax);
    return {
      start: start, end: end, years: years, retired: x.age >= x.retireAge,
      today: c, ikzeTax: ikzeTax, capitalAtStart: advK + taxK,
      zus: zus, zusGross: num(gross), zusMissing: typeof gross !== 'number',
      ofe: ofe, rent: rent, fromCapital: fromCapital, total: total, gap: gap,
      keep: { fromCapital: interest, total: zus + ofe + rent + interest },
      extraCapital: extraCapital, extraSaving: extraSaving, series: series
    };
  }

  var api = { simulate: simulate, zusNet: zusNet, ofeNet: ofeNet, rentNet: rentNet, annuity: annuity, grow: grow, monthly: monthly, afterTax: afterTax, capital: capital };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PortfelSim = api;
})(this);
