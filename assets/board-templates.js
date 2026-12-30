// Template geometry is shared by drawing, alignment, previews and PNG export.
(function(root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('./board-functions.js'),require('./board-formulas.js'));
  else root.EDU_BOARD_TEMPLATES = factory(root.EDU_BOARD_FUNCTIONS,root.EDU_BOARD_FORMULAS);
})(globalThis, function(FN, MF) {
'use strict';
var SERIF_LBL = '"Times New Roman",Georgia,serif';


function create(kind, options) {
  const {x0,x1,y0,y1,n,a,b,m,functions} = options;
  if (kind==='coord') {
    if (![x0,x1,y0,y1].every(Number.isSafeInteger)) return {err:'Укажите целые числа для обеих осей.'};
    if (!(x0<0 && x1>0 && y0<0 && y1>0)) return {err:'Обе оси должны начинаться ниже нуля и заканчиваться выше нуля.'};
    const span = Math.max(x1-x0,y1-y0);
    if (span>40) return {err:'На каждой оси может быть до 40 клеток.'};
    const step = span<=14 ? 48 : span<=28 ? 24 : 12;
    const graphs = FN.parseList(functions);
    if (graphs.err) return graphs;
    const o = {x0,x1,y0,y1,n:n?1:0};
    if (graphs.f.length) o.f = graphs.f;
    return {t:'tpl',kind,ww:(x1-x0)*step,hh:(y1-y0)*step,o};
  }
  if (kind==='numline') {
    if (![a,b].every(Number.isSafeInteger)) return {err:'Укажите целые числа для начала и конца прямой.'};
    if (b<=a) return {err:'Конец прямой должен быть больше начала.'};
    if (b-a>40) return {err:'На прямой может быть до 40 делений.'};
    return {t:'tpl',kind,ww:(b-a+1)*(b-a<=16?48:24),hh:72,o:{a,b}};
  }
  return {t:'tpl',kind:'unit',ww:480,hh:480,o:{m}};
}

function withGraphs(element, text) {
  const graphs = FN.parseList(text);
  if (graphs.err) return graphs;
  const o = {...element.o};
  if (graphs.f.length) o.f = graphs.f;
  else delete o.f;
  return {...element,o};
}

// Geometry is local to the plane. Panning, drawing a stroke or moving a plane
// should not evaluate every function at hundreds of points on each frame.
const paths = new Map();
function graphPath(source,e) {
  const {x0,x1,y0,y1} = e.o;
  const key = JSON.stringify([source,x0,x1,y0,y1,e.ww,e.hh]);
  if (paths.has(key)) return paths.get(key);
  const {f} = FN.compile(source);
  if (!f) return null;
  const path = new Path2D();
  const G = tplGeom({...e,x:0,y:0});
  const count = Math.min(8192, Math.max(400, Math.round(e.ww*1.5)));
  const span = y1-y0;
  let previous = null;
  for (let i=0; i<=count; i++) {
    const x = x0+(x1-x0)*i/count;
    const y = f(x);
    if (!Number.isFinite(y) || Math.abs(y)>1e6) { previous = null; continue; }
    const bounded = Math.max(y0-span*4, Math.min(y1+span*4,y));
    if (previous===null || Math.abs(bounded-previous)>span*1.5) path.moveTo(G.X(x),G.Y(bounded));
    else path.lineTo(G.X(x),G.Y(bounded));
    previous = bounded;
  }
  if (paths.size>=32) paths.delete(paths.keys().next().value);
  paths.set(key,path);
  return path;
}

var GRAPH_C = ['#3E6FD8', '#D0563B', '#2F8A66'];
function drawGraphs(c, e, G){
  var o = e.o || {}, fs = o.f || []; if (!fs.length) return;
  c.save(); c.beginPath(); c.rect(e.x, e.y, e.ww, e.hh); c.clip(); c.lineJoin = 'round'; c.lineCap = 'round';
  c.translate(e.x,e.y);
  fs.forEach(function(g, gi){
    const path = graphPath(g.s,e);
    if (!path) return;
    c.strokeStyle = GRAPH_C[gi % 3];
    c.lineWidth = Math.max(2, Math.min(G.ux,G.uy)*.07);
    c.stroke(path);
  });
  c.restore();
  var fsz = Math.max(13, Math.min(22, Math.min(G.ux, G.uy) * .45)), lx = e.x + fsz * .5, ly = e.y + fsz * .4;
  fs.forEach(function(g, gi){ var r = FN.compile(g.s), lab = r.err ? 'не понял: ' + g.s : FN.pretty(g.s), sz = MF.size(lab, fsz);
    c.save(); c.fillStyle = 'rgba(255,255,255,.88)'; c.fillRect(lx - 4, ly - 2, sz.w + fsz * 1.6, sz.h + 4);
    c.fillStyle = GRAPH_C[gi % 3]; c.fillRect(lx, ly + sz.h / 2 - 2, fsz * .9, 4); c.restore();
    MF.draw(c, lab, fsz, lx + fsz * 1.2, ly, r.err ? '#C0392B' : GRAPH_C[gi % 3]); ly += sz.h + fsz * .35; });
}

/* ── шаблоны: координатная плоскость, числовая прямая, тригонометрический круг ── */
function radLabel(deg){ var g = function(a, b){ return b ? g(b, a % b) : a; }, q = 180 / g(deg, 180), p = deg / g(deg, 180);
  if (deg === 0) return '0'; var s = (p === 1 ? '' : p) + 'π'; return q === 1 ? s : (p === 1 ? 'π/' + q : '(' + s + ')/' + q); }
var UNIT_ANG = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
function arrowHead(c, x, y, ang, L){ c.beginPath(); c.moveTo(x, y); c.lineTo(x - L * Math.cos(ang - .4), y - L * Math.sin(ang - .4)); c.lineTo(x - L * Math.cos(ang + .4), y - L * Math.sin(ang + .4)); c.closePath(); c.fill(); }
function tplGeom(e){
  var o = e.o || {};
  if (e.kind === 'coord') { var ux = e.ww / (o.x1 - o.x0), uy = e.hh / (o.y1 - o.y0);
    return {ux: ux, uy: uy, X: function(v){ return e.x + (v - o.x0) * ux; }, Y: function(v){ return e.y + (o.y1 - v) * uy; }}; }
  if (e.kind === 'numline') { var u = e.ww / (o.b - o.a + 1); return {u: u, X: function(v){ return e.x + (v - o.a + .5) * u; }, Y: e.y + e.hh * .42}; }
  var R = e.ww * .34; return {R: R, cx: e.x + e.ww / 2, cy: e.y + e.hh / 2};
}
function drawTpl(c, e){
  var o = e.o || {}, G = tplGeom(e), ink = '#2B2440', sf = SERIF_LBL;
  c.save(); c.setLineDash([]); c.lineCap = 'butt'; c.fillStyle = ink; c.strokeStyle = ink; c.textBaseline = 'alphabetic';
  if (e.kind === 'coord') {
    var u = Math.min(G.ux, G.uy), fs = Math.max(11, Math.min(20, u * .42)), stepN = u < 22 ? (u < 12 ? 5 : 2) : 1;
    c.strokeStyle = '#C9D7EA'; c.lineWidth = 1; c.beginPath();
    for (var i = o.x0; i <= o.x1; i++) { c.moveTo(G.X(i), e.y); c.lineTo(G.X(i), e.y + e.hh); }
    for (var j = o.y0; j <= o.y1; j++) { c.moveTo(e.x, G.Y(j)); c.lineTo(e.x + e.ww, G.Y(j)); } c.stroke();
    c.strokeStyle = ink; c.lineWidth = 1.6; var ox = G.X(0), oy = G.Y(0), L = Math.max(8, Math.min(13, u * .3));
    c.beginPath(); c.moveTo(e.x, oy); c.lineTo(e.x + e.ww + L * .3, oy); c.moveTo(ox, e.y + e.hh); c.lineTo(ox, e.y - L * .3); c.stroke();
    arrowHead(c, e.x + e.ww + L, oy, 0, L); arrowHead(c, ox, e.y - L, -Math.PI / 2, L);
    c.font = 'italic 400 ' + (fs * 1.15) + 'px ' + sf; c.fillText('x', e.x + e.ww + L * .2, oy + fs * 1.25); c.fillText('y', ox + fs * .45, e.y - L * .2);
    c.font = '400 ' + fs + 'px ' + sf; c.textAlign = 'right'; c.fillText('0', ox - fs * .25, oy + fs * 1.05); c.lineWidth = 1.4;
    for (var a = o.x0; a <= o.x1; a++) { if (!a) continue; c.beginPath(); c.moveTo(G.X(a), oy - 3); c.lineTo(G.X(a), oy + 3); c.stroke();
      if ((o.n && a % stepN === 0 && a < o.x1) || a === 1) { c.textAlign = 'center'; c.fillText(a < 0 ? '−' + (-a) : String(a), G.X(a), oy + fs * 1.05); } }
    for (var b = o.y0; b <= o.y1; b++) { if (!b) continue; c.beginPath(); c.moveTo(ox - 3, G.Y(b)); c.lineTo(ox + 3, G.Y(b)); c.stroke();
      if ((o.n && b % stepN === 0 && b < o.y1) || b === 1) { c.textAlign = 'right'; c.fillText(b < 0 ? '−' + (-b) : String(b), ox - fs * .3, G.Y(b) + fs * .35); } }
    drawGraphs(c, e, G);
  } else if (e.kind === 'numline') {
    var fs2 = Math.max(12, Math.min(20, G.u * .45)), L2 = 12, every = Math.max(1, Math.ceil(fs2 * 1.6 / G.u)); c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(e.x, G.Y); c.lineTo(e.x + e.ww - 2, G.Y); c.stroke(); arrowHead(c, e.x + e.ww + L2 * .4, G.Y, 0, L2);
    c.font = '400 ' + fs2 + 'px ' + sf; c.textAlign = 'center'; c.lineWidth = 1.5;
    for (var v = o.a; v <= o.b; v++) { c.beginPath(); c.moveTo(G.X(v), G.Y - 6); c.lineTo(G.X(v), G.Y + 6); c.stroke();
      if ((v - o.a) % every === 0 || v === 0) c.fillText(v < 0 ? '−' + (-v) : String(v), G.X(v), G.Y + 6 + fs2 * 1.05); }
    c.font = 'italic 400 ' + (fs2 * 1.15) + 'px ' + sf; c.fillText('x', e.x + e.ww, G.Y - 10);
  } else {
    var R = G.R, cx0 = G.cx, cy0 = G.cy, ext = e.ww * .46, fs3 = Math.max(11, Math.min(22, e.ww * .036)), L3 = Math.max(9, e.ww * .022);
    c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx0 - ext, cy0); c.lineTo(cx0 + ext, cy0); c.moveTo(cx0, cy0 + ext); c.lineTo(cx0, cy0 - ext); c.stroke();
    arrowHead(c, cx0 + ext + L3 * .6, cy0, 0, L3); arrowHead(c, cx0, cy0 - ext - L3 * .6, -Math.PI / 2, L3);
    c.font = 'italic 400 ' + (fs3 * 1.15) + 'px ' + sf; c.fillText('x', cx0 + ext - fs3 * .2, cy0 + fs3 * 1.4); c.fillText('y', cx0 - fs3 * 1.1, cy0 - ext + fs3 * .2);
    c.lineWidth = 2; c.strokeStyle = '#3E6FD8'; c.beginPath(); c.arc(cx0, cy0, R, 0, Math.PI * 2); c.stroke();
    c.font = '400 ' + fs3 + 'px ' + sf; c.textAlign = 'right'; c.fillText('0', cx0 - fs3 * .3, cy0 + fs3 * 1.1);
    UNIT_ANG.forEach(function(d){ var t = d * Math.PI / 180, px = cx0 + R * Math.cos(t), py = cy0 - R * Math.sin(t);
      c.fillStyle = ink; c.beginPath(); c.arc(px, py, Math.max(2.5, e.ww * .006), 0, Math.PI * 2); c.fill();
      if (o.m === 'none') return; var lw = o.m === 'rad' ? MF.size(radLabel(d), fs3) : {w: fs3 * (String(d).length * .5 + .4), h: fs3};
      var lr = R + fs3 * .55 + .5 * (Math.abs(Math.cos(t)) * lw.w + Math.abs(Math.sin(t)) * lw.h), lx = cx0 + lr * Math.cos(t), ly = cy0 - lr * Math.sin(t);
      if (d % 180 === 0) ly -= lw.h * .55; else if (d % 90 === 0) lx += lw.w * .5 + fs3 * .35;
      if (o.m === 'deg') { c.textAlign = 'center'; c.fillText(d + '°', lx, ly + fs3 * .35); }
      else { var sz = MF.size(radLabel(d), fs3); MF.draw(c, radLabel(d), fs3, lx - sz.w / 2, ly - sz.h / 2, ink); } });
  }
  c.restore();
}
function tplAnchors(e){
  var o = e.o || {}, G = tplGeom(e), out = [];
  if (e.kind === 'coord') { for (var i = o.x0; i <= o.x1; i++) for (var j = o.y0; j <= o.y1; j++) out.push([G.X(i), G.Y(j)]); }
  else if (e.kind === 'numline') { for (var v = o.a; v <= o.b; v++) out.push([G.X(v), G.Y]); }
  else { out.push([G.cx, G.cy]); UNIT_ANG.forEach(function(d){ var t = d * Math.PI / 180; out.push([G.cx + G.R * Math.cos(t), G.cy - G.R * Math.sin(t)]); }); }
  return out;
}


// The closest grid intersection is the nearest tick on each independent
// axis. Preserve the earlier anchor order when the pointer is halfway.
function snapCandidates(e,point) {
  if (e.kind!=='coord' && e.kind!=='numline') return tplAnchors(e);
  const G = tplGeom(e), o = e.o;
  const tick = (value,min,max)=>Math.max(min,Math.min(max,Math.ceil(value-.5)));
  if (e.kind==='numline') {
    const v = tick((point.x-e.x)/G.u + o.a-.5,o.a,o.b);
    return [[G.X(v),G.Y]];
  }
  const i = tick((point.x-e.x)/G.ux + o.x0,o.x0,o.x1);
  const j = tick(o.y1-(point.y-e.y)/G.uy,o.y0,o.y1);
  return [[G.X(i),G.Y(j)]];
}

return {create, withGraphs, draw:drawTpl, anchors:tplAnchors, snapCandidates};
});
