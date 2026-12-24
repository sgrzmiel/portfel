/* Wspólne: etykiety, formatowanie, budowanie DOM, dymek. */
(function () {
  'use strict';
  var U = window.PortfelUI = {};

  U.CAT = { fundusze: 'Fundusze', akcje: 'Akcje', etf: 'ETF', obligacje: 'Obligacje', oszczednosci: 'Oszczędności', gotowka: 'Gotówka', inne: 'Inne' };
  U.SRC = { mbank: 'mBank', xtb: 'XTB', pko: 'Obligacje skarbowe (PKO)', nn: 'Nationale-Nederlanden' };
  U.WRAP = { zwykle: 'Zwykłe', IKE: 'IKE', IKZE: 'IKZE', PPK: 'PPK', OFE: 'OFE' };
  U.ASSET = { akcje: 'Akcje', obligacje: 'Obligacje', gotowka: 'Gotówka', inne: 'Inne' };
  U.REGION = { swiat: 'Świat', usa: 'USA', europa: 'Europa', em: 'Rynki wschodzące', polska: 'Polska', mieszane: 'Mieszane' };

  function nf(opts) { return new Intl.NumberFormat('pl-PL', Object.assign({ useGrouping: 'always' }, opts)); }
  U.nf = nf;
  var money = { style: 'currency', currency: 'PLN', maximumFractionDigits: 0, minimumFractionDigits: 0 };
  var fZl = nf(money), fZlS = nf(Object.assign({ signDisplay: 'exceptZero' }, money));
  var fPct = nf({ style: 'percent', maximumFractionDigits: 1 });
  var fPctS = nf({ style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });
  var fNum = nf({ maximumFractionDigits: 4 });
  var fCompact = new Intl.NumberFormat('pl-PL', { notation: 'compact', maximumFractionDigits: 1 });
  U.zl = function (v) { return fZl.format(v); };
  U.zlS = function (v) { return fZlS.format(v); };
  U.pct = function (v) { return fPct.format(v); };
  U.pctS = function (v) { return fPctS.format(v); };
  U.num = function (v) { return fNum.format(v); };
  U.compact = function (v) { return fCompact.format(v); };

  U.dt = function (s) { return new Date(s + 'T00:00:00Z'); };
  U.date = function (s, opts) { return new Intl.DateTimeFormat('pl-PL', Object.assign({ timeZone: 'UTC' }, opts || { day: 'numeric', month: 'long', year: 'numeric' })).format(U.dt(s)); };
  U.shortDate = function (s) { return U.date(s, { day: 'numeric', month: 'short' }); };
  U.today = function () { var d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10); };
  U.days = function (a, b) { return Math.round((U.dt(b) - U.dt(a)) / 864e5); };
  U.plDays = function (n) { return n + (Math.abs(n) === 1 ? ' dzień' : ' dni'); };
  U.plPos = function (n) {
    var t = n % 10, h = n % 100;
    return n + (n === 1 ? ' pozycja' : t >= 2 && t <= 4 && (h < 12 || h > 14) ? ' pozycje' : ' pozycji');
  };
  U.tone = function (v) { return v > 0.5 ? 'up' : v < -0.5 ? 'down' : 'muted'; };
  U.isNum = function (v) { return typeof v === 'number' && isFinite(v); };
  U.sum = function (list) { return list.reduce(function (a, p) { return a + p.value; }, 0); };
  // zysk łączny tylko z pozycji, które go mają
  U.profit = function (list) {
    var known = list.filter(function (p) { return typeof p.profit === 'number'; });
    var profit = known.reduce(function (a, p) { return a + p.profit; }, 0), value = U.sum(known), cost = value - profit;
    return { count: known.length, profit: profit, value: value, rate: known.length && cost > 0 ? profit / cost : null };
  };
  U.rateWords = function (rate) {
    return 'o ' + U.pct(Math.abs(rate)) + (rate < 0 ? ' mniej' : ' więcej') + ', niż wpłacono';
  };

  /* Nazwy z danych trafiają wyłącznie do węzłów tekstowych. */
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
  U.el = el; U.add = add;
  U.swatch = function (color) { return el('span', { class: 'dot', style: 'background:' + color, 'aria-hidden': true }); };
  U.meter = function (parts, total) {
    return el('div', { class: 'meter', 'aria-hidden': true }, parts.map(function (p) { return el('i', { style: 'width:' + (total > 0 ? Math.max(0, p[0] / total * 100) : 0) + '%;background:' + p[1] }); }));
  };
  U.seg = function (label, options, current, onPick) {
    return el('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(o[0] === current), 'data-key': label + o[0], onclick: function () { onPick(o[0]); } }, o[1]);
    }));
  };
  U.card = function (opts) {
    var c = el('section', { class: 'card ' + (opts.cls || ''), id: opts.id });
    if (opts.title) add(c, el('div', { class: 'card-head' },
      el('div', null, el('h2', null, opts.title), opts.sub && el('p', { class: 'card-sub' }, opts.sub)), opts.extra));
    return c;
  };
  U.disclosure = function (state, key, label, content) {
    return el('details', { open: state[key], ontoggle: function (e) { state[key] = e.target.open; } },
      el('summary', { 'data-key': key }, label), content);
  };

  /* jeden dymek na całą stronę */
  var tip;
  U.showTip = function (x, y, nodes) {
    if (!tip) { tip = el('div', { class: 'tooltip floating', role: 'status' }); document.body.appendChild(tip); }
    tip.replaceChildren();
    add(tip, nodes);
    tip.hidden = false;
    var w = tip.offsetWidth, h = tip.offsetHeight, W = document.documentElement.clientWidth;
    tip.style.left = Math.max(8, Math.min(W - w - 8, x - w / 2)) + 'px';
    tip.style.top = (y - h - 14 < 8 ? y + 18 : y - h - 14) + 'px';
  };
  U.hideTip = function () { if (tip) tip.hidden = true; };
  U.tipOn = function (node, content) {
    node.addEventListener('pointermove', function (e) { U.showTip(e.clientX, e.clientY, content()); });
    node.addEventListener('pointerleave', U.hideTip);
    node.addEventListener('focus', function () { var r = node.getBoundingClientRect(); U.showTip(r.left + r.width / 2, r.top + r.height / 2, content()); });
    node.addEventListener('blur', U.hideTip);
  };
  window.addEventListener('scroll', U.hideTip, { passive: true });
})();
