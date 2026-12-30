// Functions entered on a coordinate plane. The parser only builds arithmetic
// closures, so the same input can be used for preview, drawing and PNG export.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EDU_BOARD_FUNCTIONS = factory();
})(globalThis, function() {
  'use strict';
  const cot = x => 1 / Math.tan(x);
  const functions = {
    sin:Math.sin, cos:Math.cos, tg:Math.tan, tan:Math.tan, ctg:cot, cot,
    sqrt:Math.sqrt, abs:Math.abs, ln:Math.log, lg:Math.log10, log:Math.log10, exp:Math.exp,
    arcsin:Math.asin, arccos:Math.acos, arctg:Math.atan, arctan:Math.atan, cbrt:Math.cbrt
  };
  const names = [...Object.keys(functions),'pi','x','e'].sort((a,b)=>b.length-a.length);
  const constants = {pi:Math.PI, e:Math.E};
  const cache = new Map();
  const maxLength = 80;

  function normalize(src) {
    return String(src).toLowerCase().replace(/\s+/g,' ').trim()
      .replace(/[−–—]/g,'-').replace(/[·×∙]/g,'*').replace(/:/g,'/').replace(/,/g,'.')
      .replace(/²/g,'^2').replace(/³/g,'^3').replace(/√/g,'sqrt').replace(/π/g,'pi').replace(/∛/g,'cbrt')
      .replace(/х/g,'x').replace(/у/g,'y').replace(/^(y|f\s*\(\s*x\s*\))\s*=\s*/,'');
  }

  function tokenize(src) {
    const tokens = [];
    for (let i=0; i<src.length;) {
      const c = src[i];
      if (c===' ') { i++; continue; }
      if (/[0-9.]/.test(c)) {
        const digits = /^[0-9.]+/.exec(src.slice(i))[0];
        const value = Number(digits);
        if (!Number.isFinite(value)) throw Error('Проверьте число «'+digits.replaceAll('.',',')+'».');
        if (tokens.at(-1)?.kind==='number') throw Error('Между числами нужен знак действия.');
        tokens.push({kind:'number',value});
        i+=digits.length;
      } else if (/[a-zа-яё]/.test(c)) {
        const name = names.find(n=>src.startsWith(n,i));
        if (!name) throw Error('Неизвестное обозначение «'+/^[a-zа-яё]+/.exec(src.slice(i))[0]+'».');
        tokens.push({kind:functions[name]?'fn':'id',value:name});
        i+=name.length;
      } else if ('+-*/^()|_'.includes(c)) {
        tokens.push({kind:c});
        i++;
      } else throw Error('Лишний символ «'+c+'».');
    }
    return tokens;
  }

  function raise(base,exponent) {
    // Preserve the real odd-root convention of earlier board documents.
    if (base<0 && !Number.isInteger(exponent)) {
      const inverse = 1/exponent, rounded = Math.round(inverse);
      if (Math.abs(inverse-rounded)<1e-9 && rounded%2) return -Math.pow(-base,exponent);
    }
    return Math.pow(base,exponent);
  }

  function parse(src) {
    const tokens = tokenize(normalize(src));
    let index = 0, insideBars = 0;
    const peek = () => tokens[index]?.kind;
    function take(kind) {
      if (peek()!==kind) return false;
      index++;
      return true;
    }
    function combine(left,op,right) {
      if (op==='+') return x=>left(x)+right(x);
      if (op==='-') return x=>left(x)-right(x);
      if (op==='*') return x=>left(x)*right(x);
      return x=>left(x)/right(x);
    }
    function expression() {
      let value = term();
      while (peek()==='+' || peek()==='-') value = combine(value,tokens[index++].kind,term());
      return value;
    }
    function term() {
      let value = unary();
      for (;;) {
        const kind = peek();
        if (kind==='*' || kind==='/') {
          index++;
          value = combine(value,kind,unary());
        } else if (kind==='number' || kind==='id' || kind==='fn' || kind==='(' || (kind==='|' && !insideBars)) {
          value = combine(value,'*',power());
        } else return value;
      }
    }
    function unary() {
      if (take('+')) return unary();
      if (!take('-')) return power();
      const value = unary();
      return x=>-value(x);
    }
    function power() {
      const base = atom();
      if (!take('^')) return base;
      const exponent = unary();
      return x=>raise(base(x),exponent(x));
    }
    function call(name) {
      let fn = functions[name];
      if (name==='log' && take('_')) {
        if (peek()!=='number') throw Error('После log_ укажите числовое основание.');
        const base = tokens[index++].value;
        if (base<=0 || base===1) throw Error('Основание логарифма должно быть положительным и отличаться от 1.');
        const denominator = Math.log(base);
        fn = value=>Math.log(value)/denominator;
      }
      // sin²(x) and sin(x)^2 square the result. In sin x^2 the power
      // belongs to the argument. A closing parenthesis ends that argument.
      let degree;
      if (take('^')) {
        if (peek()!=='number') throw Error('Укажите степень функции, например sin^2(x).');
        degree = tokens[index++].value;
      }
      const argument = peek()==='(' ? atom() : power();
      if (degree!==undefined) return x=>raise(fn(argument(x)),degree);
      return x=>fn(argument(x));
    }
    function atom() {
      const token = tokens[index++];
      if (!token) throw Error('Допишите выражение.');
      if (token.kind==='number') return ()=>token.value;
      if (token.kind==='id') return token.value==='x' ? x=>x : ()=>constants[token.value];
      if (token.kind==='fn') return call(token.value);
      if (token.kind==='(') {
        const value = expression();
        if (!take(')')) throw Error('Закройте скобку «)».');
        return value;
      }
      if (token.kind==='|') {
        insideBars++;
        const value = expression();
        insideBars--;
        if (!take('|')) throw Error('Закройте модуль знаком «|».');
        return x=>Math.abs(value(x));
      }
      throw Error('Лишний знак «'+token.kind+'».');
    }
    const result = expression();
    if (peek()) throw Error('Лишний знак «'+peek()+'».');
    return result;
  }

  function compile(src) {
    const key = String(src).trim();
    if (key.length>maxLength) return {err:'Сократите формулу до '+maxLength+' символов.'};
    if (cache.has(key)) return cache.get(key);
    let result;
    try { result = {f:parse(key)}; }
    catch (error) { result = {err:error.message}; }
    if (cache.size>=128) cache.delete(cache.keys().next().value);
    cache.set(key,result);
    return result;
  }
  function parseList(text) {
    const list = String(text || '').split(/[;\n]/).map(s=>s.trim()).filter(Boolean);
    if (list.length>3) return {err:'На одной плоскости можно построить до трёх графиков.'};
    for (const [i,s] of list.entries()) {
      const {err} = compile(s);
      if (err) return {err:'График '+(i+1)+'. '+err};
    }
    return {f:list.map(s=>({s}))};
  }
  function pretty(src) { return 'y = '+normalize(src).replace(/\*/g,'·'); }
  return {compile,parseList,pretty};
});
