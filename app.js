(function () {
  'use strict';
  window.__appStarted = true;

  var F = window.PortfelFormat, U = window.PortfelUI, C = window.PortfelCharts, E = window.PortfelEstate;
  var el = U.el, add = U.add, zl = U.zl, zlS = U.zlS, pct = U.pct, pctS = U.pctS, sum = U.sum, tone = U.tone, meter = U.meter;
  var app = document.getElementById('app');
  var STALE_DAYS = 14;
  var CASHLIKE = ['oszczednosci', 'gotowka'];
  var RETIRE = ['IKE', 'IKZE', 'PPK', 'OFE'];
  var LEVEL = { wysokie: ['▲', 'Wysokie'], srednie: ['●', 'Średnie'], info: ['ℹ︎', 'Informacja'] };
  var NEUTRAL = 'var(--neutral)';

  /* Wymiary podziału. Kolejność kluczy ustala kolor: kolor idzie za bytem, nie za rangą. */
  var DIMS = {
    assetClass: { title: 'Klasa aktywów', labels: U.ASSET, key: function (p) { return p.assetClass || ''; } },
    region: { title: 'Region', labels: U.REGION, key: function (p) { return p.region || ''; } },
    currency: { title: 'Waluta', labels: { PLN: 'PLN', USD: 'USD', EUR: 'EUR', GBP: 'GBP', CHF: 'CHF' }, key: function (p) { return p.currency || 'PLN'; } },
    source: { title: 'Źródło', labels: U.SRC, key: function (p) { return p.source; } },
    category: { title: 'Kategoria', labels: U.CAT, key: function (p) { return p.category; }, color: function (k) { return 'var(--c-' + k + ')'; } },
    wrapper: { title: 'Opakowanie', labels: U.WRAP, key: function (p) { return p.wrapper; } }
  };
  function dimLabel(dim, k) {
    var l = DIMS[dim].labels;
    return !k ? 'Nie określono' : Object.prototype.hasOwnProperty.call(l, k) ? l[k] : k;
  }
  function dimColor(dim, k) {
    if (!k) return NEUTRAL;
    if (DIMS[dim].color) return DIMS[dim].color(k);
    var i = Object.keys(DIMS[dim].labels).indexOf(k);
    return i >= 0 && i < 7 ? 'var(--s' + (i + 1) + ')' : NEUTRAL;
  }

  /* ---------- stan ---------- */
  var state = { cash: true, dim: 'assetClass', slice: null, chart: 'total', group: 'category', sort: 'value', dir: -1,
    q: '', fCategory: '', fSource: '', fWrapper: '', fSlice: null, stressEq: -20, stressFx: 0, open: {} };
  try { state.cash = localStorage.getItem('portfel.cash') !== '0'; } catch (e) { /* file:// bez pamięci */ }

  /* ---------- dane ---------- */
  var all, snaps, notes = [], props = [], plan = {}, demo = false;
  function normalize(data) {
    return data.snapshots.map(function (s) {
      return { date: s.date, pension: s.pension, positions: s.positions.map(function (p) {
        return Object.assign({}, p, {
          category: F.CATEGORIES.indexOf(p.category) < 0 ? 'inne' : p.category,
          wrapper: F.WRAPPERS.indexOf(p.wrapper) < 0 ? 'zwykle' : p.wrapper,
          source: String(p.source || 'inne'),
          account: String(p.account || '—')
        });
      }) };
    });
  }
  function isCash(p) { return CASHLIKE.indexOf(p.category) >= 0; }
  function applyFilter() {
    snaps = all.map(function (s) {
      return { date: s.date, positions: s.positions.filter(function (p) { return state.cash || !isCash(p); }) };
    });
  }
  function latest() { return snaps[snaps.length - 1].positions; }
  function hasHistory() { return snaps.length > 1; }
  function groupBy(list, keyOf) {
    var m = new Map();
    list.forEach(function (p) { var k = keyOf(p); if (!m.has(k)) m.set(k, []); m.get(k).push(p); });
    return m;
  }
  function byValue(a, b) { return b.value - a.value; }

  /* ---------- wykresy zależne od szerokości ---------- */
  var drawn = [];
  var observer = 'ResizeObserver' in window ? new ResizeObserver(function (entries) {
    entries.forEach(function (en) {
      drawn.forEach(function (d) { if (d.host === en.target && d.width !== en.target.clientWidth) { d.width = en.target.clientWidth; d.draw(); } });
    });
  }) : null;
  function responsive(host, draw) { drawn.push({ host: host, width: 0, draw: draw }); return host; }

  function goTo(id) {
    var n = document.getElementById(id);
    if (n) n.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  /* ---------- pasek nawigacji ---------- */
  function nav(sections) {
    return el('nav', { class: 'topnav', 'aria-label': 'Sekcje' }, el('div', { class: 'topnav-in' },
      el('a', { class: 'brand', href: '#przeglad' }, el('span', { class: 'logo', 'aria-hidden': true }), 'Portfel'),
      el('div', { class: 'links' }, sections.map(function (s) { return el('a', { href: '#' + s[0], 'data-nav': s[0] }, s[1]); })),
      el('label', { class: 'switch', title: 'Wliczaj oszczędności i gotówkę' },
        el('input', { type: 'checkbox', role: 'switch', checked: state.cash, 'data-key': 'cash', 'aria-label': 'Wliczaj oszczędności i gotówkę', onchange: function (e) {
          state.cash = e.target.checked;
          try { localStorage.setItem('portfel.cash', state.cash ? '1' : '0'); } catch (x) { /* bez pamięci */ }
          applyFilter(); render();
        } }), el('span', null, 'Z gotówką'))));
  }
  function spy() {
    var current = null, links = app.querySelectorAll('[data-nav]');
    links.forEach(function (a) {
      var s = document.getElementById(a.getAttribute('data-nav'));
      if (s && s.getBoundingClientRect().top < window.innerHeight * 0.35) current = a;
    });
    if (window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = links[links.length - 1];
    links.forEach(function (a) {
      var on = a === (current || links[0]);
      if (on && !a.classList.contains('on')) {
        var box = a.parentNode;
        box.scrollLeft = a.offsetLeft - box.offsetLeft - box.clientWidth / 2 + a.offsetWidth / 2;
      }
      a.classList.toggle('on', on);
    });
  }
  window.addEventListener('scroll', function () { if (all) spy(); }, { passive: true });

  function banners() {
    var last = all[all.length - 1], age = U.days(last.date, U.today()), out = [];
    if (age > STALE_DAYS) out.push('Dane mają ' + U.plDays(age) + '. Odśwież je przez sesję Chrome, żeby zobaczyć aktualne wartości.');
    if (all.length > 1) {
      var now = new Set(last.positions.map(function (p) { return p.source; }));
      var gone = Array.from(new Set(all[all.length - 2].positions.map(function (p) { return p.source; }))).filter(function (s) { return !now.has(s); });
      if (gone.length) out.push('W ostatnim odczycie brakuje źródła: ' + gone.map(function (s) { return U.SRC[s] || s; }).join(', ') + '. Suma i zmiany mogą być zaniżone.');
    }
    return out.map(function (t) { return el('div', { class: 'banner', role: 'status' }, '⚠️ ' + t); });
  }

  /* ---------- hero ---------- */
  function hero() {
    var list = latest(), total = sum(list), date = all[all.length - 1].date, age = U.days(date, U.today());
    var ago = age === 0 ? 'dzisiaj' : age === 1 ? 'wczoraj' : age > 0 ? U.plDays(age) + ' temu' : 'data z przyszłości';
    var pr = U.profit(list);

    var coverage = 'Tylko pozycje ze znanym zyskiem: ' + pct(total > 0 ? pr.value / total : 0) + ' wartości portfela.';
    var facts = [el('div', { class: 'fact', title: pr.count ? coverage : null },
      el('span', { class: 'fact-label' }, 'Zysk / strata od zakupu'),
      pr.count ? el('b', { class: 'fact-value ' + tone(pr.profit) }, zlS(pr.profit)) : el('b', { class: 'fact-value' }, 'brak danych'),
      pr.count
        ? [pr.rate !== null && el('span', { class: 'fact-sub strong' }, U.rateWords(pr.rate) + ' (łącznie od zakupu, nie rocznie)'), el('span', { class: 'fact-sub' }, coverage)]
        : el('span', { class: 'fact-sub' }, 'żadna pozycja nie ma znanego zysku'))];
    function change(label, ref) {
      var base = sum(ref.positions), d = total - base;
      facts.push(el('div', { class: 'fact' }, el('span', { class: 'fact-label' }, label), el('b', { class: 'fact-value ' + tone(d) }, zlS(d)),
        el('span', { class: 'fact-sub' }, (base > 0 ? pctS(d / base) + ' · ' : '') + 'względem ' + U.shortDate(ref.date))));
    }
    if (hasHistory()) {
      var prev = snaps[snaps.length - 2];
      change('Od poprzedniego odczytu', prev);
      var old = snaps.filter(function (s) { return U.days(s.date, date) >= 30; }).pop();
      if (old) change('Od ' + U.plDays(U.days(old.date, date)), old);
      if (snaps[0] !== prev && snaps[0] !== old) change('Od początku historii', snaps[0]);
    } else {
      var accounts = new Set(list.map(function (p) { return p.account; })).size, sources = new Set(list.map(function (p) { return p.source; })).size;
      facts.push(el('div', { class: 'fact' }, el('span', { class: 'fact-label' }, 'Zakres'), el('b', { class: 'fact-value' }, U.plPos(list.length)),
        el('span', { class: 'fact-sub' }, 'konta: ' + accounts + ' · źródła: ' + sources)));
      var biggest = list.slice().sort(byValue)[0];
      if (biggest) facts.push(el('div', { class: 'fact' }, el('span', { class: 'fact-label' }, 'Największa pozycja'),
        el('b', { class: 'fact-value' }, pct(total > 0 ? biggest.value / total : 0)), el('span', { class: 'fact-sub' }, biggest.name)));
    }

    var cats = F.CATEGORIES.map(function (c) { return { k: c, v: sum(list.filter(function (p) { return p.category === c; })) }; }).filter(function (c) { return c.v > 0; });
    return el('header', { class: 'hero', id: 'przeglad' },
      el('div', { class: 'hero-top' },
        el('div', null,
          el('h1', null, state.cash ? 'Portfel finansowy' : 'Inwestycje bez oszczędności i gotówki'),
          el('p', { class: 'hero-value' }, zl(total)),
          el('p', { class: 'hero-date' }, 'Stan na ' + U.date(date) + ' (' + ago + ')', demo && el('span', { class: 'badge' }, 'dane przykładowe'))),
        el('div', { class: 'facts' }, facts)),
      el('div', { class: 'compo', 'aria-hidden': true }, cats.map(function (c) { return el('i', { style: 'flex:' + c.v + ';background:var(--c-' + c.k + ')' }); })),
      el('ul', { class: 'compo-legend' }, cats.map(function (c) {
        return el('li', null, U.swatch('var(--c-' + c.k + ')'), U.CAT[c.k], el('b', null, zl(c.v)), el('span', null, pct(c.v / total)));
      })),
      el('p', { class: 'hero-note' }, hasHistory()
        ? 'Zmiany wartości obejmują także wpłaty, wypłaty i zakupy — to nie jest stopa zwrotu.'
        : 'To pierwszy odczyt. Zmiany i trendy pojawią się po kolejnym.'),
      props.length > 0 && E.wealth(props, sum(all[all.length - 1].positions)));
  }

  /* ---------- kafle ---------- */
  var ICONS = {
    drop: 'M12 3c3.5 4 6 7.2 6 10.5a6 6 0 0 1-12 0C6 10.2 8.5 7 12 3z',
    grow: 'M4 17l5-5 4 3 7-8M15 7h5v5',
    sun: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19',
    pie: 'M11 4a8 8 0 1 0 9 9h-9zM15 3a7 7 0 0 1 6 6h-6z'
  };
  function icon(name, color) {
    return el('span', { class: 'icon', style: '--tint:' + color, 'aria-hidden': true },
      el('svg', { viewBox: '0 0 24 24' }, el('path', { d: ICONS[name], fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));
  }
  function tile(ic, color, label, value, context, extra) {
    return el('div', { class: 'card kpi' }, el('div', { class: 'kpi-head' }, icon(ic, color), el('h3', null, label)),
      el('b', { class: 'kpi-value' }, value), extra, el('p', { class: 'kpi-sub' }, context));
  }
  function tiles() {
    var every = all[all.length - 1].positions, whole = sum(every), shown = latest(), shownSum = sum(shown);
    var cash = every.filter(isCash), inv = every.filter(function (p) { return !isCash(p); });
    var ret = every.filter(function (p) { return RETIRE.indexOf(p.wrapper) >= 0; });
    var eq = shown.filter(function (p) { return p.assetClass === 'akcje'; });
    var untagged = sum(shown.filter(function (p) { return !p.assetClass; }));
    var wraps = RETIRE.map(function (w) { return [w, sum(ret.filter(function (p) { return p.wrapper === w; }))]; }).filter(function (w) { return w[1] > 0; });
    var share = function (v, t) { return pct(t > 0 ? v / t : 0); };
    return el('div', { class: 'kpis' },
      tile('drop', 'var(--s1)', 'Płynne pieniądze', zl(sum(cash)), share(sum(cash), whole) + ' portfela · oszczędności i gotówka' + (state.cash ? '' : ' · poza sumą u góry'), meter([[sum(cash), 'var(--s1)']], whole)),
      tile('grow', 'var(--s3)', 'Zainwestowane', zl(sum(inv)), share(sum(inv), whole) + ' portfela · ' + U.plPos(inv.length), meter([[sum(inv), 'var(--s3)']], whole)),
      tile('sun', 'var(--s2)', 'Opakowania emerytalne', zl(sum(ret)),
        wraps.length ? wraps.map(function (w) { return w[0] + ' ' + U.compact(w[1]); }).join(' · ') : 'brak pozycji w IKE, IKZE, PPK i OFE',
        meter(wraps.map(function (w) { return [w[1], dimColor('wrapper', w[0])]; }), whole)),
      tile('pie', 'var(--s7)', 'Udział akcji', share(sum(eq), shownSum), zl(sum(eq)) + ' w akcjach' + (state.cash ? '' : ', bez gotówki') + (untagged > 0 ? ' · ' + share(untagged, shownSum) + ' bez klasy' : ''), meter([[sum(eq), 'var(--s7)']], shownSum)));
  }

  /* ---------- struktura ---------- */
  function structure() {
    var c = U.card({ id: 'struktura', cls: 'span8', title: 'Struktura portfela', sub: 'Kliknij wycinek, żeby zobaczyć, co się w nim kryje.' });
    var body = el('div');
    add(c, body);
    function paint() {
      var dim = state.dim, d = DIMS[dim], list = latest(), total = sum(list);
      var groups = groupBy(list, d.key), order = Object.keys(d.labels);
      var prev = hasHistory() ? groupBy(snaps[snaps.length - 2].positions, d.key) : null;
      var slices = Array.from(groups).map(function (g) {
        return { key: g[0], label: dimLabel(dim, g[0]), value: sum(g[1]), color: dimColor(dim, g[0]), count: g[1].length, items: g[1] };
      }).sort(function (a, b) {
        var i = order.indexOf(a.key), j = order.indexOf(b.key);
        return (i < 0 ? 99 : i) - (j < 0 ? 99 : j);
      });
      if (!groups.has(state.slice)) state.slice = null;
      function pick(k) { state.slice = state.slice === k ? null : k; repaint(); }
      var sel = slices.filter(function (s) { return s.key === state.slice; })[0];
      var legend = el('ul', { class: 'legend-list' }, slices.slice().sort(byValue).map(function (s) {
        var delta = prev ? s.value - sum(prev.get(s.key) || []) : null;
        return el('li', null, el('button', { type: 'button', 'aria-pressed': String(s.key === state.slice), 'data-key': 'leg' + s.key, onclick: function () { pick(s.key); } },
          U.swatch(s.color), el('span', { class: 'leg-name' }, s.label), el('b', null, total > 0 ? pct(s.value / total) : '—'),
          el('span', { class: 'leg-sub' }, zl(s.value), delta !== null && el('em', { class: tone(delta) }, ' ' + zlS(delta)))));
      }));
      body.replaceChildren();
      add(body, [
        U.seg('Podział według', Object.keys(DIMS).map(function (k) { return [k, DIMS[k].title]; }), dim, function (k) { state.dim = k; state.slice = null; repaint(); }),
        el('div', { class: 'donut-wrap' }, C.donut(slices, state.slice, pick), legend),
        sel && el('div', { class: 'drill' },
          el('div', { class: 'drill-head' }, el('h3', null, sel.label + ' · ' + U.plPos(sel.count)),
            el('button', { type: 'button', class: 'btn', 'data-key': 'drill', onclick: function () {
              state.fSlice = { dim: dim, key: sel.key }; state.q = state.fCategory = state.fSource = state.fWrapper = ''; render(); goTo('pozycje');
            } }, 'Pokaż w tabeli')),
          el('ul', { class: 'mini' }, sel.items.slice().sort(byValue).slice(0, 6).map(function (p) {
            return el('li', null, el('span', null, p.name, el('small', null, p.account)), el('b', null, zl(p.value)));
          })))
      ]);
    }
    function repaint() {
      var key = document.activeElement && document.activeElement.getAttribute('data-key');
      paint();
      var n = key && body.querySelector('[data-key="' + key + '"]');
      if (n) n.focus({ preventScroll: true });
    }
    paint();
    return c;
  }

  function concentration() {
    var list = latest(), total = sum(list);
    var same = new Map();
    list.forEach(function (p) {
      var e = same.get(p.name) || { name: p.name, value: 0, accounts: [] };
      e.value += p.value;
      if (e.accounts.indexOf(p.account) < 0) e.accounts.push(p.account);
      same.set(p.name, e);
    });
    var top = Array.from(same.values()).sort(byValue).slice(0, 5), topSum = sum(top);
    var c = U.card({ cls: 'span4', title: 'Koncentracja', sub: total > 0 ? (top.length === 1 ? 'Największa pozycja to ' : 'Największe pozycje (' + top.length + ') to ') + pct(topSum / total) + ' portfela' : null });
    add(c, el('ol', { class: 'rank' }, top.map(function (e, i) {
      return el('li', null, el('span', { class: 'rank-n' }, String(i + 1)), el('div', null,
        el('div', { class: 'rank-top' }, el('span', null, e.name), el('b', null, pct(total > 0 ? e.value / total : 0))),
        meter([[e.value, 'var(--accent)']], top[0].value),
        el('small', null, zl(e.value) + ' · ' + e.accounts.join(', '))));
    })));
    var themes = Array.from(groupBy(list.filter(function (p) { return p.theme; }), function (p) { return p.theme; }));
    if (themes.length) add(c, el('div', { class: 'themes' }, el('h3', null, 'Tematy'), themes.map(function (t) {
      return el('span', { class: 'chip' }, t[0], el('b', null, pct(total > 0 ? sum(t[1]) / total : 0)));
    })));
    return c;
  }

  /* ---------- czas ---------- */
  function history() {
    if (!hasHistory()) {
      return el('div', { class: 'slim span12' }, el('span', { class: 'slim-dot', 'aria-hidden': true }),
        el('p', null, el('b', null, 'Historia zaczyna się od tego odczytu. '), 'Po kolejnym pojawią się tu wykres wartości w czasie i największe zmiany.'));
    }
    var cats = F.CATEGORIES.filter(function (k) { return snaps.some(function (s) { return s.positions.some(function (p) { return p.category === k; }); }); });
    var c = U.card({ id: 'historia', cls: 'span12', title: 'Wartość w czasie', extra: U.seg('Widok wykresu', [['total', 'Łącznie'], ['split', 'Kategorie osobno']], state.chart, function (v) { state.chart = v; render(); }) });
    var dates = snaps.map(function (s) { return s.date; });
    var series = cats.map(function (k) {
      return { label: U.CAT[k], color: 'var(--c-' + k + ')', values: snaps.map(function (s) { return sum(s.positions.filter(function (p) { return p.category === k; })); }) };
    });
    function chart(label, list, H, compact) {
      var host = el('div', { class: 'chart', tabindex: 0, role: 'group', 'aria-label': label + '. Strzałki w lewo i w prawo zmieniają datę.', style: 'min-height:' + H + 'px' });
      return responsive(host, function () { C.area(host, dates, list, H, compact); });
    }
    if (state.chart === 'total') {
      add(c, el('div', { class: 'legend' }, series.map(function (s) { return el('span', null, U.swatch(s.color), s.label); })));
      add(c, chart('Wartość portfela w czasie według kategorii', series, 280, false));
    } else {
      add(c, el('div', { class: 'multiples' }, series.map(function (s) {
        return el('div', null, el('div', { class: 'multiple-head' }, el('span', null, U.swatch(s.color), s.label), el('b', null, zl(s.values[s.values.length - 1]))), chart(s.label + ' w czasie', [s], 110, true));
      })));
      add(c, el('p', { class: 'note' }, 'Każdy mały wykres ma własną skalę (od zera).'));
    }
    var table = el('table', null,
      el('thead', null, el('tr', null, el('th', null, 'Data'), series.map(function (s) { return el('th', null, s.label); }), el('th', null, 'Razem'))),
      el('tbody', null, snaps.map(function (s, i) {
        return el('tr', null, el('td', null, U.date(s.date, { day: '2-digit', month: '2-digit', year: 'numeric' })),
          series.map(function (x) { return el('td', { class: 'num' }, zl(x.values[i])); }), el('td', { class: 'num' }, zl(sum(s.positions))));
      }).reverse()));
    add(c, U.disclosure(state.open, 'history', 'Pokaż dane w tabeli', el('div', { class: 'scroll' }, table)));
    return c;
  }

  /* ---------- mapa pozycji ---------- */
  function map() {
    var c = U.card({ id: 'mapa', cls: 'span12', title: 'Mapa portfela', sub: 'Wielkość pola to wartość, kolor to zysk lub strata w stosunku do wpłaconej kwoty. Kliknięcie otwiera pozycję w tabeli.' });
    var host = el('div', { class: 'treemap' });
    add(c, responsive(host, function () {
      C.treemap(host, latest(), function (p) { state.q = p.name; state.fSlice = null; state.fCategory = state.fSource = state.fWrapper = ''; render(); goTo('pozycje'); });
    }));
    add(c, el('ul', { class: 'map-legend' }, [['loss2', 'strata 10% i więcej'], ['loss1', 'strata 1–10%'], ['flat', 'około zera (±1%)'], ['gain1', 'zysk 1–10%'], ['gain2', 'zysk 10% i więcej'], ['unknown', 'zysk nieznany']].map(function (k) {
      return el('li', null, el('i', { class: 'key-box ' + k[0], 'aria-hidden': true }), k[1]);
    })));
    return c;
  }

  /* ---------- zyski i straty ---------- */
  function results() {
    var list = latest(), known = list.filter(function (p) { return typeof p.profit === 'number'; }).sort(function (a, b) { return b.profit - a.profit; });
    var unknown = list.filter(function (p) { return typeof p.profit !== 'number'; });
    var c = U.card({ id: 'wyniki', cls: 'span7', title: 'Zyski i straty', sub: 'Od zakupu, bez sprzedaży. Procent: ile więcej lub mniej, niż wpłacono.' });
    if (!known.length) { add(c, el('p', { class: 'muted' }, 'Żadna pozycja nie ma znanego zysku.')); return c; }
    var max = Math.max.apply(null, known.map(function (p) { return p.profit; }).concat(0));
    var min = Math.min.apply(null, known.map(function (p) { return p.profit; }).concat(0));
    var span = max - min || 1, zero = -min / span * 100;
    var gains = known.filter(function (p) { return p.profit >= 0; }), losses = known.filter(function (p) { return p.profit < 0; });
    var shown = gains.slice(0, 7).concat(losses.slice(-7)), hidden = known.filter(function (p) { return shown.indexOf(p) < 0; });
    function row(p) {
      var w = Math.abs(p.profit) / span * 100, rate = p.value - p.profit > 0 ? p.profit / (p.value - p.profit) : null;
      return el('li', null,
        el('span', { class: 'pl-name' }, p.name, el('small', null, p.account)),
        el('span', { class: 'pl-track', 'aria-hidden': true },
          el('i', { class: p.profit < 0 ? 'neg' : 'pos', style: 'left:' + (p.profit < 0 ? zero - w : zero) + '%;width:' + w + '%' }),
          el('u', { style: 'left:' + zero + '%' })),
        el('span', { class: 'pl-val' }, el('b', { class: tone(p.profit) }, zlS(p.profit)), el('small', null, rate === null ? '' : pctS(rate))));
    }
    add(c, el('ul', { class: 'pl' }, shown.map(row)));
    if (hidden.length) add(c, U.disclosure(state.open, 'pl', 'Pokaż pozostałe (' + hidden.length + ')', el('ul', { class: 'pl' }, hidden.map(row))));
    var total = function (l) { return l.reduce(function (a, p) { return a + p.profit; }, 0); };
    add(c, el('div', { class: 'pl-sum' },
      el('span', null, 'Na plusie', el('b', { class: 'up' }, zlS(total(gains)))),
      el('span', null, 'Na minusie', el('b', { class: losses.length ? 'down' : '' }, zlS(total(losses)))),
      el('span', null, 'Wartość bez danych o zysku', el('b', null, unknown.length ? zl(sum(unknown)) : '—'))));
    return c;
  }

  /* ---------- scenariusz ---------- */
  function stress() {
    var c = U.card({ id: 'scenariusz', cls: 'span5 stress', title: 'Co, jeśli…', sub: 'Przesuń suwaki i zobacz, jak zmieniłaby się wartość.' });
    var list = latest(), total = sum(list);
    var after = el('b', { class: 'stress-total' }), delta = el('p', { class: 'stress-delta', 'aria-live': 'polite' });
    var bars = el('div', { class: 'stress-bars' }), worst = el('ul', { class: 'mini' });
    function calc() {
      var eq = state.stressEq / 100, fx = state.stressFx / 100, fromEq = 0, fromFx = 0;
      var rows = list.map(function (p) {
        var a = p.assetClass === 'akcje' ? p.value * eq : 0;
        var b = p.currency && p.currency !== 'PLN' ? (p.value + a) * fx : 0;
        fromEq += a; fromFx += b;
        return { p: p, d: a + b };
      });
      var d = fromEq + fromFx;
      after.textContent = zl(total + d);
      delta.className = 'stress-delta ' + tone(d);
      delta.textContent = zlS(d) + (total > 0 ? ' (' + pctS(d / total) + ')' : '') + ' wobec ' + zl(total);
      var scale = Math.max(Math.abs(fromEq), Math.abs(fromFx), 1);
      bars.replaceChildren();
      add(bars, [['Z ruchu cen akcji', fromEq], ['Z ruchu walut', fromFx]].map(function (r) {
        return el('div', null, el('div', { class: 'rank-top' }, el('span', null, r[0]), el('b', { class: tone(r[1]) }, zlS(r[1]))),
          meter([[Math.abs(r[1]), r[1] < 0 ? 'var(--down)' : 'var(--up)']], scale));
      }));
      worst.replaceChildren();
      add(worst, rows.filter(function (r) { return Math.abs(r.d) > 0.5; }).sort(function (a, b) { return Math.abs(b.d) - Math.abs(a.d); }).slice(0, 4).map(function (r) {
        return el('li', null, el('span', null, r.p.name, el('small', null, r.p.account)), el('b', { class: tone(r.d) }, zlS(r.d)));
      }));
    }
    function slider(label, key, min, max) {
      var out = el('b', null, pctS(state[key] / 100));
      var input = el('input', { type: 'range', min: min, max: max, step: 1, value: state[key], 'data-key': key, 'aria-label': label, oninput: function (e) {
        state[key] = Number(e.target.value); out.textContent = pctS(state[key] / 100); calc();
      } });
      return el('label', { class: 'slider' }, el('span', { class: 'rank-top' }, el('span', null, label), out), input);
    }
    var eqSlider = slider('Akcje', 'stressEq', -60, 30), fxSlider = slider('Waluty obce wobec złotego', 'stressFx', -25, 25);
    add(c, [
      el('div', { class: 'stress-head' }, after, delta),
      eqSlider,
      el('div', { class: 'presets' }, [-10, -20, -35, -50, 0].map(function (v) {
        return el('button', { type: 'button', class: 'chip', 'data-key': 'preset' + v, onclick: function () {
          state.stressEq = v; if (!v) state.stressFx = 0;
          [[eqSlider, 'stressEq'], [fxSlider, 'stressFx']].forEach(function (s) {
            s[0].querySelector('input').value = state[s[1]]; s[0].querySelector('b').textContent = pctS(state[s[1]] / 100);
          });
          calc();
        } }, v ? 'akcje ' + pctS(v / 100) : 'wyzeruj');
      })),
      fxSlider, bars, el('h3', null, 'Największy wpływ'), worst,
      el('p', { class: 'note' }, 'Proste przeliczenie, nie prognoza: zmiana akcji dotyczy pozycji o klasie „akcje”, zmiana walut pozycji z ekspozycją inną niż PLN. Reszta bez zmian.' +
        (list.some(function (p) { return !p.assetClass; }) ? ' Pozycje bez klasy aktywów nie reagują na suwak akcji.' : ''))
    ]);
    calc();
    return c;
  }

  /* ---------- zmiany ---------- */
  function changes() {
    var prev = snaps[snaps.length - 2];
    var old = new Map((prev ? prev.positions : []).map(function (p) { return [p.id, p]; }));
    var rows = latest().map(function (p) {
      var o = old.get(p.id);
      old.delete(p.id);
      return Object.assign({}, p, {
        isNew: !!prev && !o,
        change: prev ? p.value - (o ? o.value : 0) : null,
        unitsChange: o && typeof o.units === 'number' && typeof p.units === 'number' ? p.units - o.units : 0
      });
    });
    return { rows: rows, gone: Array.from(old.values()), prev: prev };
  }
  function changeNote(r) {
    if (r.isNew) return 'nowa pozycja';
    if (Math.abs(r.unitsChange) > 1e-9) return (r.unitsChange > 0 ? '+' : '−') + U.num(Math.abs(r.unitsChange)) + ' szt.';
    return '';
  }
  function movers(ch) {
    if (!ch.prev) return null;
    var items = ch.rows.concat(ch.gone.map(function (p) { return Object.assign({}, p, { change: -p.value, closed: true }); }));
    function column(title, list) {
      return el('div', null, el('h3', null, title), list.length ? el('ul', { class: 'mini' }, list.map(function (r) {
        var note = r.closed ? 'nie ma już tej pozycji' : changeNote(r);
        return el('li', null, el('span', null, r.name, el('small', null, r.account + (note ? ' · ' + note : ''))), el('b', { class: tone(r.change) }, zlS(r.change)));
      })) : el('p', { class: 'muted' }, 'Brak.'));
    }
    var up = items.filter(function (r) { return r.change > 0.5; }).sort(function (a, b) { return b.change - a.change; }).slice(0, 4);
    var down = items.filter(function (r) { return r.change < -0.5; }).sort(function (a, b) { return a.change - b.change; }).slice(0, 4);
    var c = U.card({ cls: 'span12', title: 'Największe zmiany', sub: 'Od ' + U.date(ch.prev.date) });
    add(c, el('div', { class: 'two' }, column('Wzrosty', up), column('Spadki', down)));
    return c;
  }

  /* ---------- emerytura (ZUS nie wchodzi do wartości portfela) ---------- */
  function pension() {
    var snap = all.filter(function (s) { return s.pension; }).pop();
    if (!snap) return null;
    var p = snap.pension, ok = U.isNum;
    var money = function (v) { return ok(v) ? zl(v) : 'brak danych'; };
    var every = all[all.length - 1].positions;
    var own = RETIRE.map(function (w) { return { label: w, value: sum(every.filter(function (x) { return x.wrapper === w; })), color: dimColor('wrapper', w) }; }).filter(function (x) { return x.value > 0; });
    var zusParts = [{ label: 'Konto', value: p.account, color: 'var(--s1)' }, { label: 'Subkonto', value: p.subaccount, color: 'var(--s3)' }].filter(function (x) { return ok(x.value) && x.value > 0; });
    var ownTotal = sum(own), zusTotal = ok(p.total) ? p.total : sum(zusParts);
    var scaleF = Math.max(p.forecastKeepWorking || 0, p.forecastStopNow || 0, 1), scaleC = Math.max(zusTotal, ownTotal, 1);
    function forecast(label, v, cls) {
      return el('div', { class: 'forecast' }, el('span', null, label),
        el('b', null, money(v), ok(v) && el('small', null, ' / mies.')),
        el('div', { class: 'fbar', 'aria-hidden': true }, el('i', { class: cls, style: 'width:' + (ok(v) ? v / scaleF * 100 : 0) + '%' })));
    }
    function capital(title, total, parts) {
      return el('div', { class: 'capital' }, el('div', { class: 'rank-top' }, el('span', null, title), el('b', null, zl(total))),
        el('div', { class: 'stack', 'aria-hidden': true }, el('div', { style: 'width:' + total / scaleC * 100 + '%' }, parts.map(function (x) { return el('i', { style: 'flex:' + x.value + ';background:' + x.color }); }))),
        el('ul', { class: 'inline-legend' }, parts.map(function (x) { return el('li', null, U.swatch(x.color), x.label, el('b', null, zl(x.value))); })));
    }
    var c = U.card({ id: 'emerytura', cls: 'span12 pension', title: 'Emerytura', sub: 'ZUS nie wchodzi do wartości portfela.' });
    add(c, el('div', { class: 'pension-grid' },
      el('div', null,
        el('h3', null, 'Prognoza ZUS, miesięcznie brutto' + (ok(p.retirementAge) ? ', w wieku ' + p.retirementAge + ' lat' : '')),
        forecast('Jeśli nadal będziesz opłacać składki', p.forecastKeepWorking, 'keep'),
        forecast('Jeśli przestaniesz opłacać je teraz', p.forecastStopNow, 'stop'),
        ok(p.forecastKeepWorking) && ok(p.forecastStopNow) && el('p', { class: 'gap' }, 'Różnica między wariantami: ', el('b', null, zl(p.forecastKeepWorking - p.forecastStopNow)), ' miesięcznie.')),
      el('div', null,
        el('h3', null, 'Kapitał'),
        capital('Zapisany w ZUS', zusTotal, zusParts),
        own.length > 0 && capital('Własne opakowania (w portfelu)', ownTotal, own),
        ok(p.ofe) && el('p', { class: 'note' }, 'Stan OFE wg ZUS: ' + zl(p.ofe) + ' (informacyjnie; OFE jest już w portfelu).'))));
    add(c, el('p', { class: 'note' }, 'Źródło: ' + (p.source || 'ZUS') + (p.asOfYear ? ', stan za ' + p.asOfYear + ' rok' : '') + '. To prognoza ZUS, nie gwarancja; kwoty przed podatkiem i składką zdrowotną. Kapitał z opakowań nie jest częścią tej prognozy.'));
    return c;
  }

  function simulation() {
    var snap = all.filter(function (s) { return s.pension; }).pop();
    return window.PortfelSimView.section({ positions: all[all.length - 1].positions, properties: props, pension: snap && snap.pension, plan: plan, responsive: responsive });
  }

  /* ---------- ryzyka ---------- */
  function risks() {
    if (!notes.length) return null;
    var order = ['wysokie', 'srednie', 'info'];
    var list = notes.map(function (n) { return { level: order.indexOf(n.level) < 0 ? 'info' : n.level, title: n.title, text: n.text }; })
      .sort(function (a, b) { return order.indexOf(a.level) - order.indexOf(b.level); });
    return el('section', { class: 'span12 block', id: 'ryzyka' },
      el('div', { class: 'block-head' }, el('h2', null, 'Ryzyka i do rozważenia'), el('p', { class: 'card-sub' }, 'To obserwacje na podstawie danych, nie porada inwestycyjna.')),
      el('ul', { class: 'risks' }, list.map(function (n) {
        return el('li', { class: 'card risk ' + n.level },
          el('span', { class: 'level' }, el('span', { 'aria-hidden': true }, LEVEL[n.level][0] + ' '), LEVEL[n.level][1]),
          n.title && el('h3', null, n.title), n.text && el('p', null, n.text));
      })));
  }

  /* ---------- obligacje ---------- */
  function maturities() {
    var today = U.today();
    var list = latest().filter(function (p) { return p.maturity; }).sort(function (a, b) { return a.maturity.localeCompare(b.maturity); });
    if (!list.length) return null;
    function when(date) {
      var d = U.days(today, date);
      return d < 0 ? '⚠️ termin minął' : d === 0 ? 'dzisiaj' : d <= 90 ? '⏰ za ' + U.plDays(d) : d < 730 ? 'za ' + Math.round(d / 30.44) + ' mies.' : 'za ' + U.nf({ maximumFractionDigits: 1 }).format(d / 365.25) + ' roku';
    }
    var c = U.card({ id: 'obligacje', cls: 'span12', title: 'Kiedy kończą się obligacje', sub: 'Z datą wykupu: ' + U.plPos(list.length) + ', razem ' + zl(sum(list)) + '.' });
    var byDate = Array.from(groupBy(list, function (p) { return p.maturity; }));
    var t0 = +U.dt(today), t1 = Math.max(+U.dt(list[list.length - 1].maturity), t0 + 365 * 864e5);
    var max = Math.max.apply(null, byDate.map(function (g) { return sum(g[1]); }).concat(1));
    var pos = function (t) { return Math.max(0, Math.min(100, (t - t0) / (t1 - t0) * 100)); };
    var line = el('div', { class: 'timeline' });
    var y0 = U.dt(today).getUTCFullYear() + 1, y1 = new Date(t1).getUTCFullYear(), every = Math.max(1, Math.ceil((y1 - y0 + 1) / (window.innerWidth < 600 ? 4 : 10)));
    for (var y = y0; y <= y1; y += every) {
      var at = pos(Date.UTC(y, 0, 1));
      if (at > 7) add(line, el('span', { class: 'year', style: 'left:' + at + '%' }, String(y)));
    }
    add(line, el('span', { class: 'year now', style: 'left:0%' }, 'dziś'));
    byDate.forEach(function (g) {
      var v = sum(g[1]), size = 12 + 30 * Math.sqrt(Math.max(0, v) / max);
      var b = el('button', { type: 'button', class: 'bond', style: 'left:' + pos(+U.dt(g[0])) + '%;width:' + size + 'px;height:' + size + 'px', 'aria-label': U.date(g[0]) + ': ' + zl(v) });
      U.tipOn(b, function () {
        return [el('b', null, U.date(g[0])), g[1].map(function (p) { return el('div', { class: 'row' }, el('span', null, p.name), el('b', null, zl(p.value))); })];
      });
      add(line, b);
    });
    add(c, el('div', { class: 'timeline-pad' }, line));
    function item(p) {
      return el('li', null, el('span', { class: 'when' }, when(p.maturity)), el('b', null, zl(p.value)), el('span', null, p.name), el('small', null, U.date(p.maturity) + ' · ' + p.account));
    }
    add(c, el('ul', { class: 'bonds' }, list.slice(0, 8).map(item)));
    if (list.length > 8) add(c, U.disclosure(state.open, 'maturities', 'Pokaż pozostałe (' + (list.length - 8) + ')', el('ul', { class: 'bonds' }, list.slice(8).map(item))));
    return c;
  }

  /* ---------- tabela pozycji ---------- */
  function positions(ch) {
    var withChange = !!ch.prev, total = sum(latest());
    var cols = [['name', 'Pozycja'], ['value', 'Wartość'], ['share', 'Udział', 'wide']].concat(withChange ? [['change', 'Zmiana', 'wide']] : [], [['profit', 'Zysk od zakupu']]);
    var c = U.card({ id: 'pozycje', cls: 'span12', title: 'Pozycje', sub: 'Procent pod zyskiem: ile więcej lub mniej, niż wpłacono (łącznie, nie rocznie).' });
    var summary = el('p', { class: 'count', 'aria-live': 'polite' }), box = el('div');
    var biggest = Math.max.apply(null, ch.rows.map(function (x) { return x.value; }).concat(0));

    function matches(r) {
      var q = state.q.trim().toLocaleLowerCase('pl');
      return (!q || (r.name + ' ' + r.account + ' ' + (r.theme || '')).toLocaleLowerCase('pl').indexOf(q) >= 0) &&
        (!state.fCategory || r.category === state.fCategory) && (!state.fSource || r.source === state.fSource) &&
        (!state.fWrapper || r.wrapper === state.fWrapper) && (!state.fSlice || DIMS[state.fSlice.dim].key(r) === state.fSlice.key);
    }
    function compare(a, b) {
      var k = state.sort === 'share' ? 'value' : state.sort;
      if (k === 'name') return state.dir * a.name.localeCompare(b.name, 'pl');
      var x = a[k], y = b[k], nx = typeof x !== 'number', ny = typeof y !== 'number';
      if (nx || ny) return nx - ny; // brak danych zawsze na końcu
      return state.dir * (x - y);
    }
    function sortBy(key, dir) {
      state.dir = dir !== undefined ? dir : state.sort === key ? -state.dir : key === 'name' ? 1 : -1;
      state.sort = key;
      var focus = document.activeElement && document.activeElement.getAttribute('data-key');
      paint();
      var n = focus && c.querySelector('[data-key="' + focus + '"]');
      if (n) n.focus({ preventScroll: true });
    }
    function profitCell(p, rate) { return typeof p === 'number' ? [el('span', { class: 'num ' + tone(p) }, zlS(p)), rate !== null && el('small', null, pctS(rate))] : el('span', { class: 'muted', title: 'Zysk nieznany' }, '—'); }
    function changeCell(v) { return v === null ? '—' : el('span', { class: 'num ' + tone(v) }, zlS(v)); }
    function groupLabel(k) { return state.group === 'account' ? k : dimLabel(state.group, k); }

    function paint() {
      var rows = ch.rows.filter(matches), filtered = rows.length !== ch.rows.length;
      summary.textContent = U.plPos(rows.length) + ' · ' + zl(sum(rows)) + (filtered && total > 0 ? ' (' + pct(sum(rows) / total) + ' portfela)' : '');
      box.replaceChildren();
      if (!rows.length) { add(box, el('p', { class: 'muted empty' }, 'Nic nie pasuje do filtrów.')); return; }
      var head = el('tr', null, cols.map(function (col) {
        var on = state.sort === col[0];
        return el('th', { class: col[2], scope: 'col', 'aria-sort': on ? (state.dir > 0 ? 'ascending' : 'descending') : null },
          el('button', { type: 'button', 'data-key': 'th' + col[0], onclick: function () { sortBy(col[0]); } }, col[1] + (on ? (state.dir > 0 ? ' ↑' : ' ↓') : '')));
      }));
      var keyOf = function (p) { return state.group === 'account' ? p.account : p[state.group]; };
      var body = el('tbody');
      Array.from(groupBy(rows, keyOf)).sort(function (a, b) { return sum(b[1]) - sum(a[1]); }).forEach(function (g) {
        var list = g[1].slice().sort(compare), pr = U.profit(list);
        var gc = withChange && !filtered ? sum(list) - sum(ch.prev.positions.filter(function (p) { return keyOf(p) === g[0]; })) : null;
        add(body, el('tr', { class: 'group' },
          el('td', null, state.group === 'category' && U.swatch('var(--c-' + g[0] + ')'), groupLabel(g[0])),
          el('td', { class: 'num' }, zl(sum(list))),
          el('td', { class: 'num wide' }, total > 0 ? pct(sum(list) / total) : '—'),
          withChange && el('td', { class: 'wide' }, changeCell(gc)),
          el('td', null, profitCell(pr.count ? pr.profit : undefined, pr.rate), pr.count > 0 && pr.count < list.length && el('small', null, 'niepełne dane'))));
        list.forEach(function (r) {
          var meta = [state.group === 'account' ? U.CAT[r.category] : r.account];
          if (typeof r.units === 'number') meta.push(U.num(r.units) + ' szt.');
          if (r.currency && r.currency !== 'PLN' && typeof r.valueOrig === 'number') {
            var cur;
            try { cur = U.nf({ style: 'currency', currency: r.currency }).format(r.valueOrig); } catch (e) { cur = U.num(r.valueOrig) + ' ' + r.currency; }
            meta.push(cur);
          }
          var note = changeNote(r);
          add(body, el('tr', null,
            el('td', { class: 'name' }, r.name, el('small', null, meta.join(' · ') + (note ? ' · ' + note : ''))),
            el('td', { class: 'num' }, zl(r.value), meter([[r.value, 'var(--accent)']], biggest)),
            el('td', { class: 'num wide' }, pct(total > 0 ? r.value / total : 0)),
            withChange && el('td', { class: 'wide' }, changeCell(r.change)),
            el('td', null, profitCell(r.profit, typeof r.profit === 'number' && r.value - r.profit > 0 ? r.profit / (r.value - r.profit) : null))));
        });
      });
      add(box, el('table', { class: 'positions' }, el('thead', null, head), body));
    }

    function select(label, key, options) {
      return el('select', { 'aria-label': label, 'data-key': key, onchange: function (e) { state[key] = e.target.value; paint(); } },
        el('option', { value: '' }, label), options.map(function (o) { return el('option', { value: o[0], selected: state[key] === o[0] }, o[1]); }));
    }
    function present(field, labels) { return Array.from(new Set(ch.rows.map(function (r) { return r[field]; }))).map(function (k) { return [k, labels[k] || k]; }); }
    add(c, el('div', { class: 'filters' },
      el('input', { type: 'search', placeholder: 'Szukaj: nazwa, konto, temat', 'aria-label': 'Szukaj pozycji', 'data-key': 'q', value: state.q, oninput: function (e) { state.q = e.target.value; paint(); } }),
      select('Wszystkie kategorie', 'fCategory', present('category', U.CAT)),
      select('Wszystkie źródła', 'fSource', present('source', U.SRC)),
      select('Wszystkie opakowania', 'fWrapper', present('wrapper', U.WRAP)),
      state.fSlice && el('button', { type: 'button', class: 'chip on', 'data-key': 'unslice', onclick: function () { state.fSlice = null; render(); } },
        DIMS[state.fSlice.dim].title + ': ' + dimLabel(state.fSlice.dim, state.fSlice.key) + ' ✕')));
    add(c, el('div', { class: 'table-tools' },
      U.seg('Grupowanie', [['category', 'Kategoria'], ['source', 'Źródło'], ['account', 'Konto'], ['wrapper', 'Opakowanie']], state.group, function (v) { state.group = v; render(); }),
      el('select', { class: 'mobile-only', 'aria-label': 'Sortowanie', 'data-key': 'sort', onchange: function (e) { var v = e.target.value.split(':'); sortBy(v[0], Number(v[1])); } },
        [['value:-1', 'Największa wartość'], ['value:1', 'Najmniejsza wartość'], ['profit:-1', 'Największy zysk'], ['profit:1', 'Największa strata'], ['name:1', 'Nazwa A–Z']]
          .map(function (o) { return el('option', { value: o[0], selected: o[0] === state.sort + ':' + state.dir }, o[1]); })),
      summary));
    paint();
    add(c, box);
    if (ch.gone.length) add(c, el('p', { class: 'note' }, 'Nieobecne od poprzedniego odczytu: ' + ch.gone.map(function (p) { return p.name + ' (' + zl(p.value) + ')'; }).join(', ') + '.'));
    return c;
  }

  /* ---------- całość ---------- */
  var first = true;
  function render() {
    var active = document.activeElement && document.activeElement.getAttribute('data-key');
    if (observer) observer.disconnect();
    drawn = [];
    U.hideTip();
    var ch = changes(), grid, sections = [['przeglad', 'Przegląd']];
    if (!latest().length) {
      grid = [el('section', { class: 'card span12' }, el('p', null, state.cash ? 'Ostatni odczyt nie zawiera pozycji.' : 'Poza oszczędnościami i gotówką nie ma innych pozycji.')), E.section(props), pension(), simulation(), risks()];
    } else {
      grid = [structure(), concentration(), history(), map(), results(), stress(), movers(ch), E.section(props), pension(), simulation(), risks(), maturities(), positions(ch)];
    }
    var names = { struktura: 'Struktura', historia: 'Historia', mapa: 'Mapa', wyniki: 'Wyniki', scenariusz: 'Scenariusz', nieruchomosci: 'Nieruchomości', emerytura: 'Emerytura', symulacja: 'Symulacja emerytury', ryzyka: 'Ryzyka', obligacje: 'Obligacje', pozycje: 'Pozycje' };
    grid.forEach(function (n) { if (n && names[n.id]) sections.push([n.id, names[n.id]]); });
    var frag = document.createDocumentFragment();
    add(frag, [nav(sections), el('main', { class: first ? 'intro' : '' }, banners(), hero(), latest().length > 0 && tiles(), el('div', { class: 'grid' }, grid),
      el('footer', null, 'Wszystko działa lokalnie — strona niczego nie wysyła.'))]);
    first = false;
    var y = window.scrollY;
    app.style.minHeight = app.offsetHeight + 'px';
    app.replaceChildren(frag);
    drawn.forEach(function (d) { d.width = d.host.clientWidth; d.draw(); if (observer) observer.observe(d.host); });
    app.style.minHeight = '';
    window.scrollTo({ top: y, behavior: 'instant' });
    spy();
    if (active) { var n = app.querySelector('[data-key="' + active + '"]'); if (n) n.focus({ preventScroll: true }); }
  }

  function fail(title, lines) {
    app.replaceChildren(el('main', null, el('section', { class: 'card' },
      el('h2', null, title), el('ul', null, lines.map(function (l) { return el('li', null, l); })))));
  }

  function start() {
    var data = window.PORTFEL_DATA;
    var result = F.validate(data);
    if (result.errors.length) return fail(demo ? 'Nie udało się wczytać danych przykładowych' : 'Nie udało się wczytać Twoich danych', result.errors.slice(0, 20));
    all = normalize(data);
    notes = Array.isArray(data.notes) ? data.notes.filter(function (n) { return n && (n.title || n.text); }) : [];
    props = Array.isArray(data.properties) ? data.properties : [];
    plan = data.plan && typeof data.plan === 'object' ? data.plan : {};
    applyFilter();
    render();
  }

  // Dane przykładowe wolno wczytać tylko wtedy, gdy pliku z prawdziwymi danymi nie ma.
  if (window.__real) {
    if (window.__dataError || !window.PORTFEL_DATA) fail('Nie udało się wczytać Twoich danych', ['Plik ../portfel-dane/data.js istnieje, ale zawiera błąd. Sprawdź go: node tools/check.js ../portfel-dane/data.js']);
    else start();
  } else {
    demo = true;
    var s = document.createElement('script');
    s.src = 'demo/data.js';
    s.onload = start;
    s.onerror = function () { fail('Brak danych', ['Nie znaleziono ani ../portfel-dane/data.js, ani demo/data.js.']); };
    document.body.appendChild(s);
  }
})();
