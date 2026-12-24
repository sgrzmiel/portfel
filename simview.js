/* Sekcja „Symulacja emerytury”: suwaki, wynik, wykres. Matematyka w sim.js. */
(function () {
  'use strict';
  var U = window.PortfelUI, S = window.PortfelSim, el = U.el, add = U.add, zl = U.zl;
  var V = window.PortfelSimView = {};
  var KEY = 'portfel.sim';

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function store(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* bez pamięci */ } }
  var changed = load();
  var open = {};

  function defaults(plan) {
    var pick = function (v, d) { return U.isNum(v) ? v : d; };
    return { age: pick(plan.age, 40), endAge: pick(plan.endAge, 90), monthlySavings: pick(plan.monthlySavings, 0), rBefore: 3, rDuring: 2,
      inflation: 2.5, buffer: 100000, keepWorking: true, rentCost: 10, target: pick(plan.targetMonthly, 12000) };
  }

  function niceTop(max) {
    var p = Math.pow(10, Math.floor(Math.log10(max))), m = max / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  function drawChart(host, r) {
    var W = host.clientWidth, H = 260, L = 48, R = 8, T = 22, B = 24;
    if (!W) return;
    var s = r.series, a0 = s[0].age, a1 = s[s.length - 1].age;
    var top = niceTop(Math.max.apply(null, s.map(function (d) { return d.adv + d.taxable; }).concat(1000)));
    var x = function (a) { return L + (a - a0) / (a1 - a0 || 1) * (W - L - R); };
    var y = function (v) { return T + (1 - v / top) * (H - T - B); };
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, height: H, 'aria-hidden': true });
    for (var i = 0; i <= 4; i++) {
      var v = top * i / 4;
      add(svg, el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: 'var(--grid)', 'stroke-width': 1 }));
      add(svg, el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, U.compact(v)));
    }
    function band(lower, upper, color) {
      var up = s.map(function (d) { return x(d.age) + ',' + y(upper(d)); });
      var back = s.map(function (d) { return x(d.age) + ',' + y(lower(d)); }).reverse();
      add(svg, el('path', { d: 'M' + up.concat(back).join('L') + 'Z', fill: color, 'fill-opacity': 0.85, stroke: 'var(--card)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    }
    band(function () { return 0; }, function (d) { return d.adv; }, 'var(--s1)');
    band(function (d) { return d.adv; }, function (d) { return d.adv + d.taxable; }, 'var(--s3)');
    var xs = x(r.start);
    add(svg, el('line', { x1: xs, x2: xs, y1: T - 8, y2: H - B, stroke: 'var(--ink2)', 'stroke-width': 1.5, 'stroke-dasharray': '6 5' }));
    add(svg, el('text', { x: xs, y: 10, 'text-anchor': xs < 90 ? 'start' : xs > W - 90 ? 'end' : 'middle' }, 'emerytura: ' + r.start + ' lat'));
    var step = Math.max(5, Math.ceil((a1 - a0) / Math.max(2, Math.floor(W / 70)) / 5) * 5);
    for (var a = Math.ceil(a0 / step) * step; a <= a1; a += step) add(svg, el('text', { x: x(a), y: H - 6, 'text-anchor': 'middle' }, a + ' l.'));
    var cross = el('line', { y1: T, y2: H - B, stroke: 'var(--ink)', 'stroke-width': 1, visibility: 'hidden' });
    add(svg, cross);
    host.replaceChildren(svg);
    var idx = 0;
    function show(i) {
      idx = Math.max(0, Math.min(s.length - 1, i));
      var d = s[idx], px = x(d.age), box = host.getBoundingClientRect();
      cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
      U.showTip(box.left + px, box.top + T + 20, [el('div', { class: 'muted' }, 'Wiek ' + d.age),
        el('div', { class: 'row' }, el('span', null, 'IKE, IKZE, PPK'), el('b', null, zl(d.adv))),
        el('div', { class: 'row' }, el('span', null, 'Pozostały kapitał'), el('b', null, zl(d.taxable))),
        el('div', { class: 'row total' }, el('span', null, 'Razem'), el('b', null, zl(d.adv + d.taxable)))]);
    }
    function hide() { U.hideTip(); cross.setAttribute('visibility', 'hidden'); }
    host.onpointermove = host.onpointerdown = function (e) {
      var px = e.clientX - host.getBoundingClientRect().left;
      show(Math.round((px - L) / (W - L - R) * (s.length - 1)));
    };
    host.onpointerleave = host.onblur = hide;
    host.onfocus = function () { show(idx); };
    host.onkeydown = function (e) {
      if (e.key === 'ArrowLeft') { show(idx - 1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { show(idx + 1); e.preventDefault(); }
    };
  }

  function inYears(n) {
    var t = n % 10, h = n % 100;
    return n === 1 ? '1 rok' : n + (t >= 2 && t <= 4 && (h < 12 || h > 14) ? ' lata' : ' lat');
  }

  /* ctx: { positions, properties, pension, plan, responsive(host, draw) } */
  V.section = function (ctx) {
    var base = defaults(ctx.plan || {});
    var cur = Object.assign({}, base, changed);
    var retireAge = ctx.pension && U.isNum(ctx.pension.retirementAge) ? ctx.pension.retirementAge : 65;
    var c = U.card({ id: 'symulacja', cls: 'span12 sim', title: 'Symulacja emerytury', sub: 'Miesięczny dochód z całego majątku, w dzisiejszych pieniądzach, po podatkach. Nieruchomości nie są sprzedawane.' });
    var head = el('div', { class: 'sim-head' }), rest = el('div'), chartHost = el('div', { class: 'chart', tabindex: 0, role: 'group', 'aria-label': 'Kapitał według wieku. Strzałki zmieniają wiek.', style: 'min-height:260px' });
    var last;

    function input(params) {
      return { positions: ctx.positions, properties: ctx.properties, pension: ctx.pension, age: params.age, retireAge: retireAge, endAge: params.endAge,
        monthlySavings: params.monthlySavings, rBefore: params.rBefore / 100, rDuring: params.rDuring / 100, inflation: params.inflation / 100,
        buffer: params.buffer, keepWorking: params.keepWorking, rentCost: params.rentCost / 100, target: params.target };
    }
    function perMonth(v) { return zl(v) + ' / mies.'; }
    function fig(label, value, sub) { return el('div', { class: 'figure' }, el('span', null, label), el('b', null, value), el('small', null, sub)); }

    function update() {
      var r = last = S.simulate(input(cur));
      var short = r.gap < -0.5;
      head.replaceChildren();
      add(head, [
        el('div', null,
          el('p', { class: 'sim-label' }, r.retired ? 'Dochód od teraz (' + r.start + ' lat)' : 'Dochód od ' + r.start + '. roku życia (za ' + inYears(r.years) + ')'),
          el('p', { class: 'sim-value', 'aria-live': 'polite' }, zl(r.total), el('small', null, ' / mies.'))),
        el('div', { class: 'verdict ' + (short ? 'short' : 'ok') },
          el('span', null, short ? '▼ Brakuje do celu' : '▲ Nadwyżka ponad cel'),
          el('b', null, perMonth(Math.abs(r.gap))),
          el('small', null, 'cel: ' + perMonth(cur.target)))
      ]);

      var parts = [['ZUS (netto)', r.zus, 'var(--s7)'], ['OFE (netto)', r.ofe, 'var(--s5)'], ['Najem (netto)', r.rent, 'var(--s4)'], ['Kapitał', r.fromCapital, 'var(--s3)']];
      var scale = Math.max(r.total, cur.target, 1);
      rest.replaceChildren();
      add(rest, [
        el('div', { class: 'income' },
          el('div', { class: 'income-bar', 'aria-hidden': true },
            parts.map(function (p) { return el('i', { style: 'width:' + p[1] / scale * 100 + '%;background:' + p[2] }); }),
            el('u', { style: 'left:' + cur.target / scale * 100 + '%' })),
          el('ul', { class: 'inline-legend' }, parts.map(function (p) { return el('li', null, U.swatch(p[2]), p[0], el('b', null, zl(p[1]))); }))),
        short && el('div', { class: 'need' },
          el('p', null, 'Żeby domknąć cel, w wieku ' + r.start + ' lat potrzeba jeszcze ok. ', el('b', null, zl(r.extraCapital)), ' kapitału poza IKE/IKZE/PPK.'),
          r.extraSaving !== null
            ? el('p', null, 'To dodatkowe oszczędzanie ok. ', el('b', null, perMonth(r.extraSaving)), ' od dziś do emerytury (ponad ' + zl(cur.monthlySavings) + ' z suwaka).')
            : el('p', null, 'Wiek emerytalny jest już osiągnięty, więc nie ma okresu na dalsze oszczędzanie.')),
        r.zusMissing && el('p', { class: 'note' }, 'Brak prognozy ZUS dla tego wariantu: ZUS liczony jako 0 zł.'),
        el('div', { class: 'sim-figures' },
          fig('Kapitał w wieku ' + r.start + ' lat', zl(r.capitalAtStart), 'bez OFE, po 10% podatku od IKZE'),
          fig('Wypłacany do ' + r.end + ' lat', perMonth(r.fromCapital), 'kapitał schodzi do zera'),
          fig('Albo tylko realne zyski', perMonth(r.keep.fromCapital), 'kapitał zostaje; razem ' + perMonth(r.keep.total)),
          fig('Odłożona poduszka', zl(r.today.buffer), r.today.buffer < cur.buffer - 0.5 ? 'tyle jest gotówki; mniej niż ' + zl(cur.buffer) : 'poza symulacją')),
        el('h3', { class: 'sim-sub' }, 'Kapitał według wieku (bez OFE)'),
        el('div', { class: 'legend' }, el('span', null, U.swatch('var(--s1)'), 'IKE, IKZE, PPK'), el('span', null, U.swatch('var(--s3)'), 'Pozostały kapitał')),
        chartHost,
        U.disclosure(open, 'simtable', 'Pokaż dane wykresu w tabeli', el('div', { class: 'scroll' }, el('table', null,
          el('thead', null, el('tr', null, ['Wiek', 'IKE, IKZE, PPK', 'Pozostały', 'Razem'].map(function (h) { return el('th', null, h); }))),
          el('tbody', null, r.series.filter(function (d, i) { return i === 0 || d.age % 5 === 0 || d.age === r.start || d.age === r.end; }).map(function (d) {
            return el('tr', null, el('td', null, String(d.age)), [d.adv, d.taxable, d.adv + d.taxable].map(function (v) { return el('td', { class: 'num' }, zl(v)); }));
          }))))),
        scenarios()
      ]);
      drawChart(chartHost, r);
    }

    function scenarios() {
      var list = [['Pesymistyczny', 1, 1], ['Twój (bazowy)', cur.rBefore, cur.rDuring], ['Optymistyczny', 5, 3]].map(function (s) {
        return { name: s[0], a: s[1], b: s[2], r: S.simulate(input(Object.assign({}, cur, { rBefore: s[1], rDuring: s[2] }))) };
      });
      var scale = Math.max.apply(null, list.map(function (s) { return s.r.total; }).concat(cur.target, 1));
      return el('div', null, el('h3', { class: 'sim-sub' }, 'Trzy scenariusze'),
        el('ul', { class: 'scen' }, list.map(function (s, i) {
          return el('li', { class: i === 1 ? 'base' : '' },
            el('span', null, s.name, el('small', null, 'zysk realny ' + U.num(s.a) + '% przed, ' + U.num(s.b) + '% w trakcie')),
            el('div', { class: 'scen-bar', 'aria-hidden': true }, el('i', { style: 'width:' + s.r.total / scale * 100 + '%' }), el('u', { style: 'left:' + cur.target / scale * 100 + '%' })),
            el('b', null, zl(s.r.total), el('small', { class: U.tone(s.r.gap) }, U.zlS(s.r.gap))));
        })));
    }

    /* ---------- sterowanie ---------- */
    var controls = el('div', { class: 'sim-controls' });
    function set(key, value) { cur[key] = changed[key] = value; store(changed); update(); }
    function slider(label, key, min, max, step, format) {
      var out = el('b', null, format(cur[key]));
      return el('label', { class: 'slider' }, el('span', { class: 'rank-top' }, el('span', null, label), out),
        el('input', { type: 'range', min: Math.min(min, cur[key]), max: Math.max(max, cur[key]), step: step, value: cur[key], 'data-key': 'sim-' + key, 'aria-label': label,
          oninput: function (e) { var v = Number(e.target.value); out.textContent = format(v); set(key, v); } }));
    }
    function paintControls() {
      var lata = function (v) { return v + ' lat'; }, proc = function (v) { return U.num(v) + '%'; };
      controls.replaceChildren();
      add(controls, [
        slider('Twój wiek', 'age', 18, 80, 1, lata),
        slider('Cel: wydatki miesięczne', 'target', 2000, 40000, 500, zl),
        slider('Nowe oszczędności co miesiąc', 'monthlySavings', 0, 50000, 500, zl),
        el('div', { class: 'slider' }, el('span', { class: 'rank-top' }, el('span', null, 'Realny zysk przed emeryturą')),
          U.seg('Zysk przed emeryturą', [[1, '1%'], [3, '3%'], [5, '5%']], cur.rBefore, function (v) {
            set('rBefore', v); paintControls();
            var n = controls.querySelector('[data-key="Zysk przed emeryturą' + v + '"]');
            if (n) n.focus({ preventScroll: true });
          })),
        el('label', { class: 'switch' }, el('input', { type: 'checkbox', role: 'switch', checked: cur.keepWorking, 'data-key': 'sim-work', onchange: function (e) { set('keepWorking', e.target.checked); } }),
          el('span', null, 'Pracuję i opłacam składki do ' + retireAge + '. roku')),
        U.disclosure(open, 'simmore', 'Więcej ustawień', el('div', null,
          slider('Wypłacam kapitał do wieku', 'endAge', 70, 105, 1, lata),
          slider('Realny zysk na emeryturze', 'rDuring', 0, 5, 0.5, proc),
          slider('Inflacja (do podatku od zysków)', 'inflation', 0, 8, 0.5, proc),
          slider('Poduszka gotówkowa na boku', 'buffer', 0, 500000, 10000, zl),
          slider('Koszty i pustostany najmu', 'rentCost', 0, 40, 1, proc))),
        el('button', { type: 'button', class: 'btn', 'data-key': 'sim-reset', onclick: function () {
          changed = {}; store(changed); Object.assign(cur, base); paintControls(); update();
        } }, 'Przywróć domyślne')
      ]);
    }

    paintControls();
    add(c, el('div', { class: 'sim-grid' }, head, controls, rest));
    add(c, el('div', { class: 'assume' }, el('h3', null, 'Założenia'), el('ul', null, [
      'Wszystkie kwoty w dzisiejszych pieniądzach; „zysk realny” to zysk ponad inflację.',
      'Podatki uproszczone: 19% od nominalnego zysku poza IKE, IKZE i PPK; 10% od IKZE przy przejściu na emeryturę; 8,5% ryczałtu od czynszu brutto. Zasady wypłat z PPK i wyższy próg ryczałtu są pominięte.',
      'ZUS: prognoza pochodzi z ZUS i opiera się na jego założeniach; przyjmujemy, że jest w dzisiejszych pieniądzach. Netto = po składce zdrowotnej 9% i podatku 12% z kwotą zmniejszającą 300 zł.',
      'OFE liczone osobno. Ze stron ZUS wynika, że prognoza z konta i subkonta nie obejmuje salda OFE (to nasz wniosek, nie zapis wprost). Przyjmujemy: wartość OFE rośnie o zysk realny sprzed emerytury, dzielona przez 220 miesięcy (przybliżone dalsze trwanie życia w wieku 65 lat), razy 0,79 (podatek i składka zdrowotna). Zostaje też po przerwaniu pracy.',
      'Kapitał: wszystkie finanse z ostatniego odczytu (niezależnie od przełącznika gotówki), bez OFE i bez poduszki. Nowe oszczędności trafiają poza IKE/IKZE/PPK; bez nowych wpłat do PPK.',
      'Nieruchomości zostają i dają tylko czynsz, realnie stały. Niewynajmowane nic nie dają.',
      'To symulacja, nie prognoza i nie porada inwestycyjna.'
    ].map(function (t) { return el('li', null, t); }))));
    update();
    ctx.responsive(chartHost, function () { if (last) drawChart(chartHost, last); });
    return c;
  };
})();
