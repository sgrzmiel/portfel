/* Nieruchomości i majątek łącznie. Portfel finansowy i jego podziały nie zawierają nieruchomości. */
(function () {
  'use strict';
  var U = window.PortfelUI, el = U.el, add = U.add, zl = U.zl, pct = U.pct, isNum = U.isNum;
  var E = window.PortfelEstate = {};

  // loan: brak = nieznany (nie 0), 0 = bez kredytu
  E.totals = function (props, financial) {
    var gross = U.sum(props);
    var loans = props.reduce(function (a, p) { return a + (isNum(p.loan) ? p.loan : 0); }, 0);
    return { estate: gross, loans: loans, unknown: props.filter(function (p) { return !isNum(p.loan); }).length, financial: financial, total: financial + gross - loans };
  };
  function loanNote(t) {
    if (t.unknown) return 'Kredyty: brak danych dla ' + t.unknown + ' z nieruchomości, więc nie są odjęte.';
    return t.loans > 0 ? 'Po odjęciu kredytów: ' + zl(t.loans) + '.' : 'Bez kredytów.';
  }

  /* pasek w nagłówku */
  E.wealth = function (props, financial) {
    var t = E.totals(props, financial), assets = t.financial + t.estate;
    return el('div', { class: 'wealth' },
      el('div', { class: 'wealth-total' }, el('span', null, 'Majątek łącznie (szacunek)'), el('b', null, zl(t.total))),
      el('div', { class: 'wealth-split' },
        U.meter([[t.financial, '#338ced'], [t.estate, '#d28e05']], assets),
        el('ul', { class: 'compo-legend' },
          el('li', null, U.swatch('#338ced'), 'Finanse (z gotówką)', el('b', null, zl(t.financial)), el('span', null, pct(assets > 0 ? t.financial / assets : 0))),
          el('li', null, U.swatch('#d28e05'), 'Nieruchomości', el('b', null, zl(t.estate)), el('span', null, pct(assets > 0 ? t.estate / assets : 0)))),
        el('small', null, loanNote(t))));
  };

  function after(p) { return p.rentMonthly * (1 - (isNum(p.managementFee) ? p.managementFee : 0)); }

  E.section = function (props) {
    if (!props.length) return null;
    var rented = props.filter(function (p) { return isNum(p.rentMonthly) && p.rentMonthly > 0; });
    var gross = rented.reduce(function (a, p) { return a + p.rentMonthly; }, 0);
    var net = rented.reduce(function (a, p) { return a + after(p); }, 0);
    var rentedValue = U.sum(rented);
    var c = U.card({ id: 'nieruchomosci', cls: 'span12', title: 'Nieruchomości', sub: 'Wartości to szacunek na podstawie cen za m², nie wycena.' });
    function figure(label, value, sub) {
      return el('div', { class: 'figure' }, el('span', null, label), el('b', null, value), sub && el('small', null, sub));
    }
    add(c, el('div', { class: 'figures' },
      figure('Wartość łącznie (szacunek)', zl(U.sum(props)), props.length + ' × nieruchomość'),
      rented.length > 0 && figure('Najem miesięcznie', zl(net), 'po zarządzaniu · brutto ' + zl(gross)),
      rented.length > 0 && figure('Najem rocznie', zl(net * 12), 'po zarządzaniu · brutto ' + zl(gross * 12)),
      rentedValue > 0 && figure('Rentowność najmu', pct(net * 12 / rentedValue), 'rocznie, od wartości wynajmowanych, przed podatkiem dochodowym')));
    add(c, el('ul', { class: 'homes' }, props.map(function (p) {
      var low = isNum(p.area) && isNum(p.pricePerM2Low) ? p.area * p.pricePerM2Low : null;
      var high = isNum(p.area) && isNum(p.pricePerM2High) ? p.area * p.pricePerM2High : null;
      var range = null;
      if (low !== null && high !== null && high > low) {
        var mid = Math.max(0, Math.min(100, (p.value - low) / (high - low) * 100));
        range = el('div', { class: 'range' },
          el('div', { class: 'range-bar', 'aria-hidden': true }, el('i', { style: 'left:' + mid + '%' })),
          el('div', { class: 'rank-top' }, el('small', null, zl(low)), el('small', null, 'widełki'), el('small', null, zl(high))));
      }
      var facts = [p.kind === 'dom' ? 'Dom' : 'Mieszkanie', isNum(p.area) && U.num(p.area) + ' m²', isNum(p.built) && 'rok budowy ' + p.built].filter(Boolean).join(' · ');
      var isRented = rented.indexOf(p) >= 0;
      return el('li', null,
        el('div', { class: 'home-head' },
          el('span', { class: 'icon', style: '--tint:var(--s4)', 'aria-hidden': true }, el('svg', { viewBox: '0 0 24 24' }, el('path', { d: p.kind === 'dom' ? 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6' : 'M5 21V4h14v17M3 21h18M9 8h2M13 8h2M9 12h2M13 12h2M10 21v-4h4v4', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))),
          el('div', null, el('h3', null, p.name), el('small', null, facts))),
        el('p', { class: 'home-value' }, zl(p.value), el('span', null, 'szacunek')),
        range,
        el('dl', null,
          el('dt', null, 'Kredyt'), el('dd', null, !isNum(p.loan) ? 'kredyt: brak danych' : p.loan === 0 ? 'bez kredytu' : zl(p.loan)),
          el('dt', null, 'Najem'), el('dd', null, isRented ? zl(p.rentMonthly) + ' / mies. brutto' : 'nie jest wynajmowana'),
          isRented && isNum(p.managementFee) && p.managementFee > 0 && [el('dt', null, 'Po zarządzaniu (−' + pct(p.managementFee) + ')'), el('dd', null, zl(after(p)) + ' / mies.')],
          isRented && p.value > 0 && [el('dt', null, 'Rentowność roczna'), el('dd', null, pct(after(p) * 12 / p.value) + ' przed podatkiem')]),
        (p.source || p.asOf) && el('small', { class: 'home-src' }, [p.source && 'Źródło: ' + p.source, p.asOf && 'stan na ' + U.date(p.asOf)].filter(Boolean).join(' · ')));
    })));
    add(c, el('p', { class: 'note' }, 'Rentowność liczona od szacowanej wartości, po opłacie za zarządzanie, przed podatkiem dochodowym i innymi kosztami. Nieruchomości nie wchodzą do wartości portfela ani jego podziałów.'));
    return c;
  };
})();
