// Formula notation and typesetting for the canvas, labels and exports.
// Parsing is independent of the browser. Text metrics are needed only at layout.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EDU_BOARD_FORMULAS = factory();
})(globalThis, function() {
  'use strict';
  var SERIF = '"Times New Roman","STIX Two Text",Georgia,serif', mc;
  var WORDS = {alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', lambda: 'λ', pi: 'π', phi: 'φ', varphi: 'φ', omega: 'ω', Omega: 'Ω',
    sigma: 'σ', Sigma: 'Σ', theta: 'θ', rho: 'ρ', infty: '∞', inf: '∞', deg: '°', angle: '∠', perp: '⊥', approx: '≈', cdot: '·', times: '×', pm: '±'};
  var FN = ['arctan', 'arcsin', 'arccos', 'arctg', 'arcctg', 'sin', 'cos', 'tg', 'ctg', 'tan', 'cot', 'abs', 'log', 'lg', 'ln', 'lim', 'max', 'min', 'exp'];
  var OPS2 = {'<=': '≤', '>=': '≥', '!=': '≠', '+-': '±', '->': '→', '=>': '⇒', '~~': '≈'};
  const names = new Set([...Object.keys(WORDS), ...FN, 'sqrt', 'root', 'cbrt']);
  const longest = Math.max(...[...names].map(s=>s.length));
  function word(w, out){
    var j = 0;
    while (j < w.length) { var hit = null;
      for (var L = Math.min(longest, w.length - j); L >= 2; L--) { var s = w.substr(j, L); if (names.has(s)) { hit = s; break; } }
      if (hit) { out.push(hit === 'sqrt' || hit === 'root' || hit === 'cbrt' ? {k: 'cmd', v: hit} : FN.indexOf(hit) >= 0 ? {k: 'fn', v: hit} : {k: 'sym', v: WORDS[hit]}); j += hit.length; }
      else { out.push({k: 'var', v: w[j]}); j++; } }
  }
  function tok(s){
    var out = [], i = 0;
    while (i < s.length) { var ch = s[i], rest = s.slice(i), m;
      if (/\s/.test(ch)) { i++; continue; }
      if (rest.indexOf('<=>') === 0) { out.push({k: 'op', v: '⇔'}); i += 3; continue; }
      if (OPS2[rest.slice(0, 2)]) { out.push({k: 'op', v: OPS2[rest.slice(0, 2)]}); i += 2; continue; }
      if ((m = /^[0-9]+([.,][0-9]+)?/.exec(rest))) { out.push({k: 'num', v: m[0].replace('.', ',')}); i += m[0].length; continue; }
      if ((m = /^[A-Za-z]+/.exec(rest))) { if (m[0] === 'in' || m[0] === 'notin') out.push({k: 'op', v: m[0] === 'in' ? '∈' : '∉'}); else word(m[0], out); i += m[0].length; continue; }
      if (ch === ';' || ch === ',') { out.push({k: 'pu', v: ch}); i++; continue; }
      if ('()[]{}|'.indexOf(ch) >= 0) { out.push({k: 'br', v: ch}); i++; continue; }
      if (ch === '/' || ch === '^' || ch === '_') { out.push({k: ch}); i++; continue; }
      if (ch === '√' || ch === '∛') { out.push({k: 'cmd', v: ch==='√' ? 'sqrt' : 'cbrt'}); i++; continue; }
      if (ch === '*') { out.push({k: 'op', v: '·'}); i++; continue; }
      if (ch === '-' || ch === '−') { out.push({k: 'op', v: '−'}); i++; continue; }
      if ('+=<>±·×:≤≥≠≈→⇒⇔∈∉⊂∪∩'.indexOf(ch) >= 0) { out.push({k: 'op', v: ch}); i++; continue; }
      out.push({k: 'ch', v: ch}); i++; }
    return out;
  }
  function parse(s){
    var T = tok(String(s || '')), p = 0;
    function strip(n){ return n && n.t === 'grp' && ((n.o === '(' && n.c === ')') || n.o === '') ? n.b : n; }
    function expr(stop){ var items = [];
      while (p < T.length) { var t = T[p];
        if (t.k === 'br' && stop && (t.v === stop || (stop !== '|' && ')]}'.indexOf(t.v) >= 0))) break;
        items.push(item()); }
      return {t: 'row', ch: items}; }
    function item(){ var a = scripted(); while (T[p] && T[p].k === '/') { p++; a = {t: 'frac', n: strip(a), d: strip(scripted())}; } return a; }
    function arg(){ if (T[p] && T[p].k === 'op' && (T[p].v === '−' || T[p].v === '+')) { var o = T[p++]; return {t: 'row', ch: [{t: 'txt', s: o.v}, strip(primary())]}; } return strip(primary()); }
    function scripted(){ var b = primary(), sub = null, sup = null;
      for (var k = 0; k < 2; k++) { if (T[p] && T[p].k === '_' && !sub) { p++; sub = arg(); } else if (T[p] && T[p].k === '^' && !sup) { p++; sup = arg(); } }
      return sub || sup ? {t: 'scr', b: b, sub: sub, sup: sup} : b; }
    function primary(){
      var t = T[p++]; if (!t) return {t: 'row', ch: []};
      if (t.k === 'num') return {t: 'txt', s: t.v};
      if (t.k === 'var') return {t: 'txt', s: t.v, it: 1};
      if (t.k === 'sym') return {t: 'txt', s: t.v};
      if (t.k === 'fn') return {t: 'txt', s: t.v, fn: 1};
      if (t.k === 'op') return {t: 'op', s: t.v};
      if (t.k === 'pu') return {t: 'pu', s: t.v};
      if (t.k === 'cmd') { if (t.v === 'sqrt') return {t: 'sqrt', b: arg()}; var ix = t.v === 'cbrt' ? {t:'txt',s:'3'} : strip(primary()); return {t: 'sqrt', idx: ix, b: strip(primary())}; }
      if (t.k === 'br' && '([{|'.indexOf(t.v) >= 0) { var close = {'(': ')', '[': ']', '{': '}', '|': '|'}[t.v], r = expr(close), ok = T[p] && T[p].k === 'br' && T[p].v === close;
        if (ok) p++; return {t: 'grp', o: t.v === '{' ? '' : t.v, c: t.v === '{' ? '' : ok ? close : '', b: r}; }
      return {t: 'txt', s: t.v || t.k};
    }
    return expr(null);
  }
  function fnt(sz, it){ return (it ? 'italic ' : '') + '400 ' + sz.toFixed(2) + 'px ' + SERIF; }
  function txt(s, sz, it){
    if (!mc) mc = document.createElement('canvas').getContext('2d');
    mc.font = fnt(sz, it); var w = mc.measureText(s).width + (it ? sz * .05 : 0);
    return {w: w, a: sz * .7, d: sz * .22, draw: function(c, x, y){ c.font = fnt(sz, it); c.fillText(s, x, y); }}; }
  function br(c, ch, x, top, w, h, sz){
    c.save(); c.lineWidth = Math.max(1, sz * .055); c.setLineDash([]); c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
    var xl = x + w * .3, xr = x + w * .7;
    if (ch === '(') { c.moveTo(xr, top); c.quadraticCurveTo(xr - w * 1.05, top + h / 2, xr, top + h); }
    else if (ch === ')') { c.moveTo(xl, top); c.quadraticCurveTo(xl + w * 1.05, top + h / 2, xl, top + h); }
    else if (ch === '[') { c.moveTo(xr, top); c.lineTo(xl, top); c.lineTo(xl, top + h); c.lineTo(xr, top + h); }
    else if (ch === ']') { c.moveTo(xl, top); c.lineTo(xr, top); c.lineTo(xr, top + h); c.lineTo(xl, top + h); }
    else if (ch === '|') { c.moveTo(x + w / 2, top); c.lineTo(x + w / 2, top + h); }
    c.stroke(); c.restore();
  }
  function lay(n, sz, lvl){
    if (n.t === 'txt') return txt(n.s, sz, n.it);
    if (n.t === 'pu') { var q = txt(n.s, sz); return {w: q.w + sz * .22, a: q.a, d: q.d, draw: q.draw}; }
    if (n.t === 'op') { var o = txt(n.s, sz), sp = sz * .22; return {w: o.w + 2 * sp, a: o.a, d: o.d, draw: function(c, x, y){ o.draw(c, x + sp, y); }}; }
    if (n.t === 'row') {
      var bs = [];
      n.ch.forEach(function(k, i){ var unary = k.t === 'op' && /[−+±]/.test(k.s) && (i === 0 || n.ch[i - 1].t === 'op'); bs.push(unary ? txt(k.s, sz) : lay(k, sz, lvl));
        var isFn = (k.t === 'txt' && k.fn) || (k.t === 'scr' && k.b.t === 'txt' && k.b.fn), nx = n.ch[i + 1];
        if (isFn && nx && nx.t !== 'grp' && nx.t !== 'op') bs.push({w: sz * .16, a: 0, d: 0, draw: function(){}}); });
      if (!bs.length) return {w: sz * .55, a: sz * .62, d: sz * .05, draw: function(c, x, y){ c.save(); c.globalAlpha = .35; c.lineWidth = Math.max(1, sz * .04); c.setLineDash([sz * .08, sz * .08]); c.strokeRect(x + sz * .06, y - sz * .6, sz * .43, sz * .62); c.restore(); }};
      var w = 0, a = 0, d = 0; bs.forEach(function(b){ w += b.w; a = Math.max(a, b.a); d = Math.max(d, b.d); });
      return {w: w, a: a, d: d, draw: function(c, x, y){ var xx = x; bs.forEach(function(b){ b.draw(c, xx, y); xx += b.w; }); }};
    }
    if (n.t === 'grp') { var inner = lay(n.b, sz, lvl), h = inner.a + inner.d;
      if (h <= sz * 1.12) { var ob = n.o ? txt(n.o, sz) : null, cb = n.c ? txt(n.c, sz) : null;
        return {w: (ob ? ob.w : 0) + inner.w + (cb ? cb.w : 0), a: Math.max(inner.a, sz * .7), d: Math.max(inner.d, sz * .22), draw: function(c, x, y){
          var xx = x; if (ob) { ob.draw(c, xx, y); xx += ob.w; } inner.draw(c, xx, y); xx += inner.w; if (cb) cb.draw(c, xx, y); }}; }
      var bw = sz * .34, A = inner.a + sz * .06, D = inner.d + sz * .06;
      return {w: (n.o ? bw : 0) + inner.w + (n.c ? bw : 0), a: A, d: D, draw: function(c, x, y){
        if (n.o) br(c, n.o, x, y - A, bw, A + D, sz); inner.draw(c, x + (n.o ? bw : 0), y); if (n.c) br(c, n.c, x + (n.o ? bw : 0) + inner.w, y - A, bw, A + D, sz); }};
    }
    if (n.t === 'frac') { var s2 = lvl > 0 ? Math.max(sz * .82, 9) : sz, nb = lay(n.n, s2, lvl + 1), db = lay(n.d, s2, lvl + 1);
      var ax = sz * .26, g = sz * .13, lw = Math.max(1, sz * .055), fw = Math.max(nb.w, db.w) + sz * .24, m = sz * .08;
      return {w: fw + 2 * m, a: ax + g + nb.d + nb.a, d: g + db.a + db.d - ax, draw: function(c, x, y){ var bar = y - ax;
        c.fillRect(x + m, bar - lw / 2, fw, lw); nb.draw(c, x + m + (fw - nb.w) / 2, bar - g - nb.d); db.draw(c, x + m + (fw - db.w) / 2, bar + g + db.a); }};
    }
    if (n.t === 'sqrt') { var bb = lay(n.b, sz, lvl), pad = sz * .12, rw = sz * .58, lw2 = Math.max(1, sz * .055), ib = n.idx ? lay(n.idx, sz * .55, lvl + 1) : null;
      var off = ib ? Math.max(0, ib.w - rw * .45) : 0, A2 = bb.a + pad + lw2, D2 = bb.d + sz * .02;
      return {w: off + rw + bb.w + sz * .12, a: A2 + lw2, d: D2, draw: function(c, x, y){ var x0 = x + off, top = y - A2, mid = y + D2 - (A2 + D2) * .42;
        c.save(); c.lineWidth = lw2; c.lineJoin = 'round'; c.lineCap = 'round'; c.setLineDash([]); c.beginPath();
        c.moveTo(x0 + rw * .02, mid + sz * .04); c.lineTo(x0 + rw * .24, mid - sz * .05); c.lineTo(x0 + rw * .55, y + D2); c.lineTo(x0 + rw, top); c.lineTo(x0 + rw + bb.w + sz * .1, top);
        c.stroke(); c.restore(); if (ib) ib.draw(c, x0 + rw * .42 - ib.w, mid - sz * .2); bb.draw(c, x0 + rw + sz * .04, y); }};
    }
    if (n.t === 'scr') { var base = lay(n.b, sz, lvl), ss = Math.max(sz * .68, 8), up = n.sup ? lay(n.sup, ss, lvl + 1) : null, dn = n.sub ? lay(n.sub, ss, lvl + 1) : null;
      var tall = base.a > sz * .9, sh = up ? Math.max(sz * .4, tall ? base.a - up.a * .45 : 0, up.d + sz * .25) : 0, sb = dn ? Math.max(sz * .2, tall ? base.d : 0, dn.a - sz * .45) : 0;
      var gap = sz * .03;
      return {w: base.w + gap + Math.max(up ? up.w : 0, dn ? dn.w : 0) + sz * .04, a: Math.max(base.a, up ? sh + up.a : 0), d: Math.max(base.d, dn ? sb + dn.d : 0), draw: function(c, x, y){
        base.draw(c, x, y); if (up) up.draw(c, x + base.w + gap, y - sh); if (dn) dn.draw(c, x + base.w + gap, y + sb); }};
    }
    return txt('?', sz);
  }
  const cache = new Map();
  function box(s, sz) {
    const key = sz+'|'+s;
    if (cache.has(key)) return cache.get(key);
    let box;
    try { box = lay(parse(s), sz, 0); }
    catch { box = txt(String(s), sz); }
    if (cache.size>=600) cache.delete(cache.keys().next().value);
    cache.set(key, box);
    return box;
  }
  function draw(c, s, sz, x, top, color){ var b = box(s, sz); c.save(); c.setLineDash([]); c.fillStyle = c.strokeStyle = color || '#2B2440'; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; b.draw(c, x, top + b.a); c.restore(); return b; }
  function size(s, sz){ var b = box(s, sz); return {w: b.w, h: b.a + b.d, a: b.a}; }
  return {parse: parse, size: size, draw: draw};
});
