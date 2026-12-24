/* Ręcznie rysowane wykresy: pierścień, mapa drzewa, wykres w czasie. */
(function () {
  'use strict';
  var U = window.PortfelUI, el = U.el, add = U.add;
  var C = window.PortfelCharts = {};

  /* ---------- pierścień ---------- */
  function arc(cx, cy, R, r, a0, a1) {
    function p(rad, a) { return (cx + rad * Math.sin(a)) + ' ' + (cy - rad * Math.cos(a)); }
    var large = a1 - a0 > Math.PI ? 1 : 0;
    return 'M' + p(R, a0) + 'A' + R + ' ' + R + ' 0 ' + large + ' 1 ' + p(R, a1) +
      'L' + p(r, a1) + 'A' + r + ' ' + r + ' 0 ' + large + ' 0 ' + p(r, a0) + 'Z';
  }
  // slices: [{key,label,value,color,count}]
  C.donut = function (slices, selected, onSelect) {
    var total = slices.reduce(function (a, s) { return a + Math.max(0, s.value); }, 0);
    var svg = el('svg', { viewBox: '0 0 240 240', class: 'donut-svg' });
    var name = el('span', { class: 'donut-label' }), value = el('b', { class: 'donut-value' }), share = el('span', { class: 'donut-share' });
    function centre(s) {
      name.textContent = s ? s.label : 'Razem';
      value.textContent = U.zl(s ? s.value : total);
      share.textContent = s && total > 0 ? U.pct(s.value / total) : U.plPos(slices.reduce(function (a, x) { return a + x.count; }, 0));
    }
    var current = slices.filter(function (s) { return s.key === selected; })[0];
    var a = 0;
    slices.forEach(function (s) {
      if (!(s.value > 0) || !total) return;
      var b = a + s.value / total * Math.PI * 2;
      add(svg, el('path', {
        d: arc(120, 120, s.key === selected ? 118 : 112, 76, a, Math.min(b, a + Math.PI * 2 - 0.0001)),
        fill: s.color, class: 'slice' + (current && s !== current ? ' dim' : ''),
        tabindex: 0, role: 'button', 'data-key': 'slice' + s.key, 'aria-pressed': String(s.key === selected),
        'aria-label': s.label + ': ' + U.zl(s.value) + ', ' + U.pct(s.value / total),
        onclick: function () { onSelect(s.key); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(s.key); } },
        onpointerenter: function () { centre(s); }, onpointerleave: function () { centre(current); },
        onfocus: function () { centre(s); }, onblur: function () { centre(current); }
      }));
      a = b;
    });
    centre(current);
    return el('div', { class: 'donut' }, svg, el('div', { class: 'donut-centre', 'aria-live': 'polite' }, name, value, share));
  };

  /* ---------- mapa drzewa (układ squarified) ---------- */
  function squarify(items, W, H) {
    var total = items.reduce(function (a, i) { return a + i.value; }, 0), out = [];
    var rest = items.map(function (i) { return { item: i, area: i.value / total * W * H }; });
    var x = 0, y = 0, w = W, h = H;
    function worst(row, side) {
      var s = row.reduce(function (a, r) { return a + r.area; }, 0);
      return Math.max.apply(null, row.map(function (r) { return Math.max(side * side * r.area / (s * s), s * s / (side * side * r.area)); }));
    }
    while (rest.length) {
      var side = Math.min(w, h), row = [rest.shift()];
      while (rest.length && worst(row.concat(rest[0]), side) <= worst(row, side)) row.push(rest.shift());
      var area = row.reduce(function (a, r) { return a + r.area; }, 0), thick = area / side, off = 0;
      row.forEach(function (r) {
        var len = r.area / thick;
        out.push(w >= h ? { item: r.item, x: x, y: y + off, w: thick, h: len } : { item: r.item, x: x + off, y: y, w: len, h: thick });
        off += len;
      });
      if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
    }
    return out;
  }
  C.profitClass = function (p) {
    if (typeof p.profit !== 'number' || !(p.value - p.profit > 0)) return 'unknown';
    var r = p.profit / (p.value - p.profit);
    return r <= -0.1 ? 'loss2' : r < -0.01 ? 'loss1' : r <= 0.01 ? 'flat' : r < 0.1 ? 'gain1' : 'gain2';
  };
  C.treemap = function (host, positions, onPick) {
    var W = host.clientWidth, H = host.clientHeight;
    if (!W || !H) return;
    var items = positions.filter(function (p) { return p.value > 0; }).sort(function (a, b) { return b.value - a.value; });
    var total = U.sum(items);
    host.replaceChildren();
    squarify(items, W, H).forEach(function (r) {
      var p = r.item, known = typeof p.profit === 'number' && p.value - p.profit > 0;
      var rate = known ? U.pctS(p.profit / (p.value - p.profit)) : null;
      var big = r.w > 150 && r.h > 96, mid = r.w > 84 && r.h > 46;
      var node = el('button', {
        type: 'button', class: 'tile-map ' + C.profitClass(p) + (big ? ' big' : ''), 'data-key': 'map' + p.id,
        style: 'left:' + r.x / W * 100 + '%;top:' + r.y / H * 100 + '%;width:' + r.w / W * 100 + '%;height:' + r.h / H * 100 + '%',
        'aria-label': p.name + ', ' + p.account + ': ' + U.zl(p.value) + ', ' + (rate ? 'zysk ' + rate : 'zysk nieznany'),
        onclick: function () { U.hideTip(); onPick(p); }
      }, mid && el('span', { class: 'tm-name' }, p.name), mid && el('span', { class: 'tm-value' }, U.zl(p.value)),
        mid && r.h > 64 && el('span', { class: 'tm-rate' }, (rate || 'zysk nieznany') + (big ? ' · ' + U.pct(p.value / total) + ' portfela' : '')));
      U.tipOn(node, function () {
        return [el('b', null, p.name), el('div', { class: 'muted' }, p.account),
          el('div', { class: 'row' }, el('span', null, 'Wartość'), el('b', null, U.zl(p.value))),
          el('div', { class: 'row' }, el('span', null, 'Udział'), el('b', null, U.pct(p.value / total))),
          el('div', { class: 'row' }, el('span', null, 'Zysk'), el('b', null, known ? U.zlS(p.profit) + ' (' + rate + ')' : 'nieznany'))];
      });
      add(host, node);
    });
  };

  /* ---------- wartość w czasie (warstwy) ---------- */
  function niceStep(max, n) {
    var raw = max / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  // series: [{label, color, values[]}] rysowane od dołu
  C.area = function (host, dates, series, H, compact) {
    var W = host.clientWidth;
    if (!W) return;
    var L = compact ? 4 : 48, R = 6, T = 8, B = 22;
    var t = dates.map(function (d) { return +U.dt(d); }), t0 = t[0], t1 = t[t.length - 1];
    var totals = t.map(function (_, i) { return series.reduce(function (a, s) { return a + s.values[i]; }, 0); });
    var max = Math.max.apply(null, totals.concat(1)), step = niceStep(max, 4), top = Math.ceil(max / step) * step;
    function x(v) { return L + (v - t0) / (t1 - t0) * (W - L - R); }
    function y(v) { return T + (1 - v / top) * (H - T - B); }
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, height: H, 'aria-hidden': true });
    var ticks = compact ? [0, top] : [];
    if (!compact) for (var v = 0; v <= top + step / 2; v += step) ticks.push(v);
    ticks.forEach(function (v) {
      add(svg, el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: 'var(--grid)', 'stroke-width': 1 }));
      if (!compact) add(svg, el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, U.compact(v)));
    });
    var base = t.map(function () { return 0; });
    series.forEach(function (s) {
      var up = base.map(function (b, i) { return b + s.values[i]; });
      var line = up.map(function (v, i) { return x(t[i]) + ',' + y(v); });
      var back = base.map(function (v, i) { return x(t[i]) + ',' + y(v); }).reverse();
      add(svg, el('path', { d: 'M' + line.concat(back).join('L') + 'Z', fill: s.color, 'fill-opacity': compact ? 0.14 : 0.85, stroke: compact ? 'none' : 'var(--card)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
      if (compact) add(svg, el('path', { d: 'M' + line.join('L'), fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      base = up;
    });
    var nLab = compact ? 2 : Math.max(2, Math.min(6, Math.floor(W / 110)));
    for (var k = 0; k < nLab; k++) {
      var tv = t0 + (t1 - t0) * k / (nLab - 1);
      add(svg, el('text', { x: x(tv), y: H - 4, 'text-anchor': k === 0 ? 'start' : k === nLab - 1 ? 'end' : 'middle' }, U.shortDate(new Date(tv).toISOString().slice(0, 10))));
    }
    var cross = el('line', { y1: T, y2: H - B, stroke: 'var(--ink2)', 'stroke-width': 1, visibility: 'hidden' });
    var mark = el('circle', { r: 4, fill: 'var(--ink)', stroke: 'var(--card)', 'stroke-width': 2, visibility: 'hidden' });
    add(svg, [cross, mark]);
    host.replaceChildren(svg);
    var idx = t.length - 1;
    function show(i) {
      idx = Math.max(0, Math.min(t.length - 1, i));
      var px = x(t[idx]), box = host.getBoundingClientRect();
      cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
      mark.setAttribute('cx', px); mark.setAttribute('cy', y(totals[idx])); mark.setAttribute('visibility', 'visible');
      var rows = [el('div', { class: 'muted' }, U.date(dates[idx]))];
      series.slice().reverse().forEach(function (s) {
        rows.push(el('div', { class: 'row' }, el('span', null, el('i', { class: 'key', style: 'background:' + s.color }), s.label), el('b', null, U.zl(s.values[idx]))));
      });
      if (series.length > 1) rows.push(el('div', { class: 'row total' }, el('span', null, 'Razem'), el('b', null, U.zl(totals[idx]))));
      U.showTip(box.left + px, box.top + T + 10, rows);
    }
    function hide() { U.hideTip(); cross.setAttribute('visibility', 'hidden'); mark.setAttribute('visibility', 'hidden'); }
    function move(e) {
      var px = e.clientX - host.getBoundingClientRect().left, best = 0;
      t.forEach(function (v, i) { if (Math.abs(x(v) - px) < Math.abs(x(t[best]) - px)) best = i; });
      show(best);
    }
    host.onpointermove = move; host.onpointerdown = move; host.onpointerleave = hide;
    host.onfocus = function () { show(idx); }; host.onblur = hide;
    host.onkeydown = function (e) {
      if (e.key === 'ArrowLeft') { show(idx - 1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { show(idx + 1); e.preventDefault(); }
      else if (e.key === 'Escape') hide();
    };
  };
})();
