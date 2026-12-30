const {test} = require('node:test');
const assert = require('node:assert/strict');
const {compile,parseList} = require('../assets/board-functions.js');
const {parse} = require('../assets/board-formulas.js');
const {create,anchors,snapCandidates,withGraphs} = require('../assets/board-templates.js');

function check(src,x,expected) {
  const {f,err} = compile(src);
  assert(!err,src+' '+err);
  const y = f(x);
  assert(Math.abs(y-expected)<1e-10,src+' at '+x+' gave '+y+' instead of '+expected);
}

test('an exponent after a closed argument raises the result of the function',()=>{
  for (const s of ['sin(x)^2','sin^2(x)','sin²(x)','(sin(x))²']) check(s,2,Math.sin(2)**2);
  for (const s of ['sin x^2','sin(x²)']) check(s,2,Math.sin(4));
  check('cos²(х)+sin²(х)',1.55,1);
  check('log_2(x)^2',8,9);
  check('log_2(x²)',8,6);
  check('log_0,5(x)',8,-3);
  check('sin(cos(x)^2)^3',2,Math.sin(Math.cos(2)**2)**3);
  assert(Number.isNaN(compile('sqrt(x)^2').f(-4)));
  check('sqrt(x^2)',-4,4);
});

test('legacy graph syntax, implied products, powers and domain breaks',()=>{
  check('f(x) = −x^2 + 2x − 0,5',2,-.5);
  check('у = 2(х+1)(х−3)',4,10);
  check('2^3^2',0,512);
  check('x^-2',4,1/16);
  check('x^(1/3)',-8,-2);
  check('∛x+√(x−1)',1,1);
  check('2sin x + |x-π|',Math.PI/2,2+Math.PI/2);
  check('arctg(tg(x)) + ln(e) + lg(100)',0.4,3.4);
  check('1:х',4,.25);
  assert(!Number.isFinite(compile('1/x').f(0)));
  assert(Number.isNaN(compile('ln(x)').f(-2)));
});

test('preview and submit accept the same list and locate the invalid expression',()=>{
  assert.deepEqual(parseList(' y=x ; \n 1/x\nsin²(x) ;'),{f:[{s:'y=x'},{s:'1/x'},{s:'sin²(x)'}]});
  assert.deepEqual(parseList(''),{f:[]});
  for (const s of ['1.2.3x','1 2x','log_1(x)','log_0(x)','sqrt(','constructor','__proto__','x+','x)','|x','x'.repeat(81)]) {
    assert.match(parseList('x;'+s).err,/График 2/,s);
  }
  assert(parseList('x;x;x;x').err);
  const plane = create('coord',{x0:-4,x1:4,y0:-3,y1:3,n:true,functions:'x'});
  assert.deepEqual(plane,{kind:'coord',t:'tpl',ww:384,hh:288,o:{x0:-4,x1:4,y0:-3,y1:3,n:1,f:[{s:'x'}]}});
  const plain = withGraphs(plane,'');
  assert(!('f' in plain.o));
  assert.deepEqual(withGraphs(plain,'x'),plane);
  assert.equal(plane.o.f[0].s,'x');
});

test('invalid ranges do not silently truncate or exceed forty intervals',()=>{
  for (const [a,b] of [[1,1],[3,2],[0,41],[NaN,3],[-.2,2],[1e18,1e18+500]]) {
    assert(create('numline',{a,b}).err);
    assert(create('coord',{x0:a,x1:b,y0:-4,y1:4}).err);
  }
  assert(!create('numline',{a:0,b:40}).err);
  assert(!create('coord',{x0:-35,x1:5,y0:-1,y1:1}).err);
});

test('direct snapping agrees with scanning every template anchor, including resized and shifted templates',()=>{
  for (const item of [create('coord',{x0:-18,x1:22,y0:-20,y1:20}),create('numline',{a:-7,b:10}),create('unit',{m:'rad'})]) {
    const e = {...item,x:-236.5,y:28.8,ww:item.ww*1.25,hh:item.hh*1.25};
    const all = anchors(e);
    assert.equal(all.length,{coord:1681,numline:18,unit:17}[e.kind]);
    for(let i=0;i<80;i++) {
      const p = {x:(i*111)%1009-380,y:(i*57)%797-41};
      const near = snapCandidates(e,p);
      if (e.kind!=='unit') assert.equal(near.length,1);
      const distance = ([x,y])=>Math.hypot(p.x-x,p.y-y);
      assert.equal(Math.min(...near.map(distance)),Math.min(...all.map(distance)));
    }
  }
});

test('formula layout parser preserves nested fractions, roots, Greek letters and scripts',()=>{
  const [frac,op,root] = parse('(x_1+pi)/(sqrt(x^2+1))<=root(3)(8)').ch;
  assert.equal(frac.t,'frac');
  assert.equal(frac.n.ch[0].sub.s,'1');
  assert.equal(frac.n.ch[2].s,'π');
  assert.equal(frac.d.ch[0].b.ch[0].sup.s,'2');
  assert.equal(op.s,'≤');
  assert.equal(root.idx.ch[0].s,'3');
  assert.equal(parse('∛x').ch[0].idx.s,'3');
  assert.equal(parse('constructor').ch.map(c=>c.s).join(''),'constructor');
});
