// Only plain source and the last displayed output are shared. Opening a card never runs it.
window.createPythonBoard = function({stage, find, post, closePops, toast}) {
  const byId = id => document.getElementById(id);
  const links = byId('bdPyLinks'), panel = byId('bdPyPanel'), editor = byId('bdPyEditor');
  const button = byId('bdPython'), save = byId('bdPyPost');
  const drafts = new Map(), decks = new Map(), badges = new Map();
  let active, request = 0, lastView;
  const isCard = e => e.t === 'text' && e.py === true;
  const slide = e => e.t === 'img' && /^sl:infstart([1-5])-lab\/(0[1-9]|1[0-3])$/.exec(e.src);

  // The board reads exactly the program printed in the lesson, including its indentation.
  async function example(n, k) {
    if (!decks.has(n)) {
      decks.set(n, fetch('sinfstart'+n+'.html', {cache:'no-cache'}).then(async response => {
        if (!response.ok) throw Error();
        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        const slides = [...doc.querySelectorAll('.slide')];
        if (slides.length !== 13) throw Error();
        return slides.map(s => s.querySelector('.python pre')?.textContent || '');
      }).catch(e => { decks.delete(n); throw e; }));
    }
    return (await decks.get(n))[k-1];
  }

  function close() {
    request++;
    panel.hidden = true;
    button.setAttribute('aria-expanded','false');
    active = null;
  }
  function reset() {
    close();
    drafts.clear();
    editor.replaceChildren();
    badges.clear();
    links.replaceChildren();
  }
  function position(source) {
    const y = stage.getBoundingClientRect().top - panel.parentNode.getBoundingClientRect().top;
    const free = stage.clientHeight;
    let offset = 10, right = 12;
    panel.style.removeProperty('--py-height');
    if (source && slide(source) && lastView && stage.clientWidth > 850) {
      // Cover the printed code area while leaving the question and diagram visible.
      const z = lastView.z, height = source.hh*z;
      const top = (source.y-lastView.y)*z + height*.25;
      const edge = stage.clientWidth - (source.x-lastView.x + source.ww*.95)*z;
      offset = Math.max(10, Math.min(top,free - 370));
      panel.style.setProperty('--py-height', Math.max(145, Math.min(height*.62 - 168, free-offset-188))+'px');
      right = Math.max(12, Math.min(edge-10,stage.clientWidth*.19));
    }
    panel.style.right = right+'px';
    panel.style.setProperty('--py-top', Math.max(8, y+offset)+'px');
  }
  async function open(source) {
    closePops();
    const ticket = ++request;
    const match = source && slide(source);
    panel.classList.toggle('slide-code', !!match);
    const card = source && isCard(source);
    const key = source ? source.id : null;
    const title = match ? 'Урок '+match[1]+' · Слайд '+Number(match[2]) : card ? 'Пример с доски' : 'Черновик';
    let draft = drafts.get(key);
    if (draft && card && (draft.source.s !== source.s || draft.source.result !== source.result) &&
        draft.node.querySelector('textarea').value === draft.source.s) draft = null;
    position(source);
    button.setAttribute('aria-expanded','true');
    panel.hidden = false;
    byId('bdPyTitle').textContent = title;
    byId('bdPyNew').hidden = !source;
    save.textContent = card ? 'Обновить на доске' : 'На доску';
    save.disabled = true;
    active = null;
    if (!draft) {
      let code = card ? source.s : '';
      if (match) {
        editor.textContent = 'Загружаю пример…';
        try { code = await example(match[1], Number(match[2])); }
        catch {
          if (request === ticket) editor.textContent = 'Пример не загрузился. Повтори попытку или открой «Свой код».';
          return;
        }
      }
      if (ticket !== request) return;
      draft = {source, node:document.createElement('div')};
      const pre = document.createElement('pre');
      pre.textContent = code;
      draft.node.append(pre);
      window.pythonEditor(draft.node);
      if (card && source.result) {
        const out = draft.node.querySelector('output');
        out.className = '';
        out.textContent = source.result;
      }
      const input = draft.node.querySelector('textarea');
      input.placeholder = 'Вставь код или напиши программу';
      input.addEventListener('input', () => { save.disabled = !input.value.trim(); });
      draft.node.querySelector('.restore').addEventListener('click', () => { save.disabled = !input.value.trim(); });
      drafts.set(key, draft);
    }
    active = draft;
    editor.replaceChildren(draft.node);
    const input = editor.querySelector('textarea');
    save.disabled = !input.value.trim();
    input.focus({preventScroll:true});
    input.dispatchEvent(new Event('scroll'));
  }
  button.onclick = () => panel.hidden ? open(null) : close();
  byId('bdPyClose').onclick = close;
  byId('bdPyNew').onclick = () => open(null);
  window.addEventListener('resize', () => { if (!panel.hidden) position(active?.source); });
  panel.addEventListener('keydown', ev => {
    ev.stopPropagation();
    if (ev.key === 'Escape') { close(); button.focus(); }
  });
  save.onclick = () => {
    if (!active) return;
    if (editor.querySelector('.run').disabled) { toast('Дождись результата запуска.'); return; }
    const code = editor.querySelector('textarea').value.trimEnd();
    const out = editor.querySelector('output');
    if (!code || !post(active.source, code, out.classList.contains('idle') ? '' : out.textContent)) return;
    if (active.source && isCard(active.source)) drafts.delete(active.source.id);
    close();
  };

  function place(els, view) {
    lastView = view;
    const shown = new Set();
    for (const e of els) {
      const match = slide(e), card = isCard(e);
      if (!match && !card) continue;
      const w = (card ? size(e).w : e.ww)*view.z;
      const x = (e.x-view.x)*view.z + w*(card ? 1 : .79);
      const y = (e.y-view.y)*view.z + (card ? 21 : e.hh*.061)*view.z;
      if (w < (card ? 98 : 280) || y < -16 || y > stage.clientHeight+16 || x < 0 || x > stage.clientWidth+100) continue;
      shown.add(e.id);
      let b = badges.get(e.id);
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.textContent = card ? 'Открыть' : 'Python';
        b.setAttribute('aria-label',card ? 'Открыть код Python с доски' : 'Python · Урок '+match[1]+' · Слайд '+Number(match[2]));
        b.onclick = () => { const current = find(e.id); if (current) open(current); };
        links.append(b);
        badges.set(e.id,b);
      }
      b.style.transform = 'translate('+Math.round(x-8)+'px,'+Math.round(y)+'px) translate(-100%,-50%)';
    }
    for (const [id,b] of badges) if (!shown.has(id)) { b.remove(); badges.delete(id); }
  }

  // Keep the full code in the board record and limit only the canvas preview.
  function lines(text, count) {
    const rows = String(text).replace(/\t/g,'    ').split('\n');
    return rows.slice(0,count).map((s,i) => i===count-1 && rows.length>count ? '…' : s.length>62 ? s.slice(0,61)+'…' : s);
  }
  function size(e) {
    const code = lines(e.s,18), result = e.result ? lines(e.result,6) : [];
    const w = Math.max(320, 38 + 11 * Math.max(...code.concat(result).map(x => x.length)));
    return {w, h:56+24*code.length+(result.length ? 39+24*result.length : 0), code, result};
  }
  function draw(c,e) {
    const {w,h,code,result} = size(e);
    c.translate(e.x,e.y);
    c.setLineDash([]);
    c.fillStyle = '#fcfaf2';
    c.fillRect(0,0,w,h);
    c.fillStyle = '#e2ebdf';
    c.fillRect(0,0,w,41);
    c.lineWidth = 1;
    c.strokeStyle = '#799383';
    c.strokeRect(0,0,w,h);
    c.fillStyle = '#204738';
    c.textBaseline = 'top';
    c.font = 'bold 17px sans-serif';
    c.fillText('Python',16,12);
    c.font = '18px monospace';
    code.forEach((s,i) => c.fillText(s,16,49+24*i,w-32));
    if (result.length) {
      c.fillStyle = '#914525';
      c.font = 'bold 15px sans-serif';
      c.fillText('Вывод',16,58+24*code.length);
      c.font = '18px monospace';
      result.forEach((s,i) => c.fillText(s,16,84+24*(code.length+i),w-32));
    }
  }
  return {place, open, close, reset, draw, size};
};
