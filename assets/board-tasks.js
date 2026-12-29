// Only instantiated in the teacher's board. Each opening has its own pupil results.
'use strict';
window.createBoardTasks = function({sb, library, closePops, insert, esc}) {
  const panel = document.getElementById('bdTask');
  const button = document.getElementById('bdTaskBtn');
  const files = window.createTeacherFiles(sb);
  const cache = new Map();
  let student, session, current, selection = '', program = '', request = 0;
  let results = [], sheets = [];
  let showStudent = true, showKey = false;

  var SUPS = {'0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '(': '⁽', ')': '⁾', 'n': 'ⁿ', 'x': 'ˣ', 'p': 'ᵖ', 'k': 'ᵏ', 'm': 'ᵐ', 'a': 'ᵃ', 't': 'ᵗ', 'r': 'ʳ', 'y': 'ʸ', 'i': 'ⁱ', 'b': 'ᵇ', 'c': 'ᶜ', 'd': 'ᵈ', 'e': 'ᵉ'},
      SUBS = {'0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉'};
  function plainEl(el){
    var c = el.cloneNode(true);
    c.querySelectorAll('.teacher.ans, .ans, .lines, .qz-res, script, style').forEach(function(x){ x.remove(); });
    c.querySelectorAll('img').forEach(function(x){ x.remove(); });
    c.querySelectorAll('.blank').forEach(function(x){ x.replaceWith('…'); });
    c.querySelectorAll('sup').forEach(function(x){ var t = x.textContent; x.replaceWith(t.split('').every(function(ch){ return SUPS[ch]; }) ? t.split('').map(function(ch){ return SUPS[ch]; }).join('') : '^(' + t + ')'); });
    c.querySelectorAll('sub').forEach(function(x){ var t = x.textContent; x.replaceWith(t.split('').every(function(ch){ return SUBS[ch]; }) ? t.split('').map(function(ch){ return SUBS[ch]; }).join('') : '_' + t); });
    c.querySelectorAll('br').forEach(function(x){ x.replaceWith('\n'); });
    return c.textContent.replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  }
  function figOf(el){ var im = el.querySelector('img[src*="assets/fig/"]'); if (!im) return null; var m = im.getAttribute('src').match(/assets\/fig\/([\w.-]+)/); return m ? m[1] : null; }
  async function getQuiz(id){
    if (cache.has(id)) return cache.get(id);
    var r = await fetch(id + '.html', {cache: 'no-cache'}); if (!r.ok) throw new Error('nofile');
    var doc = new DOMParser().parseFromString(await r.text(), 'text/html'), q = [];
    doc.querySelectorAll('.qz-q').forEach(function(b){ var t = b.querySelector('.qz-t'), it = {s: t ? plainEl(t) : '', fig: t ? figOf(t) : null, bits: !!b.querySelector('[data-bits]')};
      var lab = b.querySelectorAll('.qz-opts label'); if (lab.length) { it.o = []; it.v = []; lab.forEach(function(l){ var inp = l.querySelector('input'); it.v.push(inp ? inp.value : ''); it.o.push(plainEl(l)); }); }
      q.push(it); });
    var k = await sb.from('edu_quiz_keys').select('q,answer').eq('quiz', id);
    (k.data || []).forEach(function(x){ if (q[x.q - 1]) q[x.q - 1].k = x.answer; });
    var title = (doc.querySelector('title') || {}).textContent || id;
    const quiz = {kind:'q', id, t:title.split(' — ')[0], q};
    if (!k.error) cache.set(id, quiz);
    return quiz;
  }
  async function getWs(id){
    if (cache.has(id)) return cache.get(id);
    const d = await files.open('t/' + id + '.bin');
    var pg = JSON.parse(new TextDecoder().decode(d)), doc = new DOMParser().parseFromString(pg.html, 'text/html'), sheet = doc.querySelector('.sheet') || doc.body, items = [], last = null;
    sheet.querySelectorAll('.blank, td.box, .lines').forEach(function(node, i){
      var box = node.closest('li, tr, .calc > div') || node.parentElement;
      if (last && last.box === box) { last.f.push(i); return; }
      var sec = box.closest('.sec'), h = sec && sec.querySelector('h3'), ans = box.querySelector('.ans');
      var a = ans ? ans.textContent.replace(/^[\s→·]+/, '').trim() : '', it = {box: box, sec: h ? h.textContent.replace(/^\s*\d+\s*/, '').trim() : '', f: [i], a: a, fig: figOf(box)};
      if (node.matches('td.box')) { it.tf = 1; it.s = plainEl(box.querySelector('td') || box); it.a = a.indexOf('В') >= 0 ? 'В' : 'Н'; }
      else it.s = plainEl(box);
      items.push(it); last = it; });
    items.forEach(function(it){ delete it.box; });
    const sheetData = {kind:'w', id, t:(pg.title || id).split(' — ')[0], items};
    cache.set(id, sheetData);
    return sheetData;
  }
  function ddmmS(t){ var d = new Date(t); return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function optLetter(it, v){ var i = it.v ? it.v.indexOf(v) : -1; return i >= 0 ? 'абвгде'[i] + ') ' + it.o[i] : ''; }
  function keyText(it){ return givenText(it, String(it.k || '').split('|')[0]); }
  function givenText(it, v){ if (v == null || v === '') return ''; if (it.o) return optLetter(it, String(v)) || String(v); return it.bits ? String(v).replace(/^код(?=[01]+$)/,'') : String(v); }
  function itemState(cs, it, i){
    if (cs.kind === 'q') { if (!cs.r) return {g: '', st: ''}; var v = (cs.r.answers || {})[String(i + 1)], bad = (cs.r.wrong || []).indexOf(i + 1) >= 0;
      return {g: givenText(it, v), st: bad ? (v ? 'n' : 'e') : 'y'}; }
    if (!cs.r) return {g: '', st: ''}; var a = cs.r.answers || {}, vals = it.f.map(function(k){ return a[String(k)] || ''; });
    var g = vals.filter(Boolean).join('; '); if (!g) return {g: '', st: 'e'};
    if (it.tf) return {g: g, st: g === it.a ? 'y' : 'n'};
    var nrm = function(x){ return String(x).toLowerCase().replace(/[\s.,;]+/g, '').replace(/−/g, '-'); };
    return {g: g, st: nrm(g) === nrm(it.a) ? 'y' : ''};
  }
  function wrapLines(t, n){ var out = []; String(t).split('\n').forEach(function(par){ var line = ''; par.split(' ').forEach(function(w){ if ((line + ' ' + w).trim().length > n && line) { out.push(line); line = w; } else line = (line ? line + ' ' : '') + w; }); out.push(line); }); return out.join('\n'); }

  function reset(next) {
    request++;
    session = null;
    student = next;
    current = null;
    selection = program = '';
    results = [];
    sheets = [];
    showKey = false;
    showStudent = true;
    panel.hidden = true;
    panel.replaceChildren();
  }

  function optionGroup(select, label, options) {
    if (!options.length) return;
    const group = document.createElement('optgroup');
    group.label = label;
    group.append(...options);
    select.append(group);
  }

  function populate() {
    const menu = panel.querySelector('#bdTaskSel');
    const filter = panel.querySelector('#bdTaskProg');
    const mine = Boolean(results.length || sheets.length);
    if (!program || (program === '_' && !mine)) program = mine ? '_' : library.programs[0];
    filter.replaceChildren(...library.programs.map(g => new Option(g,g)));
    if (mine) filter.prepend(new Option('Тесты и листы этого ученика','_'));
    filter.value = program;
    menu.replaceChildren(new Option('— выберите —',''));
    if (program === '_') {
      optionGroup(menu, 'Тесты, которые прошёл ученик', results.map(r =>
        new Option(library.task(r.quiz).title + ' — ' + r.score + '/' + r.total + ' · ' + ddmmS(r.created_at),
          'q:' + r.quiz + '|' + r.created_at)));
      optionGroup(menu, 'Рабочие листы ученика', sheets.map(r =>
        new Option(library.task(r.ws).title + (r.submitted_at ? ' · сдан ' + ddmmS(r.submitted_at) : ' · черновик'), 'w:' + r.ws)));
    } else {
      for (const [kind,label] of [['quiz','Тесты'],['exam','Контрольные работы'],['worksheet','Рабочие листы']]) {
        const prefix = kind === 'worksheet' ? 'w:' : 'q:';
        const options = library.tasks.filter(t => t.group === program && t.kind === kind)
          .map(t => new Option(t.title,prefix + t.id));
        optionGroup(menu,label,options);
      }
    }
    menu.value = selection;
    if (menu.selectedIndex < 0) menu.selectedIndex = 0;
    select(menu.value);
  }

  async function open() {
    closePops();
    const ticket = session = {};
    current = null;
    panel.hidden = false;
    panel.textContent = 'Загружаю…';
    let failed = false;
    results = [];
    sheets = [];
    if (student?.id) {
      try {
        const [quizzes, worksheets] = await Promise.all([
          sb.from('edu_quiz_results').select('quiz,score,total,answers,wrong,created_at')
            .eq('student_id',student.id).order('created_at',{ascending:false}).limit(300),
          sb.from('edu_ws_answers').select('ws,answers,updated_at,submitted_at').eq('student_id',student.id)
        ]);
        if (session !== ticket) return;
        failed = Boolean(quizzes.error || worksheets.error);
        results = (quizzes.data || []).filter(r => ['quiz','exam'].includes(library.task(r.quiz)?.kind));
        sheets = (worksheets.data || []).filter(r => library.task(r.ws)?.kind === 'worksheet')
          .sort((a,b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
      } catch { failed = true; }
    }
    if (session !== ticket || panel.hidden) return;
    const info = failed ? 'Не все ответы загрузились. Откройте список заново, чтобы повторить.' :
      student ? 'Ученик — <b>' + esc(student.name) + '</b>. Ошибки отмечены красным.' : 'Доска без ученика.';
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
        <b style="font:900 18px var(--f-head)">Задача из теста или листа</b>
        <button type="button" class="bd-t ghost" data-x>Закрыть</button>
      </div>
      <p class="muted" style="margin:6px 0 8px;font-size:13px">${info}</p>
      <div class="bd-pick">
        <label>Учебник<select id="bdTaskProg"></select></label>
        <label>Тест, контрольная или лист<select id="bdTaskSel"></select></label>
      </div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;margin:8px 0;font-size:13px">
        <label><input type="checkbox" id="bdTaskSt"> ответ ученика</label>
        <label><input type="checkbox" id="bdTaskKey"> верный ответ (ученик тоже увидит)</label>
      </div>
      <div id="bdTaskList"></div>`;
    panel.querySelector('#bdTaskSt').checked = showStudent;
    panel.querySelector('#bdTaskKey').checked = showKey;
    populate();
  }

  async function select(value) {
    const ticket = ++request;
    const list = panel.querySelector('#bdTaskList');
    current = null;
    selection = value;
    list.replaceChildren();
    if (!value) return;
    const [id, at] = value.slice(2).split('|');
    const task = library.task(id);
    if (!task) return;
    list.textContent = 'Открываю…';
    try {
      const isSheet = task.kind === 'worksheet';
      const data = await (isSheet ? getWs(id) : getQuiz(id));
      // A late fetch must never replace a different selection or pupil's work.
      if (ticket !== request || !list.isConnected || panel.hidden) return;
      const result = isSheet ? sheets.find(r => r.ws === id)
        : results.find(r => r.quiz === id && (!at || r.created_at === at));
      current = {kind:data.kind, task, data, r:result, items:isSheet ? data.items : data.q};
      list.innerHTML = current.items.map((item, i) => {
        const state = itemState(current,item,i);
        const mark = {n:'<b style="color:#C0392B">✗</b>',e:'<b style="color:#9A92AD">—</b>',y:'<b style="color:#2F8A66">✓</b>'}[state.st] || '';
        const prefix = item.sec ? '<small class="muted">' + esc(item.sec) + '</small><br>' : '';
        const answer = state.g ? '<br><small style="color:' + (state.st === 'n' ? '#C0392B' : '#5F5A70') + '">ученик: ' + esc(state.g.slice(0,120)) + '</small>' : '';
        return `<div style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--edge)">
          <div style="min-width:30px;font-weight:800">${i+1} ${mark}</div>
          <div style="flex:1;min-width:0;overflow-wrap:anywhere;font-size:14px">${prefix}${esc(item.s.slice(0,240))}${answer}</div>
          <button type="button" class="bd-t" data-ins="${i}">На доску</button>
        </div>`;
      }).join('') || 'Заданий не нашлось.';
    } catch {
      if (ticket === request) list.textContent = 'Не получилось открыть. Обновите страницу и попробуйте ещё раз.';
    }
  }

  function publish(index) {
    const item = current?.items[index];
    if (!item || panel.hidden) return;
    const state = itemState(current,item,index);
    const kind = {quiz:'Тест',exam:'Контрольная работа',worksheet:'Рабочий лист'}[current.task.kind];
    const blocks = [
      [kind + ' · ' + current.data.t + ' · №' + (index + 1),16,'#7A7390'],
      [wrapLines(item.s,52),26,'#2B2440']
    ];
    if (item.o) blocks.push([item.o.map((o,j) => 'абвгде'[j] + ') ' + o).join('\n'),24,'#2B2440']);
    if (showStudent && current.r) blocks.push(['Ответ ученика: ' + (state.g || 'нет ответа'),24,state.st === 'y' ? '#2F8A66' : '#C0392B']);
    if (showKey) {
      const answer = current.kind === 'q' ? keyText(item) : item.a;
      if (answer) blocks.push(['Верный ответ: ' + wrapLines(answer,48),24,'#2F8A66']);
    }
    insert(blocks, item.fig);
  }

  panel.addEventListener('change', ({target}) => {
    if (target.id === 'bdTaskSel') select(target.value);
    if (target.id === 'bdTaskProg') { program = target.value; selection = ''; populate(); }
    if (target.id === 'bdTaskSt') showStudent = target.checked;
    if (target.id === 'bdTaskKey') showKey = target.checked;
  });
  panel.addEventListener('click', event => {
    event.stopPropagation();
    if (event.target.closest('[data-x]')) return closePops();
    const target = event.target.closest('[data-ins]');
    if (target) publish(Number(target.dataset.ins));
  });
  button.onclick = event => {
    event.stopPropagation();
    if (panel.hidden) open();
    else closePops();
  };
  return {reset};
};
