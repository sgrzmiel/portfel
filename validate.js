/* Sprawdzanie formatu data.js. Używane przez stronę i przez tools/check.js. */
(function (root) {
  'use strict';
  var SOURCES = ['mbank', 'xtb', 'pko', 'nn'];
  var WRAPPERS = ['zwykle', 'IKE', 'IKZE', 'PPK', 'OFE'];
  var CATEGORIES = ['fundusze', 'akcje', 'etf', 'obligacje', 'oszczednosci', 'gotowka', 'inne'];

  function isDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = new Date(s + 'T00:00:00Z');
    return !isNaN(d) && d.toISOString().slice(0, 10) === s;
  }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  var ASSETS = ['akcje', 'obligacje', 'gotowka', 'inne'];
  var REGIONS = ['swiat', 'usa', 'europa', 'em', 'polska', 'mieszane'];
  var LEVELS = ['wysokie', 'srednie', 'info'];

  function validate(data) {
    var errors = [], warnings = [];
    if (!data || typeof data !== 'object') return { errors: ['Brak obiektu PORTFEL_DATA.'], warnings: warnings };
    if (data.schema !== 1) errors.push('Nieobsługiwana wersja formatu (schema powinno być 1).');
    if (!Array.isArray(data.snapshots) || !data.snapshots.length) {
      errors.push('Brak odczytów (snapshots).');
      return { errors: errors, warnings: warnings };
    }
    var prevDate = '';
    data.snapshots.forEach(function (s, i) {
      var at = 'Odczyt ' + (i + 1);
      if (!s || typeof s !== 'object') { errors.push(at + ': nie jest obiektem.'); return; }
      if (!isDate(s.date)) errors.push(at + ': zła data.');
      else {
        at = 'Odczyt ' + s.date;
        if (s.date <= prevDate) errors.push(at + ': daty muszą rosnąć i się nie powtarzać.');
        prevDate = s.date;
      }
      if (s.pension !== undefined) {
        if (!s.pension || typeof s.pension !== 'object') errors.push(at + ': pension musi być obiektem.');
        else ['asOfYear', 'account', 'subaccount', 'total', 'retirementAge', 'forecastKeepWorking', 'forecastStopNow'].forEach(function (k) {
          if (s.pension[k] !== undefined && !isNum(s.pension[k])) errors.push(at + ': pension.' + k + ' musi być liczbą.');
        });
      }
      if (!Array.isArray(s.positions)) { errors.push(at + ': brak listy positions.'); return; }
      var ids = Object.create(null);
      s.positions.forEach(function (p, j) {
        if (!p || typeof p !== 'object') { errors.push(at + ': pozycja ' + (j + 1) + ' nie jest obiektem.'); return; }
        var w = at + ', pozycja ' + (p.id || j + 1);
        if (typeof p.id !== 'string' || !p.id) errors.push(w + ': brak id.');
        else if (ids[p.id]) errors.push(w + ': powtórzone id.');
        ids[p.id] = true;
        if (typeof p.name !== 'string' || !p.name) errors.push(w + ': brak nazwy.');
        if (!isNum(p.value)) errors.push(w + ': value musi być liczbą.');
        else if (p.value < 0) warnings.push(w + ': ujemna wartość.');
        if (p.profit !== undefined && !isNum(p.profit)) errors.push(w + ': profit musi być liczbą albo pominięty.');
        if (p.units !== undefined && !isNum(p.units)) errors.push(w + ': units musi być liczbą albo pominięte.');
        if (p.maturity !== undefined && !isDate(p.maturity)) errors.push(w + ': zła data wykupu.');
        if (SOURCES.indexOf(p.source) < 0) warnings.push(w + ': nieznane źródło.');
        if (WRAPPERS.indexOf(p.wrapper) < 0) warnings.push(w + ': nieznane opakowanie (liczone jako zwykłe).');
        if (CATEGORIES.indexOf(p.category) < 0) warnings.push(w + ': nieznana kategoria (liczona jako inne).');
        if (p.assetClass !== undefined && ASSETS.indexOf(p.assetClass) < 0) warnings.push(w + ': nieznana klasa aktywów.');
        if (p.region !== undefined && REGIONS.indexOf(p.region) < 0) warnings.push(w + ': nieznany region.');
        ['theme', 'currency'].forEach(function (k) {
          if (p[k] !== undefined && typeof p[k] !== 'string') errors.push(w + ': ' + k + ' musi być tekstem.');
        });
      });
    });
    if (data.notes !== undefined) {
      if (!Array.isArray(data.notes)) errors.push('notes musi być listą.');
      else data.notes.forEach(function (n, i) {
        if (!n || typeof n.title !== 'string' || typeof n.text !== 'string') errors.push('Uwaga ' + (i + 1) + ': wymagane pola title i text.');
        else if (LEVELS.indexOf(n.level) < 0) warnings.push('Uwaga ' + (i + 1) + ': nieznany poziom (pokazana jako informacja).');
      });
    }
    if (data.plan !== undefined) {
      if (!data.plan || typeof data.plan !== 'object') errors.push('plan musi być obiektem.');
      else ['age', 'monthlySavings', 'targetMonthly'].forEach(function (k) {
        if (data.plan[k] !== undefined && !(isNum(data.plan[k]) && data.plan[k] >= 0)) errors.push('plan.' + k + ' musi być liczbą nieujemną.');
      });
    }
    if (data.properties !== undefined) {
      if (!Array.isArray(data.properties)) errors.push('properties musi być listą.');
      else data.properties.forEach(function (p, i) {
        var w = 'Nieruchomość ' + (i + 1);
        if (!p || typeof p !== 'object') { errors.push(w + ': nie jest obiektem.'); return; }
        if (typeof p.name !== 'string' || !p.name) errors.push(w + ': brak nazwy.');
        if (!isNum(p.value)) errors.push(w + ': value musi być liczbą.');
        ['area', 'built', 'pricePerM2Low', 'pricePerM2High', 'loan', 'rentMonthly', 'managementFee'].forEach(function (k) {
          if (p[k] !== undefined && !isNum(p[k])) errors.push(w + ': ' + k + ' musi być liczbą albo pominięte.');
        });
        if (isNum(p.managementFee) && (p.managementFee < 0 || p.managementFee >= 1)) errors.push(w + ': managementFee to ułamek, np. 0.1.');
        if (p.kind !== 'mieszkanie' && p.kind !== 'dom') warnings.push(w + ': nieznany rodzaj.');
        if (p.asOf !== undefined && !isDate(p.asOf)) errors.push(w + ': zła data asOf.');
      });
    }
    return { errors: errors, warnings: warnings };
  }

  var api = { validate: validate, SOURCES: SOURCES, WRAPPERS: WRAPPERS, CATEGORIES: CATEGORIES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PortfelFormat = api;
})(this);
