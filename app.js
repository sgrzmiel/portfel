(function () {
  'use strict';
  window.__appStarted = true;

  var F = window.PortfelFormat;
  var app = document.getElementById('app');
  var STALE_DAYS = 14;
  var CAT = { fundusze: 'Fundusze', akcje: 'Akcje', etf: 'ETF', obligacje: 'Obligacje', oszczednosci: 'Oszczędności', gotowka: 'Gotówka', inne: 'Inne' };
  var SRC = { mbank: 'mBank', xtb: 'XTB', pko: 'Obligacje skarbowe (PKO)', nn: 'Nationale-Nederlanden' };
  var WRAP = { zwykle: 'Zwykłe', IKE: 'IKE', IKZE: 'IKZE', PPK: 'PPK', OFE: 'OFE' };
  var CASHLIKE = ['oszczednosci', 'gotowka'];
  var ASSET = { akcje: 'Akcje', obligacje: 'Obligacje', gotowka: 'Gotówka', inne: 'Inne' };
  var REGION = { swiat: 'Świat', usa: 'USA', europa: 'Europa', em: 'Rynki wschodzące', polska: 'Polska', mieszane: 'Mieszane' };
  var LEVEL = { wysokie: ['▲', 'Wysokie'], srednie: ['●', 'Średnie'], info: ['ℹ︎', 'Informacja'] };

  /* ---------- formatowanie ---------- */
  function nf(opts) { return new Intl.NumberFormat('pl-PL', Object.assign({ useGrouping: 'always' }, opts)); }
  var fZl = nf({ style: 'currency', currency: 'PLN', maximumFractionDigits: 0, minimumFractionDigits: 0 });
  var fZlSign = nf({ style: 'currency', currency: 'PLN', maximumFractionDigits: 0, minimumFractionDigits: 0, signDisplay: 'exceptZero' });
  var fPct = nf({ style: 'percent', maximumFractionDigits: 1 });
  var fPctSign = nf({ style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });
  var fNum = nf({ maximumFractionDigits: 4 });
  var fCompact = new Intl.NumberFormat('pl-PL', { notation: 'compact', maximumFractionDigits: 1 });
  function zl(v) { return fZl.format(v); }
  function zlS(v) { return fZlSign.format(v); }
  function dt(s) { return new Date(s + 'T00:00:00Z'); }
  function fmtDate(s, opts) { return new Intl.DateTimeFormat('pl-PL', Object.assign({ timeZone: 'UTC' }, opts || { day: 'numeric', month: 'long', year: 'numeric' })).format(dt(s)); }
  function shortDate(s) { return fmtDate(s, { day: 'numeric', month: 'short' }); }
  function todayISO() { var d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10); }
  function days(a, b) { return Math.round((dt(b) - dt(a)) / 864e5); }
  function plDays(n) { return n + (Math.abs(n) === 1 ? ' dzień' : ' dni'); }
  function tone(v) { return v > 0.5 ? 'up' : v < -0.5 ? 'down' : 'muted'; }

  /* ---------- DOM (nazwy z danych trafiają wyłącznie do węzłów tekstowych) ---------- */
  function el(tag, attrs) {
    var svg = /^(svg|path|line|circle|text|g|rect)$/.test(tag);
    var n = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    for (var k in attrs || {}) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) continue;
      if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (var i = 2; i < arguments.length; i++) add(n, arguments[i]);
    return n;
  }
  function add(n, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(n, x); });
    else n.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  function dot(cat) { return el('span', { class: 'dot', style: 'background:var(--c-' + cat + ')', 'aria-hidden': true }); }
  function card(title, extra) {
    var c = el('section', { class: 'card' });
    if (title) add(c, el('div', { class: 'card-head' }, el('h2', null, title), extra));
    return c;
  }
  function seg(label, options, current, onPick) {
    return el('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(o[0] === current), 'data-key': label + o[0], onclick: function () { onPick(o[0]); } }, o[1]);
    }));
  }

  /* ---------- stan ---------- */
  var state = { cash: true, chart: 'total', group: 'category', sort: 'value', dir: -1, open: {} };
  try { state.cash = localStorage.getItem('portfel.cash') !== '0'; } catch (e) { /* file:// bez pamięci */ }

  /* ---------- dane ---------- */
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
  var all, snaps, notes = [];
  function applyFilter() {
    snaps = all.map(function (s) {
      return { date: s.date, positions: s.positions.filter(function (p) { return state.cash || CASHLIKE.indexOf(p.category) < 0; }) };
    });
  }
  function sum(list) { return list.reduce(function (a, p) { return a + p.value; }, 0); }
  function by(list, key) {
    var m = new Map();
    list.forEach(function (p) { if (!m.has(p[key])) m.set(p[key], []); m.get(p[key]).push(p); });
    return m;
  }
  function labelFor(key, v) {
    if (key === 'category') return CAT[v];
    if (key === 'source') return SRC[v] || v;
    if (key === 'wrapper') return WRAP[v];
    return v;
  }

  /* ---------- sekcje ---------- */
  function header(demo) {
    var lastDate = all[all.length - 1].date, age = days(lastDate, todayISO());
    var toggle = el('label', { class: 'switch' },
      el('input', { type: 'checkbox', role: 'switch', checked: state.cash, 'data-key': 'cash', onchange: function (e) {
        state.cash = e.target.checked;
        try { localStorage.setItem('portfel.cash', state.cash ? '1' : '0'); } catch (x) { /* bez pamięci */ }
        applyFilter(); render();
      } }), 'Wliczaj oszczędności i gotówkę');
    var ago = age === 0 ? 'dzisiaj' : age === 1 ? 'wczoraj' : age > 0 ? plDays(age) + ' temu' : 'data z przyszłości';
    return [
      el('header', null,
        el('div', null,
          el('h1', null, 'Portfel', demo && el('span', { class: 'badge' }, 'dane przykładowe')),
          el('p', { class: 'muted' }, 'Ostatni odczyt: ' + fmtDate(lastDate) + ' (' + ago + ')')),
        toggle),
      age > STALE_DAYS && el('div', { class: 'banner', role: 'status' },
        '⚠️ Dane mają ' + plDays(age) + '. Odśwież je przez sesję Chrome, żeby zobaczyć aktualne wartości.'),
      missingSources()
    ];
  }

  function missingSources() {
    if (all.length < 2) return null;
    var now = new Set(all[all.length - 1].positions.map(function (p) { return p.source; }));
    var gone = Array.from(new Set(all[all.length - 2].positions.map(function (p) { return p.source; }))).filter(function (s) { return !now.has(s); });
    return gone.length ? el('div', { class: 'banner', role: 'status' },
      '⚠️ W ostatnim odczycie brakuje źródła: ' + gone.map(function (s) { return SRC[s] || s; }).join(', ') + '. Suma i zmiany mogą być zaniżone.') : null;
  }

  function stat(label, value, sub, cls) {
    return el('div', { class: 'stat' },
      el('div', { class: 'label' }, label),
      el('div', { class: 'value ' + (cls || '') }, value),
      sub && el('div', { class: 'small muted' }, sub));
  }

  function hero() {
    var last = snaps[snaps.length - 1], total = sum(last.positions), stats = [];
    function change(label, ref) {
      var base = sum(ref.positions), d = total - base;
      stats.push(stat(label, zlS(d), (base > 0 ? fPctSign.format(d / base) + ' · ' : '') + 'względem ' + shortDate(ref.date), tone(d)));
    }
    if (snaps.length > 1) {
      var prev = snaps[snaps.length - 2];
      change('Od poprzedniego odczytu', prev);
      var old = snaps.filter(function (s) { return days(s.date, last.date) >= 30; }).pop();
      if (old) change('Od ' + plDays(days(old.date, last.date)), old);
      if (snaps[0] !== prev && snaps[0] !== old) change('Od początku historii', snaps[0]);
    }
    var known = last.positions.filter(function (p) { return typeof p.profit === 'number'; });
    if (known.length) {
      var profit = known.reduce(function (a, p) { return a + p.profit; }, 0), val = sum(known), cost = val - profit;
      stats.push(stat('Znany zysk / strata', zlS(profit),
        (cost > 0 ? fPctSign.format(profit / cost) + ' do kosztu · ' : '') + 'dane dla ' + fPct.format(total > 0 ? val / total : 0) + ' wartości', tone(profit)));
    } else stats.push(stat('Zysk / strata', 'brak danych', 'żadna pozycja nie ma znanego zysku'));
    var c = card();
    add(c, [
      el('p', { class: 'muted' }, state.cash ? 'Wartość portfela' : 'Wartość inwestycji (bez oszczędności i gotówki)'),
      el('p', { class: 'hero-value' }, zl(total)),
      el('div', { class: 'stats' }, stats),
      el('p', { class: 'note' }, snaps.length > 1
        ? 'Zmiany wartości obejmują także wpłaty, wypłaty i zakupy — to nie jest stopa zwrotu.'
        : 'To pierwszy odczyt. Zmiany i trendy pojawią się po kolejnym.')
    ]);
    return c;
  }

  /* ---------- wykres ---------- */
  function niceStep(max, n) {
    var raw = max / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }

  // series: [{cat, label, values[]}] rysowane warstwowo od dołu
  function drawChart(host, series, height, compact) {
    var W = host.clientWidth;
    if (!W) return;
    var L = compact ? 4 : 48, R = 6, T = 8, B = 22, H = height;
    var t = snaps.map(function (s) { return +dt(s.date); }), t0 = t[0], t1 = t[t.length - 1];
    var totals = t.map(function (_, i) { return series.reduce(function (a, s) { return a + s.values[i]; }, 0); });
    var max = Math.max.apply(null, totals.concat(1)), step = niceStep(max, 4), top = Math.ceil(max / step) * step;
    function x(v) { return L + (v - t0) / (t1 - t0) * (W - L - R); }
    function y(v) { return T + (1 - v / top) * (H - T - B); }
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, height: H, 'aria-hidden': true });
    var ticks = compact ? [0, top] : [];
    if (!compact) for (var v = 0; v <= top + step / 2; v += step) ticks.push(v);
    ticks.forEach(function (v) {
      add(svg, el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: 'var(--grid)', 'stroke-width': 1 }));
      if (!compact) add(svg, el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, fCompact.format(v)));
    });
    var base = t.map(function () { return 0; });
    series.forEach(function (s) {
      var up = base.map(function (b, i) { return b + s.values[i]; });
      var line = up.map(function (v, i) { return x(t[i]) + ',' + y(v); });
      var back = base.map(function (v, i) { return x(t[i]) + ',' + y(v); }).reverse();
      var color = 'var(--c-' + s.cat + ')';
      add(svg, el('path', { d: 'M' + line.concat(back).join('L') + 'Z', fill: color, 'fill-opacity': compact ? 0.12 : 0.85, stroke: compact ? 'none' : 'var(--card)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
      if (compact) add(svg, el('path', { d: 'M' + line.join('L'), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      base = up;
    });
    var nLab = compact ? 2 : Math.max(2, Math.min(6, Math.floor(W / 110)));
    for (var k = 0; k < nLab; k++) {
      var tv = t0 + (t1 - t0) * k / (nLab - 1);
      add(svg, el('text', { x: x(tv), y: H - 4, 'text-anchor': k === 0 ? 'start' : k === nLab - 1 ? 'end' : 'middle' }, shortDate(new Date(tv).toISOString().slice(0, 10))));
    }
    var cross = el('line', { y1: T, y2: H - B, stroke: 'var(--ink2)', 'stroke-width': 1, visibility: 'hidden' });
    var mark = el('circle', { r: 4, fill: 'var(--ink)', stroke: 'var(--card)', 'stroke-width': 2, visibility: 'hidden' });
    add(svg, [cross, mark]);
    var tip = el('div', { class: 'tooltip', hidden: true });
    var live = el('div', { 'aria-live': 'polite', style: 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)' });
    host.replaceChildren(svg, tip, live);

    var idx = t.length - 1;
    function show(i, announce) {
      idx = Math.max(0, Math.min(t.length - 1, i));
      var px = x(t[idx]);
      cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
      mark.setAttribute('cx', px); mark.setAttribute('cy', y(totals[idx])); mark.setAttribute('visibility', 'visible');
      tip.replaceChildren(el('div', { class: 'muted' }, fmtDate(snaps[idx].date)));
      series.slice().reverse().forEach(function (s) {
        add(tip, el('div', { class: 'row' },
          el('span', null, el('i', { class: 'key', style: 'background:var(--c-' + s.cat + ')' }), s.label),
          el('b', { class: 'num' }, zl(s.values[idx]))));
      });
      if (series.length > 1) add(tip, el('div', { class: 'row total' }, el('span', null, 'Razem'), el('span', { class: 'num' }, zl(totals[idx]))));
      tip.hidden = false;
      var w = tip.offsetWidth;
      var left = px + 14 + w <= W ? px + 14 : px - 14 - w;
      tip.style.left = Math.max(0, Math.min(W - w, left)) + 'px';
      if (announce) live.textContent = tip.innerText;
    }
    function hide() { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); mark.setAttribute('visibility', 'hidden'); }
    function move(e) {
      var px = e.clientX - host.getBoundingClientRect().left, best = 0;
      t.forEach(function (v, i) { if (Math.abs(x(v) - px) < Math.abs(x(t[best]) - px)) best = i; });
      show(best);
    }
    host.onpointermove = move; host.onpointerdown = move;
    host.onpointerleave = function (e) { if (e.pointerType === 'mouse') hide(); };
    host.onfocus = function () { show(idx, true); };
    host.onblur = hide;
    host.onkeydown = function (e) {
      if (e.key === 'ArrowLeft') { show(idx - 1, true); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { show(idx + 1, true); e.preventDefault(); }
      else if (e.key === 'Escape') hide();
    };
  }

  var charts = [];
  var observer = 'ResizeObserver' in window ? new ResizeObserver(function (entries) {
    entries.forEach(function (en) {
      var c = charts.find(function (c) { return c.host === en.target; });
      if (c && c.width !== en.target.clientWidth) { c.width = en.target.clientWidth; c.draw(); }
    });
  }) : null;

  function chartHost(label, series, height, compact) {
    var host = el('div', { class: 'chart', tabindex: 0, role: 'group', 'aria-label': label + '. Strzałki w lewo i w prawo zmieniają datę.', style: 'min-height:' + height + 'px' });
    charts.push({ host: host, width: 0, draw: function () { drawChart(host, series, height, compact); } });
    return host;
  }

  function trend() {
    var cats = F.CATEGORIES.filter(function (c) { return snaps.some(function (s) { return s.positions.some(function (p) { return p.category === c; }); }); });
    var c = card('Wartość w czasie', snaps.length > 1 && seg('Widok wykresu', [['total', 'Łącznie'], ['split', 'Kategorie osobno']], state.chart, function (v) { state.chart = v; render(); }));
    if (snaps.length < 2 || !cats.length) {
      add(c, el('p', { class: 'muted' }, 'Wykres pojawi się, gdy będą co najmniej dwa odczyty.'));
      return c;
    }
    var series = cats.map(function (cat) {
      return { cat: cat, label: CAT[cat], values: snaps.map(function (s) { return sum(s.positions.filter(function (p) { return p.category === cat; })); }) };
    });
    if (state.chart === 'total') {
      add(c, el('div', { class: 'legend' }, series.map(function (s) { return el('span', null, dot(s.cat), s.label); })));
      add(c, chartHost('Wartość portfela w czasie według kategorii', series, 280, false));
    } else {
      add(c, el('div', { class: 'multiples' }, series.map(function (s) {
        return el('div', null,
          el('div', { class: 'multiple-head' }, el('span', null, dot(s.cat), s.label), el('b', { class: 'num' }, zl(s.values[s.values.length - 1]))),
          chartHost(s.label + ' w czasie', [s], 110, true));
      })));
      add(c, el('p', { class: 'note' }, 'Każdy mały wykres ma własną skalę (od zera).'));
    }
    var table = el('table', null,
      el('thead', null, el('tr', null, el('th', null, 'Data'), series.map(function (s) { return el('th', null, s.label); }), el('th', null, 'Razem'))),
      el('tbody', null, snaps.map(function (s, i) {
        return el('tr', null, el('td', { class: 'num' }, fmtDate(s.date, { day: '2-digit', month: '2-digit', year: 'numeric' })),
          series.map(function (x) { return el('td', { class: 'num' }, zl(x.values[i])); }),
          el('td', { class: 'num' }, zl(sum(s.positions))));
      }).reverse()));
    add(c, disclosure('history', 'Pokaż dane w tabeli', el('div', { class: 'scroll' }, table)));
    return c;
  }

  function disclosure(key, label, content) {
    return el('details', { open: state.open[key], ontoggle: function (e) { state.open[key] = e.target.open; } },
      el('summary', { 'data-key': key }, label), content);
  }

  function breakdown(title, key, order) {
    var last = snaps[snaps.length - 1], prev = snaps[snaps.length - 2], total = sum(last.positions);
    var now = by(last.positions, key), before = prev ? by(prev.positions, key) : new Map();
    var keys = Array.from(new Set(Array.from(now.keys()).concat(Array.from(before.keys()))));
    keys.sort(order ? function (a, b) { return order.indexOf(a) - order.indexOf(b); } : function (a, b) { return sum(now.get(b) || []) - sum(now.get(a) || []); });
    var c = card();
    add(c, el('h3', null, title));
    keys.forEach(function (k) {
      var v = sum(now.get(k) || []), d = v - sum(before.get(k) || []), share = total > 0 ? v / total : 0;
      add(c, el('div', { class: 'bar-row' },
        el('div', { class: 'bar-top' }, el('span', { class: 'bar-name' }, key === 'category' && dot(k), labelFor(key, k)), el('b', { class: 'num' }, zl(v))),
        el('div', { class: 'track', 'aria-hidden': true }, el('i', { style: 'width:' + Math.max(0, Math.min(100, share * 100)) + '%' + (key === 'category' ? ';background:var(--c-' + k + ')' : '') })),
        el('div', { class: 'bar-sub' }, el('span', null, fPct.format(share)), prev && el('span', { class: 'num ' + tone(d) }, zlS(d)))));
    });
    return c;
  }

  /* ---------- podział aktywów ---------- */
  function shareList(title, entries, total) {
    var box = el('div', null, el('h3', null, title));
    entries.forEach(function (e) {
      var share = total > 0 ? e.value / total : 0;
      add(box, el('div', { class: 'bar-row' },
        el('div', { class: 'bar-top' }, el('span', { class: 'bar-name' }, e.label), el('b', { class: 'num' }, fPct.format(share))),
        el('div', { class: 'track', 'aria-hidden': true }, el('i', { style: 'width:' + Math.max(0, Math.min(100, share * 100)) + '%' })),
        el('div', { class: 'bar-sub' }, el('span', { class: 'num' }, zl(e.value)), e.note && el('span', null, e.note))));
    });
    return box;
  }
  // sumy wg klucza, malejąco; pozycje bez wartości klucza trafiają na koniec jako "rest"
  function totalsBy(list, keyOf, labels, rest) {
    var m = new Map();
    list.forEach(function (p) { var k = keyOf(p) || ''; m.set(k, (m.get(k) || 0) + p.value); });
    return Array.from(m).sort(function (a, b) { return (!a[0]) - (!b[0]) || b[1] - a[1]; }).map(function (e) {
      var k = e[0];
      return { label: !k ? rest : labels && Object.prototype.hasOwnProperty.call(labels, k) ? labels[k] : k, value: e[1] };
    });
  }
  function allocation() {
    var list = snaps[snaps.length - 1].positions, total = sum(list);
    if (!list.length) return null;
    var same = new Map();
    list.forEach(function (p) {
      var e = same.get(p.name) || { label: p.name, value: 0, accounts: [] };
      e.value += p.value;
      if (e.accounts.indexOf(p.account) < 0) e.accounts.push(p.account);
      same.set(p.name, e);
    });
    var top = Array.from(same.values()).sort(function (a, b) { return b.value - a.value; }).slice(0, 5);
    top.forEach(function (e) { e.note = e.accounts.join(', '); });
    var topSum = top.reduce(function (a, e) { return a + e.value; }, 0);
    var themes = totalsBy(list, function (p) { return p.theme; }, null, 'Bez wyróżnionego tematu');
    var c = card('Podział aktywów', !state.cash && el('span', { class: 'small muted' }, 'bez oszczędności i gotówki'));
    add(c, el('div', { class: 'alloc' },
      shareList('Klasy aktywów', totalsBy(list, function (p) { return p.assetClass; }, ASSET, 'Nie określono'), total),
      shareList('Regiony', totalsBy(list, function (p) { return p.region; }, REGION, 'Nie określono'), total),
      shareList('Waluty (ekspozycja)', totalsBy(list, function (p) { return p.currency || 'PLN'; }, null, 'PLN'), total),
      themes.some(function (t) { return t.label !== 'Bez wyróżnionego tematu'; }) && shareList('Tematy', themes, total)));
    add(c, el('div', { class: 'concentration' },
      shareList('Koncentracja: ' + (top.length === 1 ? 'największa pozycja' : 'największe pozycje (' + top.length + ')') + (total > 0 ? ' to ' + fPct.format(topSum / total) + ' całości' : ''), top, total)));
    return c;
  }

  function risks() {
    if (!notes.length) return null;
    var order = ['wysokie', 'srednie', 'info'];
    var list = notes.map(function (n) { return { level: order.indexOf(n.level) < 0 ? 'info' : n.level, title: n.title, text: n.text }; })
      .sort(function (a, b) { return order.indexOf(a.level) - order.indexOf(b.level); });
    var c = card('Ryzyka i do rozważenia');
    add(c, el('p', { class: 'muted small disclaimer' }, 'To obserwacje na podstawie danych, nie porada inwestycyjna.'));
    add(c, el('ul', { class: 'notes' }, list.map(function (n) {
      return el('li', null,
        el('span', { class: 'level level-' + n.level }, el('span', { 'aria-hidden': true }, LEVEL[n.level][0] + ' '), LEVEL[n.level][1]),
        el('div', null, n.title && el('b', null, n.title), n.text && el('p', { class: 'muted' }, n.text)));
    })));
    return c;
  }

  /* ---------- emerytura (nie wchodzi do wartości portfela) ---------- */
  function pension() {
    var snap = all.filter(function (s) { return s.pension; }).pop();
    if (!snap) return null;
    var p = snap.pension, ok = function (v) { return typeof v === 'number' && isFinite(v); };
    var money = function (v) { return ok(v) ? zl(v) : 'brak danych'; };
    var wrapped = all[all.length - 1].positions.filter(function (x) { return x.wrapper === 'IKE' || x.wrapper === 'IKZE'; });
    var c = card('Emerytura', el('span', { class: 'small muted' }, 'ZUS poza wartością portfela'));
    add(c, [
      el('p', { class: 'muted' }, 'Prognoza ZUS (konto i subkonto): hipotetyczna emerytura miesięczna brutto' + (ok(p.retirementAge) ? ' w wieku ' + p.retirementAge + ' lat' : '')),
      el('div', { class: 'forecasts' },
        stat('Jeśli nadal będziesz opłacać składki', money(p.forecastKeepWorking)),
        stat('Jeśli przestaniesz opłacać je teraz', money(p.forecastStopNow))),
      el('div', { class: 'stats' },
        stat('Kapitał w ZUS łącznie', money(p.total)),
        stat('Konto', money(p.account)),
        stat('Subkonto', money(p.subaccount)),
        ok(p.ofe) && stat('OFE', zl(p.ofe), 'już wliczone w portfel'),
        wrapped.length && stat('Własne IKE + IKZE', zl(sum(wrapped)), 'już wliczone w portfel')),
      el('p', { class: 'note' }, 'Źródło: ' + (p.source || 'ZUS') + (p.asOfYear ? ', stan za ' + p.asOfYear + ' rok' : '') + '. To prognoza, nie gwarancja; kwoty przed podatkiem i składką zdrowotną.')
    ]);
    return c;
  }

  // zmiany pozycji względem poprzedniego odczytu
  function changes() {
    var last = snaps[snaps.length - 1], prev = snaps[snaps.length - 2];
    var old = new Map((prev ? prev.positions : []).map(function (p) { return [p.id, p]; }));
    var rows = last.positions.map(function (p) {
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
    if (Math.abs(r.unitsChange) > 1e-9) return (r.unitsChange > 0 ? '+' : '−') + fNum.format(Math.abs(r.unitsChange)) + ' szt.';
    return '';
  }

  function movers(ch) {
    if (!ch.prev) return null;
    var items = ch.rows.map(function (r) { return r; }).concat(ch.gone.map(function (p) { return Object.assign({}, p, { change: -p.value, closed: true }); }));
    function column(title, list) {
      return el('div', null, el('h3', null, title),
        list.length ? el('ul', { class: 'list' }, list.map(function (r) {
          var note = r.closed ? 'nie ma już tej pozycji' : changeNote(r);
          var before = r.value - r.change;
          return el('li', null,
            el('div', null, r.name, el('span', { class: 'sub' }, r.account + (note ? ' · ' + note : ''))),
            el('div', { class: 'num ' + tone(r.change) }, zlS(r.change),
              el('span', { class: 'sub' }, !r.closed && !r.isNew && before > 0 ? fPctSign.format(r.change / before) : '')));
        })) : el('p', { class: 'muted small' }, 'Brak.'));
    }
    var up = items.filter(function (r) { return r.change > 0.5; }).sort(function (a, b) { return b.change - a.change; }).slice(0, 4);
    var down = items.filter(function (r) { return r.change < -0.5; }).sort(function (a, b) { return a.change - b.change; }).slice(0, 4);
    var c = card('Największe zmiany', el('span', { class: 'small muted' }, 'od ' + fmtDate(ch.prev.date)));
    add(c, el('div', { class: 'two' }, column('Wzrosty', up), column('Spadki', down)));
    return c;
  }

  function maturities() {
    var today = todayISO();
    var list = snaps[snaps.length - 1].positions.filter(function (p) { return p.maturity; }).sort(function (a, b) { return a.maturity.localeCompare(b.maturity); });
    if (!list.length) return null;
    function item(p) {
      var d = days(today, p.maturity);
      var when = d < 0 ? '⚠️ termin minął' : d === 0 ? 'dzisiaj' : d <= 90 ? '⏰ za ' + plDays(d) : d < 730 ? 'za ' + Math.round(d / 30.44) + ' mies.' : 'za ' + nf({ maximumFractionDigits: 1 }).format(d / 365.25) + ' roku';
      return el('li', null,
        el('div', null, p.name, el('span', { class: 'sub' }, p.account)),
        el('div', null, el('span', { class: 'num' }, zl(p.value)), el('span', { class: 'sub' }, fmtDate(p.maturity)), el('span', { class: 'sub' }, when)));
    }
    var c = card('Terminy wykupu obligacji');
    add(c, el('ul', { class: 'list' }, list.slice(0, 5).map(item)));
    if (list.length > 5) add(c, disclosure('maturities', 'Pokaż pozostałe (' + (list.length - 5) + ')', el('ul', { class: 'list' }, list.slice(5).map(item))));
    return c;
  }

  var COLS = [
    { key: 'name', label: 'Pozycja' },
    { key: 'value', label: 'Wartość' },
    { key: 'share', label: 'Udział', wide: true },
    { key: 'change', label: 'Zmiana' },
    { key: 'profit', label: 'Zysk', wide: true }
  ];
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
    render();
  }

  function positions(ch) {
    var total = sum(snaps[snaps.length - 1].positions);
    var groupSeg = seg('Grupowanie', [['category', 'Kategoria'], ['source', 'Źródło'], ['account', 'Konto'], ['wrapper', 'Opakowanie']], state.group, function (v) { state.group = v; render(); });
    var sortSelect = el('select', { class: 'mobile-only', 'aria-label': 'Sortowanie', 'data-key': 'sort', onchange: function (e) {
      var v = e.target.value.split(':'); sortBy(v[0], Number(v[1]));
    } }, [['value:-1', 'Największa wartość'], ['value:1', 'Najmniejsza wartość'], ['change:-1', 'Największy wzrost'], ['change:1', 'Największy spadek'], ['profit:-1', 'Największy zysk'], ['name:1', 'Nazwa A–Z']].map(function (o) {
      return el('option', { value: o[0], selected: o[0] === state.sort + ':' + state.dir }, o[1]);
    }));
    var c = card('Pozycje', el('div', { class: 'controls' }, groupSeg, sortSelect));
    var head = el('tr', null, COLS.map(function (col) {
      var on = state.sort === col.key;
      return el('th', { class: col.wide ? 'wide' : '', scope: 'col', 'aria-sort': on ? (state.dir > 0 ? 'ascending' : 'descending') : null },
        el('button', { type: 'button', 'data-key': 'th' + col.key, onclick: function () { sortBy(col.key); } }, col.label + (on ? (state.dir > 0 ? ' ↑' : ' ↓') : '')));
    }));
    function profitCell(v) { return typeof v === 'number' ? el('span', { class: 'num ' + tone(v) }, zlS(v)) : el('span', { class: 'muted', title: 'Zysk nieznany' }, '—'); }
    function changeCell(v) { return v === null ? el('span', { class: 'muted' }, '—') : el('span', { class: 'num ' + tone(v) }, zlS(v)); }
    var groups = Array.from(by(ch.rows, state.group)).sort(function (a, b) { return sum(b[1]) - sum(a[1]); });
    var body = el('tbody', null);
    groups.forEach(function (g) {
      var rows = g[1].slice().sort(compare), known = rows.filter(function (r) { return typeof r.profit === 'number'; });
      var gp = known.length ? known.reduce(function (a, r) { return a + r.profit; }, 0) : undefined;
      var gc = ch.prev ? sum(g[1]) - sum(ch.prev.positions.filter(function (p) { return p[state.group] === g[0]; })) : null;
      add(body, el('tr', { class: 'group' },
        el('td', null, state.group === 'category' && dot(g[0]), labelFor(state.group, g[0])),
        el('td', { class: 'num' }, zl(sum(rows))),
        el('td', { class: 'num wide' }, total > 0 ? fPct.format(sum(rows) / total) : '—'),
        el('td', null, changeCell(gc)),
        el('td', { class: 'wide' }, profitCell(gp), gp !== undefined && known.length < rows.length && el('span', { class: 'sub' }, 'niepełne dane'))));
      rows.forEach(function (r) {
        var meta = [state.group === 'account' ? CAT[r.category] : r.account];
        if (typeof r.units === 'number') meta.push(fNum.format(r.units) + ' szt.');
        if (r.currency && r.currency !== 'PLN' && typeof r.valueOrig === 'number') {
          var cur;
          try { cur = nf({ style: 'currency', currency: r.currency }).format(r.valueOrig); } catch (e) { cur = fNum.format(r.valueOrig) + ' ' + r.currency; }
          meta.push(cur);
        }
        var share = total > 0 ? fPct.format(r.value / total) : '—', note = changeNote(r);
        add(body, el('tr', null,
          el('td', { class: 'name' }, r.name, el('span', { class: 'sub' }, meta.join(' · '))),
          el('td', { class: 'num' }, zl(r.value), el('span', { class: 'sub mobile-only' }, share)),
          el('td', { class: 'num wide' }, share),
          el('td', null, changeCell(r.change), note && el('span', { class: 'sub' }, note)),
          el('td', { class: 'wide' }, profitCell(r.profit))));
      });
    });
    add(c, el('table', { class: 'positions' }, el('thead', null, head), body));
    if (ch.gone.length) add(c, el('p', { class: 'note' }, 'Nieobecne od poprzedniego odczytu: ' + ch.gone.map(function (p) { return p.name + ' (' + zl(p.value) + ')'; }).join(', ') + '.'));
    return c;
  }

  /* ---------- całość ---------- */
  var demo = false;
  function render() {
    var active = document.activeElement && document.activeElement.getAttribute('data-key');
    if (observer) observer.disconnect();
    charts = [];
    var ch = changes();
    var body = [header(demo)];
    if (!snaps[snaps.length - 1].positions.length) {
      body.push(el('section', { class: 'card' }, el('p', null, state.cash ? 'Ostatni odczyt nie zawiera pozycji.' : 'Poza oszczędnościami i gotówką nie ma innych pozycji.')));
    }
    body.push(hero(), trend(),
      el('div', { class: 'breakdowns' },
        breakdown('Według kategorii', 'category', F.CATEGORIES),
        breakdown('Według źródła', 'source'),
        breakdown('Według opakowania', 'wrapper', F.WRAPPERS)),
      allocation(), risks(), movers(ch), maturities(), pension(), positions(ch),
      el('footer', null, 'Wszystko działa lokalnie — strona niczego nie wysyła.'));
    var frag = document.createDocumentFragment();
    add(frag, body);
    var y = window.scrollY;
    app.style.minHeight = app.offsetHeight + 'px';
    app.replaceChildren(frag);
    charts.forEach(function (c) { c.width = c.host.clientWidth; c.draw(); if (observer) observer.observe(c.host); });
    app.style.minHeight = '';
    window.scrollTo(0, y);
    if (active) { var n = app.querySelector('[data-key="' + active + '"]'); if (n) n.focus({ preventScroll: true }); }
  }

  function fail(title, lines) {
    app.replaceChildren(el('h1', null, 'Portfel'), el('section', { class: 'card', style: 'margin-top:24px' },
      el('h2', null, title), el('ul', null, lines.map(function (l) { return el('li', null, l); }))));
  }

  function start() {
    var data = window.PORTFEL_DATA;
    var result = F.validate(data);
    if (result.errors.length) return fail(demo ? 'Nie udało się wczytać danych przykładowych' : 'Nie udało się wczytać Twoich danych', result.errors.slice(0, 20));
    all = normalize(data);
    notes = Array.isArray(data.notes) ? data.notes.filter(function (n) { return n && (n.title || n.text); }) : [];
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
